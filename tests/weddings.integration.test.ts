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
