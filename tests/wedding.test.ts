import assert from "node:assert/strict";
import { createDecipheriv, createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import { canonicalWeddingInput, createWeddingSchema, creationKeySchema } from "../src/modules/weddings/schemas.ts";
import { galleryTokenAad, newGalleryToken } from "../src/lib/security/guest-token.ts";
import { createApiHandler } from "../src/lib/http/api-handler.ts";

test("blank drafts canonicalise consistently; dates, region time zones and unknown fields are bounded", () => {
  const blank = canonicalWeddingInput(createWeddingSchema.parse({}));
  assert.deepEqual(blank, canonicalWeddingInput(createWeddingSchema.parse({ couple: { partnerOneName: "  ", partnerTwoName: "" }, city: " ", weddingDate: null, timezone: "Asia/Kolkata" })));
  assert.equal(blank.timezone, "Asia/Kolkata");
  assert.equal(blank.couple.partnerOneName, null);
  for (const weddingDate of ["2024-02-29", "2000-01-01"]) assert.ok(createWeddingSchema.safeParse({ weddingDate }).success);
  for (const weddingDate of ["2025-02-29", "2027-04-31", "2027-13-01", "", "0000-01-01"]) assert.ok(!createWeddingSchema.safeParse({ weddingDate }).success);
  for (const timezone of ["Asia/Dubai", "Europe/London", "America/New_York", "UTC"]) assert.ok(createWeddingSchema.safeParse({ timezone }).success);
  for (const timezone of ["EST", "+05:30", "Fake/Zone"]) assert.ok(!createWeddingSchema.safeParse({ timezone }).success);
  for (const input of [{ role: "ADMIN" }, { guestAccessEnabled: true }, { createdBy: "forged" }, { couple: { side: "BRIDE" } }, { overallBudgetPaise: 1.5 }]) assert.ok(!createWeddingSchema.safeParse(input).success);
  assert.ok(!createWeddingSchema.safeParse({ city: "x".repeat(121) }).success);
  assert.equal(creationKeySchema.parse("A32F053A-78DF-4C74-8626-58965AF113ED"), "a32f053a-78df-4c74-8626-58965af113ed");
});

test("gallery bootstrap secrets use authenticated encryption bound to the wedding, link and generation", () => {
  const saved = process.env.TOKEN_ENCRYPTION_KEY;
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("hex");
  try {
    const weddingId = "700000000000000000000001", linkId = "700000000000000000000002";
    const first = newGalleryToken(weddingId, linkId), second = newGalleryToken(weddingId, linkId);
    assert.ok(first.tokenEncrypted.iv !== second.tokenEncrypted.iv);
    const box = first.tokenEncrypted;
    const decrypt = (aad: string) => {
      const decipher = createDecipheriv("aes-256-gcm", Buffer.from(process.env.TOKEN_ENCRYPTION_KEY!, "hex"), Buffer.from(box.iv, "base64url"));
      decipher.setAAD(Buffer.from(aad)); decipher.setAuthTag(Buffer.from(box.authTag, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(box.ciphertext, "base64url")), decipher.final()]).toString("utf8");
    };
    const token = decrypt(galleryTokenAad(weddingId, linkId, 1));
    assert.ok(/^[A-Za-z0-9_-]{43}$/.test(token));
    assert.ok(createHash("sha256").update(token).digest("hex") === first.tokenHash);
    assert.ok(!JSON.stringify(first).includes(token));
    assert.throws(() => decrypt(galleryTokenAad("700000000000000000000003", linkId, 1)));
    assert.throws(() => decrypt(galleryTokenAad(weddingId, linkId, 2)));
    delete process.env.TOKEN_ENCRYPTION_KEY;
    assert.throws(() => newGalleryToken(weddingId, linkId), { status: 503 });
  } finally { if (saved === undefined) delete process.env.TOKEN_ENCRYPTION_KEY; else process.env.TOKEN_ENCRYPTION_KEY = saved; }
});

test("creation retains shared method, Origin, key and strict schema checks", async () => {
  process.env.APP_ORIGIN = "http://localhost:3000";
  let calls = 0;
  const handler = createApiHandler(async () => { calls++; return { allowed: true, retryAfter: 1, headers: { "X-RateLimit-Limit": "300", "X-RateLimit-Remaining": "299", "X-RateLimit-Reset": "2000000000" } }; });
  const headers = { Origin: "http://localhost:3000", "Content-Type": "application/json", "Idempotency-Key": "a32f053a-78df-4c74-8626-58965af113ed" };
  assert.equal((await handler(new Request("http://localhost:3000/api/weddings"))).status, 405);
  assert.equal((await handler(new Request("http://localhost:3000/api/weddings", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }))).status, 403);
  assert.equal((await handler(new Request("http://localhost:3000/api/weddings", { method: "POST", headers: { ...headers, "Idempotency-Key": "invalid" }, body: "{}" }))).status, 422);
  assert.equal((await handler(new Request("http://localhost:3000/api/weddings", { method: "POST", headers, body: '{"role":"ADMIN"}' }))).status, 422);
  const anonymous = await handler(new Request("http://localhost:3000/api/weddings", { method: "POST", headers, body: "{}" }));
  assert.equal(anonymous.status, 401);
  assert.equal(anonymous.headers.get("cache-control"), "private, no-store");
  assert.equal(calls, 5);
});
