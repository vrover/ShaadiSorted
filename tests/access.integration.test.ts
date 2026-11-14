import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import mongoose, { Types } from "mongoose";

import { accessIndexPlan } from "../src/lib/db/access-indexes.ts";
import { connectDatabase } from "../src/lib/db/connect.ts";
import { createApiHandler } from "../src/lib/http/api-handler.ts";
import { consumeApiLimit } from "../src/lib/rate-limit/api-limit.ts";
import { AccountEmail, EmailUsage } from "../src/lib/email/models.ts";
import { emailPeriods, settleAccountEmail } from "../src/lib/email/quota.ts";
import type { EmailPayload, EmailSettings, SendOutcome } from "../src/lib/email/resend.ts";
import { createPasswordResetService } from "../src/modules/auth/password-reset.ts";
import { inspectSession, login, logout, register } from "../src/modules/auth/service.ts";
import { PasswordReset, Session, User } from "../src/modules/auth/models.ts";
import { readWeddingContext, readWeddingSelection } from "../src/modules/weddings/read-service.ts";

test("persisted account, reset, session, tenant-isolation, and cross-process limiter journeys", { skip: !process.env.TEST_MONGODB_URI, timeout: 180000 }, async (suite) => {
  const testDb = process.env.TEST_MONGODB_DB || "shaadisorted_test";
  assert.ok(/^shaadisorted_test(?:_[a-z0-9]+)?$/i.test(testDb), "Integration database must be named shaadisorted_test or shaadisorted_test_<suffix>.");
  assert.notEqual(testDb, process.env.MONGODB_DB, "The integration database must differ from the app database.");
  assert.notEqual(process.env.NODE_ENV, "production", "Never run this suite with production settings.");
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.MONGODB_DB = testDb;
  process.env.APP_ORIGIN = "http://localhost:3000";
  process.env.RATE_LIMIT_IP_SECRET = randomUUID() + randomUUID();
  process.env.RATE_LIMIT_MAX = "300";
  process.env.RATE_LIMIT_WINDOW_SECONDS = "60";
  process.env.SESSION_TTL_SECONDS = "604800";
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  const run = randomUUID().replaceAll("-", "");
  const aliceEmail = `ss-${run}-alice@example.test`, bobEmail = `ss-${run}-bob@example.test`;
  const password = "a very private test password";
  const weddingIds = [new Types.ObjectId(), new Types.ObjectId()];
  const resetUsageKeys: string[] = [];
  const connection = await connectDatabase().catch(() => {
    throw new Error("Test database connection failed. Check dedicated development/test Atlas settings and network access; driver details were withheld.");
  });
  const db = connection.connection.db!;
  try {
    // Explicit test setup: no runtime auto-indexing and no database/collection drops.
    for (const plan of accessIndexPlan) {
      if (!(await db.listCollections({ name: plan.collection }, { nameOnly: true }).hasNext())) await db.createCollection(plan.collection);
      for (const { key, ...options } of plan.indexes) await db.collection(plan.collection).createIndex(key, options);
    }
    await suite.test("registration is generic, concurrent-safe, separate from sign-in, and never overwrites", async () => {
      const first = await register({ displayName: "Alice", email: aliceEmail, password });
      const repeated = await Promise.all(Array.from({ length: 3 }, () => register({ displayName: "Replacement", email: aliceEmail.toUpperCase(), password: "a different private password" })));
      for (const acknowledgement of repeated) assert.deepEqual(acknowledgement, first);
      assert.equal(await User.countDocuments({ emailNormalized: aliceEmail }), 1);
      const user = await User.findOne({ emailNormalized: aliceEmail }).lean();
      assert.equal(user?.displayName, "Alice");
      assert.equal(await Session.countDocuments({ userId: user?._id }), 0);
      await assert.rejects(() => login({ email: aliceEmail, password: "a different private password" }), { code: "INVALID_CREDENTIALS" });
    });
    await suite.test("opaque sessions expire, rotate, revoke, and follow current account/auth version", async () => {
      const first = await login({ email: aliceEmail, password });
      assert.ok(/^[A-Za-z0-9_-]{43}$/.test(first.token));
      const stored = await Session.findOne({ userId: new Types.ObjectId(first.user.id), revokedAt: null }).select("+tokenHash").lean();
      assert.ok(stored && stored.tokenHash !== first.token && /^[a-f0-9]{64}$/.test(stored.tokenHash));
      assert.ok(!JSON.stringify(await inspectSession(first.token)).includes(first.token));
      const rotated = await login({ email: aliceEmail, password }, first.token);
      assert.equal(await inspectSession(first.token), null);
      assert.ok(await inspectSession(rotated.token));
      await User.updateOne({ _id: first.user.id }, { $inc: { authVersion: 1 } });
      assert.equal(await inspectSession(rotated.token), null);
      const current = await login({ email: aliceEmail, password });
      await User.updateOne({ _id: first.user.id }, { $set: { status: "DISABLED" } });
      assert.equal(await inspectSession(current.token), null);
      await assert.rejects(() => login({ email: aliceEmail, password }), { code: "INVALID_CREDENTIALS" });
      await User.updateOne({ _id: first.user.id }, { $set: { status: "ACTIVE" } });
      const expiring = await login({ email: aliceEmail, password });
      assert.equal(await inspectSession(expiring.token, new Date(Date.now() + 8 * 86400000)), null);
      await logout(expiring.token);
      assert.equal(await inspectSession(expiring.token), null);
      await assert.rejects(() => login({ email: `unknown-${run}@example.test`, password }), { code: "INVALID_CREDENTIALS" });
    });
    await suite.test("selector and direct wedding reads enforce membership and wedding-specific roles", async () => {
      await register({ displayName: "Bob", email: bobEmail, password });
      const alice = await login({ email: aliceEmail, password }), bob = await login({ email: bobEmail, password });
      const aliceId = new Types.ObjectId(alice.user.id), bobId = new Types.ObjectId(bob.user.id);
      await db.collection("weddings").insertMany(weddingIds.map((_id, index) => ({ _id, couple: { partnerOneName: `Test ${index}`, partnerTwoName: "Wedding" }, status: "DRAFT", city: null, weddingDate: null,
        createdBy: aliceId, creationRequestId: randomUUID(), themeKey: "warm-ivory", timezone: "Asia/Kolkata", introduction: "", coverPhotoId: null, guestAccessEnabled: false,
        overallBudgetPaise: null, currency: "INR", version: 0, createdAt: new Date(), updatedAt: new Date() })));
      await db.collection("memberships").insertMany([
        { weddingId: weddingIds[0], userId: aliceId, role: "ADMIN", status: "ACTIVE" },
        { weddingId: weddingIds[1], userId: aliceId, role: "ORGANISER", status: "ACTIVE" },
        { weddingId: weddingIds[0], userId: bobId, role: "ORGANISER", status: "ACTIVE" },
      ]);
      assert.equal((await readWeddingSelection(alice.token)).items.length, 2);
      assert.equal((await readWeddingSelection(bob.token)).items.length, 1);
      assert.equal((await readWeddingContext(alice.token, weddingIds[0].toString())).wedding.myRole, "ADMIN");
      assert.equal((await readWeddingContext(alice.token, weddingIds[1].toString())).wedding.myRole, "ORGANISER");
      await assert.rejects(() => readWeddingContext(bob.token, weddingIds[1].toString()), { status: 404 });
      await assert.rejects(() => readWeddingContext(undefined, weddingIds[0].toString()), { status: 401 });
      await db.collection("memberships").updateOne({ weddingId: weddingIds[0], userId: aliceId }, { $set: { status: "REVOKED" } });
      await assert.rejects(() => readWeddingContext(alice.token, weddingIds[0].toString()), { status: 404 });
      assert.equal((await readWeddingSelection(alice.token)).items.length, 1);
      assert.equal((await readWeddingContext(alice.token, weddingIds[1].toString())).wedding.myRole, "ORGANISER");
      const cursor = (await db.collection("memberships").findOne({ userId: aliceId }))!._id.toString() + "." + "x".repeat(43);
      await assert.rejects(() => readWeddingSelection(bob.token, cursor), { code: "INVALID_CURSOR" });
      await assert.rejects(() => readWeddingSelection(bob.token, `${weddingIds[0]}.${"é".repeat(43)}`), { code: "INVALID_CURSOR" });
    });
    await suite.test("two application processes share one IP allowance across API paths", async () => {
      process.env.RATE_LIMIT_MAX = "5";
      const now = Math.floor(Date.now() / 60000) * 60000 + 120000;
      function runChild(): Promise<number> {
        return new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(new URL("./fixtures/limit-child.ts", import.meta.url)), { execArgv: ["--conditions=react-server"], env: { ...process.env, LIMIT_TEST_NOW: String(now) }, stdio: ["ignore", "ignore", "ignore", "ipc"] });
          let allowed: number | undefined;
          const timer = setTimeout(() => { child.kill(); reject(new Error("Limiter child timed out")); }, 40000);
          child.on("message", (value) => { if (value && typeof value === "object" && "allowed" in value && typeof value.allowed === "number") allowed = value.allowed; });
          child.on("error", () => { clearTimeout(timer); reject(new Error("Limiter child could not start")); });
          child.on("exit", (code) => { clearTimeout(timer); if (code === 0 && allowed !== undefined) resolve(allowed); else reject(new Error("Limiter child failed")); });
        });
      }
      const counts = await Promise.all([runChild(), runChild()]);
      assert.equal(counts[0] + counts[1], 5);
      const records = await db.collection("rateLimits").find({ windowStart: new Date(now) }).toArray();
      assert.equal(records.length, 1);
      assert.equal(records[0].count, 20);
      assert.equal((await consumeApiLimit(new Request("http://localhost:3000/api/other"), now + 60000)).allowed, true);
      process.env.RATE_LIMIT_MAX = "300";
    });
    await suite.test("actual API login emits only a cookie credential and logout invalidates it", async () => {
      const handler = createApiHandler();
      const requestHeaders = { "Content-Type": "application/json", Origin: "http://localhost:3000" };
      const registration = await handler(new Request("http://localhost:3000/api/auth/register", { method: "POST", headers: requestHeaders, body: JSON.stringify({ displayName: "Alice", email: aliceEmail, password }) }));
      assert.equal(registration.status, 200);
      assert.equal(registration.headers.get("set-cookie"), null);
      const signedIn = await handler(new Request("http://localhost:3000/api/auth/login", { method: "POST", headers: requestHeaders, body: JSON.stringify({ email: aliceEmail, password }) }));
      assert.equal(signedIn.status, 200);
      const cookie = signedIn.headers.get("set-cookie")!.split(";")[0];
      const body = await signedIn.text();
      assert.ok(!body.includes(cookie.split("=")[1]));
      assert.ok(!body.includes("passwordHash") && !body.includes("authVersion"));
      const sessionRequest = () => new Request("http://localhost:3000/api/auth/session", { headers: { Cookie: cookie } });
      assert.equal((await (await handler(sessionRequest())).json()).data.authenticated, true);
      const signedOut = await handler(new Request("http://localhost:3000/api/auth/logout", { method: "POST", headers: { ...requestHeaders, Cookie: cookie }, body: "{}" }));
      assert.equal(signedOut.status, 204);
      assert.equal(await signedOut.text(), "");
      assert.equal((await (await handler(sessionRequest())).json()).data.authenticated, false);
    });
    // Keep the injected clock in unused future UTC periods so quota fixtures are isolated too.
    let now = new Date(Date.UTC(2100 + parseInt(run.slice(0, 4), 16) % 7000, parseInt(run.slice(4, 6), 16) % 12, 10, 12));
    const settings: EmailSettings = { origin: "http://localhost:3000", from: "test@example.test", dailyLimit: 100, monthlyLimit: 100 };
    const outgoing: EmailPayload[] = [];
    let sendOutcome: SendOutcome = { status: "SENT", providerMessageId: "injected-test-acceptance" };
    const resets = createPasswordResetService({ preflight: () => ({ ...settings }), send: async (payload) => {
      outgoing.push(payload); return sendOutcome;
    } }, () => now);
    const newestToken = () => {
      const line = outgoing.at(-1)?.text.split("\n").find((value) => value.startsWith("http://localhost:3000/reset-password#"));
      assert.ok(line, "Injected transport must receive a reset link in memory");
      return new URLSearchParams(new URL(line).hash.slice(1)).get("token")!;
    };
    for (const period of emailPeriods(settings, now)) {
      assert.equal(await EmailUsage.countDocuments({ _id: period.key }), 0, "Test quota period must be unused");
      resetUsageKeys.push(period.key);
    }
    await suite.test("reset issuance is generic and hash-only; GET never consumes; replacement revokes old links", async () => {
      const before = outgoing.length;
      const unknown = await resets.request({ email: `unknown-${run}@example.test` });
      assert.equal(outgoing.length, before);
      const known = await resets.request({ email: aliceEmail.toUpperCase() });
      assert.deepEqual(known, unknown);
      assert.equal(outgoing.length, before + 1);
      const firstToken = newestToken();
      const user = await User.findOne({ emailNormalized: aliceEmail }).lean();
      const stored = await PasswordReset.findOne({ userId: user!._id, status: "PENDING" }).select("+tokenHash").lean();
      assert.ok(stored && stored.tokenHash !== firstToken);
      assert.equal(stored.expiresAt.getTime() - now.getTime(), 30 * 60000);
      const deliveries = await AccountEmail.find({ recipientUserId: user!._id }).lean();
      assert.ok(!JSON.stringify(deliveries).includes(firstToken));
      assert.ok(!JSON.stringify(deliveries).includes("text\""));
      const getResponse = await createApiHandler(undefined, resets)(new Request("http://localhost:3000/api/auth/reset-password"));
      assert.equal(getResponse.status, 405);
      assert.equal((await PasswordReset.findById(stored._id).lean())?.status, "PENDING");
      await resets.request({ email: aliceEmail });
      assert.equal((await PasswordReset.findById(stored._id).lean())?.status, "REVOKED");
      await assert.rejects(() => resets.reset({ token: firstToken, newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID", status: 400 });
      assert.equal(await PasswordReset.countDocuments({ userId: user!._id, status: "PENDING" }), 1);
    });
    await suite.test("invalid, expired, disabled-account and auth-version-stale reset links never change a password", async () => {
      await assert.rejects(() => resets.reset({ token: "invalid", newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID" });
      await assert.rejects(() => resets.reset({ token: "x".repeat(43), newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID" });
      const token = newestToken(), originalNow = now;
      now = new Date(now.getTime() + 31 * 60000);
      await assert.rejects(() => resets.reset({ token, newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID" });
      now = originalNow;
      const user = await User.findOne({ emailNormalized: aliceEmail }).lean();
      await User.updateOne({ _id: user!._id }, { $set: { status: "DISABLED" } });
      const sent = outgoing.length;
      await resets.request({ email: aliceEmail });
      assert.equal(outgoing.length, sent);
      await assert.rejects(() => resets.reset({ token, newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID" });
      await User.updateOne({ _id: user!._id }, { $set: { status: "ACTIVE" }, $inc: { authVersion: 1 } });
      await assert.rejects(() => resets.reset({ token, newPassword: "a reset test password" }), { code: "RESET_LINK_INVALID" });
      assert.ok(await login({ email: aliceEmail, password }));
    });
    await suite.test("only one concurrent reset consumes a token and all prior sessions become invalid", async () => {
      const first = await login({ email: aliceEmail, password }), second = await login({ email: aliceEmail, password });
      await resets.request({ email: aliceEmail });
      const token = newestToken(), replacement = "  a new exact reset password  ";
      const sessionCount = await Session.countDocuments({ userId: first.user.id });
      const results = await Promise.allSettled([resets.reset({ token, newPassword: replacement }), resets.reset({ token, newPassword: replacement })]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const rejected = results.find((result) => result.status === "rejected");
      assert.ok(rejected?.status === "rejected" && rejected.reason.code === "RESET_LINK_INVALID");
      assert.equal(await inspectSession(first.token), null);
      assert.equal(await inspectSession(second.token), null);
      assert.equal(await Session.countDocuments({ userId: first.user.id }), sessionCount, "Reset never creates an automatic login");
      await assert.rejects(() => login({ email: aliceEmail, password }), { code: "INVALID_CREDENTIALS" });
      await assert.rejects(() => login({ email: aliceEmail, password: replacement.trim() }), { code: "INVALID_CREDENTIALS" });
      assert.ok(await login({ email: aliceEmail, password: replacement }));
      await assert.rejects(() => resets.reset({ token, newPassword: replacement }), { code: "RESET_LINK_INVALID" });
    });
    await suite.test("reset API clears its cookie, returns no credential and invalidates a different existing session", async () => {
      const signedIn = await login({ email: aliceEmail, password: "  a new exact reset password  " });
      const handler = createApiHandler(undefined, resets);
      const headers = { "Content-Type": "application/json", Origin: "http://localhost:3000" };
      const requested = await handler(new Request("http://localhost:3000/api/auth/forgot-password", { method: "POST", headers, body: JSON.stringify({ email: aliceEmail }) }));
      assert.equal(requested.status, 202);
      const token = newestToken();
      assert.ok(!(await requested.text()).includes(token));
      const response = await handler(new Request("http://localhost:3000/api/auth/reset-password", { method: "POST", headers, body: JSON.stringify({ token, newPassword: "another reset test password" }) }));
      assert.equal(response.status, 200);
      assert.ok(response.headers.get("set-cookie")?.includes("Max-Age=0"));
      assert.ok(!(await response.text()).includes(token));
      assert.equal(await inspectSession(signedIn.token), null);
    });
    await suite.test("concurrent issuance leaves one pending credential; send failures/unknown outcomes settle quota truthfully", async () => {
      const user = await User.findOne({ emailNormalized: aliceEmail }).lean();
      const before = outgoing.length;
      await Promise.all(Array.from({ length: 4 }, () => resets.request({ email: aliceEmail })));
      assert.equal(outgoing.length, before + 4);
      assert.equal(await PasswordReset.countDocuments({ userId: user!._id, status: "PENDING" }), 1);
      sendOutcome = { status: "FAILED", code: "EMAIL_REJECTED" };
      await resets.request({ email: aliceEmail });
      const failed = await AccountEmail.findOne({ recipientUserId: user!._id, status: "FAILED" }).lean();
      assert.equal(failed?.quotaReservation.state, "RELEASED");
      assert.equal(await PasswordReset.countDocuments({ userId: user!._id, status: "PENDING" }), 0);
      sendOutcome = { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" };
      await resets.request({ email: aliceEmail });
      const unknown = await AccountEmail.findOne({ recipientUserId: user!._id, status: "UNKNOWN" }).lean();
      assert.equal(unknown?.quotaReservation.state, "UNCERTAIN");
      assert.equal(await PasswordReset.countDocuments({ userId: user!._id, status: "PENDING" }), 1);
      const usage = await EmailUsage.findById(unknown!.quotaReservation.dayKey).lean();
      await settleAccountEmail(unknown!._id, sendOutcome, now);
      assert.equal((await EmailUsage.findById(unknown!.quotaReservation.dayKey).lean())?.uncertain, usage?.uncertain);
    });
    await suite.test("failed account mutation rolls back reset consumption", async (context) => {
      const user = await User.findOne({ emailNormalized: aliceEmail }).lean();
      const pending = await PasswordReset.findOne({ userId: user!._id, status: "PENDING" }).lean();
      const token = newestToken();
      const stub = context.mock.method(User, "updateOne", async () => ({ modifiedCount: 0 }));
      await assert.rejects(() => resets.reset({ token, newPassword: "a password that must not persist" }), { code: "RESET_LINK_INVALID" });
      stub.mock.restore();
      assert.equal((await PasswordReset.findById(pending!._id).lean())?.status, "PENDING");
      assert.ok(await login({ email: aliceEmail, password: "another reset test password" }));
    });
    await suite.test("configured test-recipient mode never emails a different account", async () => {
      settings.testRecipient = bobEmail.toUpperCase();
      sendOutcome = { status: "SENT", providerMessageId: "injected-test-recipient" };
      try {
        const before = outgoing.length;
        const blocked = await resets.request({ email: aliceEmail });
        const unknown = await resets.request({ email: `unknown-${run}@example.test` });
        assert.deepEqual(blocked, unknown);
        assert.equal(outgoing.length, before);
        await resets.request({ email: bobEmail });
        assert.equal(outgoing.length, before + 1);
        assert.equal(outgoing.at(-1)?.to[0], bobEmail);
      } finally { delete settings.testRecipient; }
    });
    await suite.test("day/month capacity is shared and atomic; exhausted preflight is uniform before account lookup", async () => {
      now = new Date(Date.UTC(now.getUTCFullYear() + 1, now.getUTCMonth(), 10, 12));
      settings.dailyLimit = 2; settings.monthlyLimit = 2;
      for (const period of emailPeriods(settings, now)) {
        assert.equal(await EmailUsage.countDocuments({ _id: period.key }), 0);
        resetUsageKeys.push(period.key);
      }
      sendOutcome = { status: "SENT", providerMessageId: "injected-quota-test" };
      const before = outgoing.length;
      await Promise.allSettled(Array.from({ length: 6 }, (_, index) => resets.request({ email: index % 2 ? aliceEmail : bobEmail })));
      assert.equal(outgoing.length, before + 2);
      for (const key of resetUsageKeys.slice(-2)) {
        const usage = await EmailUsage.findById(key).lean();
        assert.equal(usage?.committed, 2);
        assert.equal(usage?.reserved, 0);
        assert.equal(usage?.uncertain, 0);
      }
      for (const email of [aliceEmail, `unknown-${run}@example.test`]) {
        await assert.rejects(() => resets.request({ email }), { code: "EMAIL_QUOTA_EXCEEDED", status: 503 });
      }
    });
    await suite.test("monthly quota contention rolls back the matching daily reservation", async () => {
      now = new Date(Date.UTC(now.getUTCFullYear() + 1, now.getUTCMonth(), 10, 12));
      settings.dailyLimit = 100; settings.monthlyLimit = 1;
      for (const period of emailPeriods(settings, now)) {
        assert.equal(await EmailUsage.countDocuments({ _id: period.key }), 0);
        resetUsageKeys.push(period.key);
      }
      const before = outgoing.length;
      await Promise.allSettled([resets.request({ email: aliceEmail }), resets.request({ email: bobEmail })]);
      assert.equal(outgoing.length, before + 1);
      for (const key of resetUsageKeys.slice(-2)) {
        const usage = await EmailUsage.findById(key).lean();
        assert.equal(usage?.committed, 1);
        assert.equal(usage?.reserved, 0);
      }
    });
  } finally {
    // Clean only this run's fixtures. Never drop databases, collections, or unrelated records.
    const users = await User.find({ emailNormalized: { $in: [aliceEmail, bobEmail] } }).select("_id").lean();
    const ids = users.map((user) => user._id);
    await db.collection("passwordResets").deleteMany({ userId: { $in: ids } });
    await db.collection("emailDeliveries").deleteMany({ scope: "ACCOUNT", recipientUserId: { $in: ids } });
    await db.collection<{ _id: string }>("providerUsage").deleteMany({ _id: { $in: resetUsageKeys } });
    await db.collection("sessions").deleteMany({ userId: { $in: ids } });
    await db.collection("memberships").deleteMany({ userId: { $in: ids } });
    await db.collection("weddings").deleteMany({ _id: { $in: weddingIds } });
    await db.collection("users").deleteMany({ _id: { $in: ids } });
    const digest = createHmac("sha256", process.env.RATE_LIMIT_IP_SECRET!).update("127.0.0.1").digest("hex");
    await db.collection<{ _id: string }>("rateLimits").deleteMany({ _id: { $regex: `^local:${digest}:` } });
    await mongoose.disconnect();
  }
});
