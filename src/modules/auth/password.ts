import "server-only";

import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

// The pinned library defaults to Argon2id. Tests assert the PHC algorithm marker.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 };
export const hashPassword = (password: string) => hash(password, options);
export const verifyPassword = (encoded: string, password: string) => verify(encoded, password);
let dummy: Promise<string> | undefined;
export function dummyPasswordHash() {
  return dummy ??= hashPassword(randomBytes(32).toString("base64url"));
}
