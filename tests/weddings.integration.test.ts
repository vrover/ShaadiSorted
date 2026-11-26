import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import mongoose, { Types } from "mongoose";
import { accessIndexPlan } from "../src/lib/db/access-indexes.ts";
import { connectDatabase } from "../src/lib/db/connect.ts";
import { createApiHandler } from "../src/lib/http/api-handler.ts";
import { User } from "../src/modules/auth/models.ts";
import { login, logout, register } from "../src/modules/auth/service.ts";
import { createWedding } from "../src/modules/weddings/create-service.ts";
import { Membership, Wedding, WeddingCreation } from "../src/modules/weddings/models.ts";
import { readWeddingContext, readWeddingSelection } from "../src/modules/weddings/read-service.ts";
import { createTeamService } from "../src/modules/weddings/team-service.ts";
import { TeamInvitation } from "../src/modules/weddings/team-model.ts";
import type { EmailPayload, SendOutcome } from "../src/lib/email/resend.ts";

test("wedding onboarding, atomic bootstrap, durable replay and access boundaries", { skip: !process.env.TEST_MONGODB_URI, timeout: 120000 }, async (suite) => {
  const testDb = process.env.TEST_MONGODB_DB || "shaadisorted_test";
  assert.ok(/^shaadisorted_test(?:_[a-z0-9]+)?$/i.test(testDb));
  assert.notEqual(testDb, process.env.MONGODB_DB);
  assert.notEqual(process.env.NODE_ENV, "production");
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.MONGODB_DB = testDb;
  process.env.APP_ORIGIN = "http://localhost:3000";
  process.env.RATE_LIMIT_IP_SECRET = randomBytes(32).toString("hex");
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  process.env.RATE_LIMIT_MAX = "300";
  delete process.env.VERCEL; delete process.env.VERCEL_ENV;
  const run = randomUUID().replaceAll("-", "");
  const teamClock = new Date(Date.UTC(2500, 0, 2 + Number.parseInt(run.slice(0, 4), 16) % 350));
  const quotaPrefix = teamClock.toISOString().slice(0, 7);
  const emails = [`wedding-${run}-a@example.test`, `wedding-${run}-b@example.test`];
  const password = "isolated onboarding test password";
  const connection = await connectDatabase().catch(() => { throw new Error("Isolated wedding test database unavailable; connection details withheld."); });
  const db = connection.connection.db!;
  try {
    for (const plan of accessIndexPlan) {
      if (!(await db.listCollections({ name: plan.collection }, { nameOnly: true }).hasNext())) await db.createCollection(plan.collection);
      for (const { key, ...options } of plan.indexes) await db.collection(plan.collection).createIndex(key, options);
    }
    await register({ displayName: "Test A", email: emails[0], password });
    await register({ displayName: "Test B", email: emails[1], password });
    const alice = await login({ email: emails[0], password }), bob = await login({ email: emails[1], password });
    const aliceId = new Types.ObjectId(alice.user.id);

    await suite.test("blank creation saves all five records atomically with one Admin and a sealed gallery token", async () => {
      const key = randomUUID();
      const result = await createWedding(alice.token, key, {});
      assert.equal(result.replayed, false);
      assert.equal(result.wedding.status, "DRAFT");
      assert.deepEqual(result.wedding.couple, { partnerOneName: null, partnerTwoName: null });
      assert.equal(result.wedding.timezone, "Asia/Kolkata");
      assert.equal(result.wedding.myRole, "ADMIN");
      assert.equal(result.wedding.guestAccessEnabled, false);
      const id = new Types.ObjectId(result.wedding.id);
      const wedding = await Wedding.findById(id).lean();
      assert.equal(wedding?.adminCount, 1);
      assert.equal(wedding?.mediaUsage.reservedBytes, 0);
      assert.equal(await Membership.countDocuments({ weddingId: id, userId: aliceId, role: "ADMIN", status: "ACTIVE" }), 1);
      assert.equal(await db.collection("albums").countDocuments({ weddingId: id, title: "General", isDefault: true, status: "ACTIVE" }), 1);
      const link = await db.collection("guestLinks").findOne({ weddingId: id, scope: "GALLERY", status: "ACTIVE" });
      assert.ok(link && /^[a-f0-9]{64}$/.test(link.tokenHash));
      assert.equal(link.generation, 1);
      assert.ok(link.tokenEncrypted && Buffer.from(link.tokenEncrypted.iv, "base64url").length === 12);
      assert.ok(!("householdId" in link));
      const receipt = await WeddingCreation.findOne({ createdBy: aliceId, requestId: key }).select("+fingerprint").lean();
      assert.ok(receipt?.weddingId.equals(id));
      assert.deepEqual(Object.keys(receipt!).sort(), ["_id", "createdAt", "createdBy", "fingerprint", "requestId", "schemaVersion", "updatedAt", "weddingId"].sort());
      for (const secret of ["tokenHash", "tokenEncrypted", "creationFingerprint", "creationRequestId", "createdBy", "adminCount", "mediaUsage"]) assert.ok(!JSON.stringify(result.wedding).includes(secret));
      assert.equal((await readWeddingContext(alice.token, result.wedding.id)).wedding.id, result.wedding.id);
      await assert.rejects(() => readWeddingContext(bob.token, result.wedding.id), { status: 404 });
      assert.equal((await readWeddingSelection(bob.token)).items.length, 0);
      assert.ok(!(await db.collection("weddingCreations").indexes()).some((index) => index.expireAfterSeconds !== undefined));
    });
    await suite.test("concurrent identical requests converge; different accepted input conflicts; key scope is per creator", async () => {
      const key = randomUUID();
      const input = { couple: { partnerOneName: " Aanya ", partnerTwoName: "Arjun" }, city: " Jaipur " };
      const results = await Promise.all(Array.from({ length: 4 }, () => createWedding(alice.token, key, input)));
      assert.equal(new Set(results.map((result) => result.wedding.id)).size, 1);
      assert.equal(results.filter((result) => !result.replayed).length, 1);
      assert.equal(await Wedding.countDocuments({ createdBy: aliceId, creationRequestId: key }), 1);
      const id = new Types.ObjectId(results[0].wedding.id);
      assert.equal(await db.collection("albums").countDocuments({ weddingId: id }), 1);
      assert.equal(await db.collection("guestLinks").countDocuments({ weddingId: id }), 1);
      assert.equal((await createWedding(alice.token, key, { couple: { partnerOneName: "Aanya", partnerTwoName: "Arjun" }, city: "Jaipur", timezone: "Asia/Kolkata" })).replayed, true);
      await assert.rejects(() => createWedding(alice.token, key, { ...input, city: "Delhi" }), { code: "IDEMPOTENCY_KEY_REUSED", status: 409 });
      const other = await createWedding(bob.token, key, input);
      assert.notEqual(other.wedding.id, results[0].wedding.id);
      assert.equal(await Membership.countDocuments({ weddingId: new Types.ObjectId(other.wedding.id), userId: aliceId }), 0);
    });
    await suite.test("a mid-transaction write failure leaves no receipt or orphan wedding and the same key can retry", async (context) => {
      const key = randomUUID();
      const stub = context.mock.method(Membership, "create", async () => { throw new Error("Injected bootstrap failure"); });
      try { await assert.rejects(() => createWedding(alice.token, key, {}), { status: 503 }); }
      finally { stub.mock.restore(); }
      assert.equal(await Wedding.countDocuments({ createdBy: aliceId, creationRequestId: key }), 0);
      assert.equal(await WeddingCreation.countDocuments({ createdBy: aliceId, requestId: key }), 0);
      assert.equal((await createWedding(alice.token, key, {})).replayed, false);
    });
    await suite.test("replay checks current membership/state and permanent receipts prevent recreation after hard deletion", async () => {
      const key = randomUUID();
      const result = await createWedding(alice.token, key, {});
      const id = new Types.ObjectId(result.wedding.id);
      await Membership.updateOne({ weddingId: id, userId: aliceId }, { $set: { status: "REVOKED" } });
      await assert.rejects(() => createWedding(alice.token, key, {}), { status: 404 });
      await Membership.updateOne({ weddingId: id, userId: aliceId }, { $set: { status: "ACTIVE" } });
      await Wedding.updateOne({ _id: id }, { $set: { status: "DELETING" } });
      await assert.rejects(() => createWedding(alice.token, key, {}), { status: 404 });
      // Only this suite's synthetic record is removed; the retained key is intentionally left.
      await Wedding.deleteOne({ _id: id, createdBy: aliceId });
      await assert.rejects(() => createWedding(alice.token, key, {}), { status: 404 });
      assert.equal(await Wedding.countDocuments({ _id: id }), 0);
      assert.equal(await WeddingCreation.countDocuments({ createdBy: aliceId, requestId: key }), 1);
      await assert.rejects(() => createWedding(alice.token, key, { city: "Changed" }), { code: "IDEMPOTENCY_KEY_REUSED" });
    });
    await suite.test("missing encryption configuration and revoked sessions fail without partial creation", async () => {
      const key = randomUUID(), saved = process.env.TOKEN_ENCRYPTION_KEY;
      delete process.env.TOKEN_ENCRYPTION_KEY;
      try { await assert.rejects(() => createWedding(alice.token, key, {}), { status: 503 }); }
      finally { process.env.TOKEN_ENCRYPTION_KEY = saved; }
      assert.equal(await WeddingCreation.countDocuments({ createdBy: aliceId, requestId: key }), 0);
      const session = await login({ email: emails[0], password });
      await logout(session.token);
      await assert.rejects(() => createWedding(session.token, key, {}), { status: 401 });
      await assert.rejects(() => createWedding(undefined, key, {}), { status: 401 });
      assert.equal(await Wedding.countDocuments({ createdBy: aliceId, creationRequestId: key }), 0);
    });
    await suite.test("settings enforce member access and preserve the winning edit across conflicting saves", async () => {
      const { wedding } = await createWedding(alice.token, randomUUID(), {
        couple: { partnerOneName: "Aanya", partnerTwoName: "Arjun" }, city: "Pune", weddingDate: "2000-02-29",
      });
      const weddingId = new Types.ObjectId(wedding.id);
      const bobId = new Types.ObjectId(bob.user.id);
      const handler = createApiHandler();
      const url = `http://localhost:3000/api/weddings/${wedding.id}`;
      const get = (token: string) => handler(new Request(url, { headers: { Cookie: `ss_session=${token}` } }));
      const patch = (token: string, fields: object) => handler(new Request(url, {
        method: "PATCH",
        headers: { Origin: "http://localhost:3000", "Content-Type": "application/json", Cookie: `ss_session=${token}` },
        body: JSON.stringify(fields),
      }));

      assert.equal((await get("")).status, 401);
      assert.equal((await get(bob.token)).status, 404);
      assert.equal((await patch(bob.token, { expectedVersion: 0, city: "Jaipur" })).status, 404);
      assert.equal((await patch(alice.token, { expectedVersion: 0, guestAccessEnabled: true })).status, 422);
      await Membership.create({
        weddingId, userId: bobId, role: "ORGANISER", status: "ACTIVE", joinedAt: new Date(), version: 0,
      });
      assert.equal((await (await get(bob.token)).json()).data.myRole, "ORGANISER");
      const saved = await patch(bob.token, {
        expectedVersion: 0, couple: { partnerOneName: null }, weddingDate: null, introduction: "Welcome!", overallBudgetPaise: 0,
      });
      assert.equal(saved.status, 200);
      assert.equal(saved.headers.get("cache-control"), "private, no-store");
      const result = (await saved.json()).data;
      assert.deepEqual(result.couple, { partnerOneName: null, partnerTwoName: "Arjun" });
      assert.equal(result.weddingDate, null);
      assert.equal(result.overallBudgetPaise, 0);
      assert.equal(result.status, "DRAFT");
      assert.equal(result.guestAccessEnabled, false);
      assert.equal(result.version, 1);

      const outcomes = await Promise.all([
        patch(alice.token, { expectedVersion: 1, overallBudgetPaise: 750 }),
        patch(bob.token, { expectedVersion: 1, overallBudgetPaise: 900 }),
      ]);
      assert.deepEqual(outcomes.map((reply) => reply.status).sort(), [200, 409]);
      const winner = (await outcomes.find((reply) => reply.ok)!.json()).data;
      const conflict = (await outcomes.find((reply) => reply.status === 409)!.json()).error;
      assert.equal(conflict.code, "VERSION_CONFLICT");
      assert.deepEqual(conflict.details, { currentVersion: 2 });
      const reloaded = (await (await get(bob.token)).json()).data;
      assert.equal(reloaded.overallBudgetPaise, winner.overallBudgetPaise);
      assert.equal(reloaded.version, 2);
      assert.equal((await Wedding.findById(weddingId).lean())?.invitationContentVersion, 1);
      await Membership.updateOne({ weddingId, userId: bobId }, { $set: { status: "REVOKED" } });
      assert.equal((await patch(bob.token, { expectedVersion: 2, city: null })).status, 404);
      await Wedding.updateOne({ _id: weddingId }, { $set: { status: "DELETING" } });
      assert.equal((await patch(alice.token, { expectedVersion: 2, city: null })).status, 404);
    });
    await suite.test("team invitation delivery, matching-email acceptance, replacement and scoped removal", async () => {
      const { wedding } = await createWedding(alice.token, randomUUID(), {});
      const unrelated = (await createWedding(bob.token, randomUUID(), {})).wedding;
      const weddingId = new Types.ObjectId(wedding.id);
      const bobId = new Types.ObjectId(bob.user.id);
      const outbox: EmailPayload[] = [];
      let outcome: SendOutcome = { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" };
      let now = teamClock;
      const team = createTeamService({
        preflight: () => ({ from: "test@example.test", origin: "http://localhost:3000", dailyLimit: 50, monthlyLimit: 50 }),
        send: async (payload) => { outbox.push(payload); return outcome; },
      }, () => now);
      const route = createApiHandler(undefined, undefined, team);
      const request = (path: string, token: string, method = "GET", data?: object) => route(new Request(`http://localhost:3000${path}`, {
        method, headers: { Origin: "http://localhost:3000", "Content-Type": "application/json", Cookie: `ss_session=${token}` },
        ...(data ? { body: JSON.stringify(data) } : {}),
      }));
      const invites = `/api/weddings/${wedding.id}/team-invitations`;
      const members = `/api/weddings/${wedding.id}/members`;
      const accept = "/api/team-invitations/accept";
      const extractToken = (payload: EmailPayload) => {
        const link = payload.text.split("\n").find((line) => line.startsWith("http://localhost"));
        assert.ok(link);
        const url = new URL(link);
        assert.equal(url.pathname, "/team-invitation");
        assert.equal(url.search, "");
        return new URLSearchParams(url.hash.slice(1)).get("token")!;
      };

      assert.equal((await request(invites, bob.token)).status, 404);
      const sends = await Promise.all([
        request(invites, alice.token, "POST", { email: emails[1].toUpperCase(), role: "ORGANISER" }),
        request(invites, alice.token, "POST", { email: emails[1], role: "ORGANISER" }),
      ]);
      assert.deepEqual(sends.map((response) => response.status).sort(), [201, 409]);
      const first = (await sends.find((response) => response.ok)!.json()).data.invitation;
      assert.equal(first.delivery.status, "UNKNOWN");
      assert.equal(outbox.length, 1);
      const oldToken = extractToken(outbox[0]);
      assert.ok(!JSON.stringify(first).includes(oldToken));
      assert.equal((await request(accept, alice.token, "POST", { token: oldToken })).status, 403);
      assert.equal((await request(accept, "", "POST", { token: oldToken })).status, 401);
      assert.equal((await request(`/api/weddings/${unrelated.id}/team-invitations/${first.id}/replace`, bob.token, "POST", { confirm: true })).status, 404);
      outcome = { status: "SENT", providerMessageId: "synthetic-provider-id" };
      const replaced = await request(`${invites}/${first.id}/replace`, alice.token, "POST", { confirm: true });
      assert.equal(replaced.status, 201);
      assert.equal((await request(accept, bob.token, "POST", { token: oldToken })).status, 400);
      const nextToken = extractToken(outbox[1]);
      const accepted = await Promise.all(Array.from({ length: 2 }, () => request(accept, bob.token, "POST", { token: nextToken })));
      assert.deepEqual(accepted.map((response) => response.status), [200, 200]);
      const member = (await accepted[0].json()).data.membership;
      assert.equal(member.role, "ORGANISER");
      assert.equal(await Membership.countDocuments({ weddingId, userId: bobId }), 1);
      assert.equal((await request(invites, bob.token)).status, 403);
      assert.equal((await request(invites, alice.token, "POST", { email: emails[1], role: "ADMIN" })).status, 409);
      const page = (await (await request(`${members}?limit=1`, bob.token)).json()).data;
      assert.equal(page.items.length, 1);
      assert.ok(page.nextCursor);
      assert.equal((await request(`${members}?cursor=${page.nextCursor}`, alice.token)).status, 400);
      assert.equal((await request(`${members}/${alice.user.id}?expectedVersion=0`, alice.token, "DELETE")).status, 409);
      assert.equal((await request(`${members}/${bob.user.id}?expectedVersion=12`, alice.token, "DELETE")).status, 409);
      assert.equal((await request(`${members}/${bob.user.id}?expectedVersion=${member.version}`, alice.token, "DELETE")).status, 204);
      assert.equal((await request(accept, bob.token, "POST", { token: nextToken })).status, 400);
      assert.equal((await request(members, bob.token)).status, 404);
      assert.equal((await readWeddingContext(bob.token, unrelated.id)).wedding.myRole, "ADMIN");

      const adminInvite = await request(invites, alice.token, "POST", { email: emails[1], role: "ADMIN" });
      assert.equal(adminInvite.status, 201);
      const adminToken = extractToken(outbox[2]);
      assert.equal((await request(accept, bob.token, "POST", { token: adminToken })).status, 200);
      assert.equal((await request(accept, bob.token, "POST", { token: nextToken })).status, 400);
      assert.equal((await Wedding.findById(weddingId).lean())?.adminCount, 2);
      assert.equal((await request(members, bob.token)).status, 200);

      const expiredInvite = await request(invites, alice.token, "POST", { email: `later-${run}@example.test`, role: "ADMIN" });
      assert.equal(expiredInvite.status, 201);
      const expired = (await expiredInvite.json()).data.invitation;
      now = new Date(teamClock.getTime() + 8 * 86400000);
      assert.equal((await request(accept, bob.token, "POST", { token: extractToken(outbox[3]) })).status, 400);
      const expiredPage = (await (await request(`${invites}?status=EXPIRED`, alice.token)).json()).data;
      assert.ok(expiredPage.items.some((item: { id: string }) => item.id === expired.id));
      assert.equal(await TeamInvitation.countDocuments({ weddingId, status: "ACCEPTED" }), 2);
    });
    await suite.test("API creation returns 201 then replay 200, with safe DTOs and current account enforcement", async () => {
      const handler = createApiHandler();
      const key = randomUUID();
      const request = (body = "{}") => new Request("http://localhost:3000/api/weddings", { method: "POST", headers: { Origin: "http://localhost:3000", "Content-Type": "application/json", "Idempotency-Key": key, Cookie: `ss_session=${alice.token}` }, body });
      const first = await handler(request()), replay = await handler(request());
      assert.equal(first.status, 201);
      assert.equal(replay.status, 200);
      const firstBody = await first.json(), replayBody = await replay.json();
      assert.equal(firstBody.data.id, replayBody.data.id);
      assert.equal(first.headers.get("set-cookie"), null);
      assert.equal(first.headers.get("cache-control"), "private, no-store");
      assert.ok(first.headers.get("x-ratelimit-limit"));
      assert.ok(!JSON.stringify(firstBody).includes(key));
      const forged = await handler(request('{"createdBy":"700000000000000000000001","role":"ADMIN"}'));
      assert.equal(forged.status, 422);
      await User.updateOne({ _id: aliceId }, { $set: { status: "DISABLED" } });
      assert.equal((await handler(request())).status, 401);
    });
  } finally {
    // Isolated test fixtures only: production creation receipts are never deleted.
    const users = await User.find({ emailNormalized: { $in: emails } }).select("_id").lean();
    const ids = users.map((user) => user._id);
    const receipts = await WeddingCreation.find({ createdBy: { $in: ids } }).select("weddingId").lean();
    const weddingIds = receipts.map((receipt) => receipt.weddingId);
    await db.collection("emailDeliveries").deleteMany({ scope: "TEAM", weddingId: { $in: weddingIds } });
    await db.collection("teamInvitations").deleteMany({ weddingId: { $in: weddingIds } });
    await db.collection<{ _id: string }>("providerUsage").deleteMany({ _id: { $in: [`resend:MONTH:${quotaPrefix}`, `resend:DAY:${teamClock.toISOString().slice(0, 10)}`] } });
    await db.collection("guestLinks").deleteMany({ weddingId: { $in: weddingIds } });
    await db.collection("albums").deleteMany({ weddingId: { $in: weddingIds } });
    await db.collection("memberships").deleteMany({ userId: { $in: ids } });
    await db.collection("weddings").deleteMany({ createdBy: { $in: ids } });
    await db.collection("weddingCreations").deleteMany({ createdBy: { $in: ids } });
    await db.collection("sessions").deleteMany({ userId: { $in: ids } });
    await db.collection("users").deleteMany({ _id: { $in: ids } });
    const digest = createHmac("sha256", process.env.RATE_LIMIT_IP_SECRET!).update("127.0.0.1").digest("hex");
    await db.collection<{ _id: string }>("rateLimits").deleteMany({ _id: { $regex: `^local:${digest}:` } });
    await mongoose.disconnect();
  }
});
