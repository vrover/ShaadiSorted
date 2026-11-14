import assert from "node:assert/strict";
import { test } from "node:test";

import { createApiHandler } from "../src/lib/http/api-handler.ts";
import { clientIp, normalizeIp } from "../src/lib/security/client-ip.ts";
import { readJson } from "../src/lib/http/request-validation.ts";
import { forgotPasswordSchema, registerSchema, resetPasswordFormSchema } from "../src/modules/auth/schemas.ts";
import { resendTransport } from "../src/lib/email/resend.ts";
import { sessionCookie, sessionCookieName } from "../src/modules/auth/session-cookie.ts";

process.env.APP_ORIGIN = "http://localhost:3000";
const headers = { "content-type": "application/json", origin: "http://localhost:3000" };
const allowance = () => Promise.resolve({ allowed: true, retryAfter: 17, headers: { "X-RateLimit-Limit": "300", "X-RateLimit-Remaining": "299", "X-RateLimit-Reset": "2000000000" } });

test("every path and method enters the limiter, including unknown paths and OPTIONS", async () => {
  let count = 0;
  const handler = createApiHandler(async () => { count++; return allowance(); });
  for (const method of ["GET", "POST", "OPTIONS", "DELETE", "PUT", "HEAD", "PATCH"]) {
    const response = await handler(new Request("http://localhost:3000/api/not-implemented", { method }));
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.ok(response.headers.get("x-request-id"));
    assert.equal(response.headers.get("x-ratelimit-limit"), "300");
  }
  assert.equal(count, 7);
  const wrongMethod = await handler(new Request("http://localhost:3000/api/auth/login", { method: "OPTIONS" }));
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get("allow"), "POST");
});

test("limiter failure fails closed and exceeded allowance returns retry timing", async () => {
  const unavailable = await createApiHandler(async () => { throw new Error("private driver details"); })(new Request("http://localhost:3000/api/auth/register", { method: "POST", headers, body: "{}" }));
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.text()).includes("private driver"));
  const exceeded = await createApiHandler(async () => ({ ...await allowance(), allowed: false }))(new Request("http://localhost:3000/api/auth/session"));
  assert.equal(exceeded.status, 429);
  assert.equal(exceeded.headers.get("retry-after"), "17");
});

test("origin, media type, JSON, and body bounds reject before business logic", async () => {
  const handler = createApiHandler(allowance);
  const cases: [Record<string, string>, string, number][] = [
    [{ "content-type": "application/json" }, "{}", 403],
    [{ ...headers, origin: "https://evil.example" }, "{}", 403],
    [{ ...headers, "sec-fetch-site": "cross-site" }, "{}", 403],
    [{ ...headers, "content-type": "text/plain" }, "{}", 415],
    [headers, "not json", 400],
    [headers, JSON.stringify({ padding: "x".repeat(65536) }), 413],
    [headers, JSON.stringify({ displayName: "Person", email: "person@example.test", password: "a long password", role: "ADMIN" }), 422],
  ];
  for (const [requestHeaders, body, status] of cases) {
    const response = await handler(new Request("http://localhost:3000/api/auth/register", { method: "POST", headers: requestHeaders, body }));
    assert.equal(response.status, status);
  }
  const oversized = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(65537)); controller.close(); } });
  const streamed = new Request("http://localhost:3000/api/auth/register", { method: "POST", headers, body: oversized, duplex: "half" } as RequestInit);
  await assert.rejects(() => readJson(streamed), { status: 413 });
});

test("session probe is non-disclosing; unknown queries are rejected", async () => {
  const handler = createApiHandler(allowance);
  const response = await handler(new Request("http://localhost:3000/api/auth/session"));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { authenticated: false, user: null, expiresAt: null });
  assert.equal((await handler(new Request("http://localhost:3000/api/auth/session?userId=other"))).status, 422);
});

test("trusted IP selection ignores spoofed headers locally and rejects missing Vercel identity", () => {
  assert.equal(clientIp(new Request("http://localhost:3000/api/auth/session", { headers: { "x-forwarded-for": "203.0.113.5" } }), false), "127.0.0.1");
  assert.throws(() => clientIp(new Request("https://app.example/api/auth/session", { headers: { "x-forwarded-for": "203.0.113.5" } }), true), { status: 503 });
  assert.equal(clientIp(new Request("https://app.example/api/auth/session", { headers: { "x-vercel-forwarded-for": "203.0.113.8", "x-forwarded-for": "203.0.113.5" } }), true), "203.0.113.8");
  assert.equal(normalizeIp("2001:0DB8:0000::1"), "2001:db8::1");
  assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
  assert.throws(() => normalizeIp("203.0.113.5, 203.0.113.6"));
});

test("password input stays exact and production cookie is host-only and secure", () => {
  const parsed = registerSchema.parse({ displayName: " Person ", email: " Person@example.test ", password: "  long password  " });
  assert.equal(parsed.password, "  long password  ");
  assert.equal(parsed.email, "Person@example.test");
  assert.equal(parsed.displayName, "Person");
  process.env.APP_ORIGIN = "https://app.example.test";
  try {
    assert.equal(sessionCookieName(), "__Host-ss_session");
    const value = sessionCookie("x".repeat(43), new Date(Date.now() + 100000));
    for (const flag of ["Path=/", "HttpOnly", "SameSite=Lax", "; Secure"]) assert.ok(value.includes(flag));
    assert.ok(!value.includes("Domain="));
    assert.ok(sessionCookie("").includes("Max-Age=0"));
  } finally { process.env.APP_ORIGIN = "http://localhost:3000"; }
});

test("blank emails show only the required error in every auth form", () => {
  for (const email of ["", "   "]) {
    const parsed = forgotPasswordSchema.safeParse({ email });
    assert.equal(parsed.success, false);
    if (!parsed.success) assert.deepEqual(parsed.error.issues.map((issue) => issue.message), ["Enter your email address."]);
  }
  const malformed = forgotPasswordSchema.safeParse({ email: "not-an-email" });
  assert.equal(malformed.success, false);
  if (!malformed.success) assert.deepEqual(malformed.error.issues.map((issue) => issue.message), ["Enter a valid email address."]);
  assert.equal(resetPasswordFormSchema.safeParse({ token: "x".repeat(43), newPassword: "exact password  ", confirmPassword: "exact password" }).success, false);
});

test("reset endpoints retain common limits, method/origin checks, strict bodies, and safe unavailable output", async () => {
  let calls = 0;
  const handler = createApiHandler(async () => { calls++; return allowance(); });
  const saved = process.env.EMAIL_ENABLED;
  process.env.EMAIL_ENABLED = "false";
  try {
    for (const path of ["forgot-password", "reset-password"]) {
      const method = await handler(new Request(`http://localhost:3000/api/auth/${path}`));
      assert.equal(method.status, 405);
      assert.equal(method.headers.get("allow"), "POST");
      assert.equal((await handler(new Request(`http://localhost:3000/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }))).status, 403);
    }
    const invalid = await handler(new Request("http://localhost:3000/api/auth/forgot-password", { method: "POST", headers, body: JSON.stringify({ email: "", userId: "forged" }) }));
    assert.equal(invalid.status, 422);
    const unavailable = await handler(new Request("http://localhost:3000/api/auth/forgot-password", { method: "POST", headers, body: JSON.stringify({ email: "unknown@example.test" }) }));
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).error.code, "EMAIL_NOT_CONFIGURED");
    assert.equal(unavailable.headers.get("cache-control"), "private, no-store");
    assert.equal(calls, 6);
  } finally {
    if (saved === undefined) delete process.env.EMAIL_ENABLED; else process.env.EMAIL_ENABLED = saved;
  }
});

test("Resend adapter classifies acceptance, rejection and uncertain outcomes without retrying", async (context) => {
  let calls = 0;
  const statuses = [200, 429, 500, 409];
  context.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.redirect, "error");
    assert.equal((options.headers as Record<string, string>)["Idempotency-Key"], "test-key");
    const status = statuses[calls++];
    return Response.json(status === 200 ? { id: "test-provider-id" } : { message: "private provider data" }, { status });
  });
  const payload = { from: "from@example.test", to: ["test@example.test"], subject: "Test", text: "Synthetic test content" };
  assert.equal((await resendTransport.send(payload, "test-key")).status, "SENT");
  assert.deepEqual(await resendTransport.send(payload, "test-key"), { status: "FAILED", code: "EMAIL_REJECTED" });
  assert.deepEqual(await resendTransport.send(payload, "test-key"), { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" });
  assert.deepEqual(await resendTransport.send(payload, "test-key"), { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" });
  assert.equal(calls, 4);
});
