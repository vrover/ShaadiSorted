import assert from "node:assert/strict";
import { test } from "node:test";

import { hashPassword, verifyPassword } from "../src/modules/auth/password.ts";

test("Argon2id hashes use independent salts and preserve password whitespace", async () => {
  const password = "  correct horse battery  ";
  const [first, second] = await Promise.all([hashPassword(password), hashPassword(password)]);
  assert.ok(first.startsWith("$argon2id$v=19$m=19456,t=2,p=1$"));
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(first, password), true);
  assert.equal(await verifyPassword(first, password.trim()), false);
  assert.equal(await verifyPassword(first, "wrong password"), false);
});
