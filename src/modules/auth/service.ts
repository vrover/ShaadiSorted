import "server-only";
import { cache } from "react";

import { createHash, randomBytes } from "node:crypto";

import { getServerConfig } from "../../lib/config/server.ts";
import { accessDatabase, databaseOperation } from "../../lib/db/access.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { Session, User, type UserRecord } from "./models.ts";
import { dummyPasswordHash, hashPassword, verifyPassword } from "./password.ts";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput, type UserDTO } from "./schemas.ts";

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const validToken = (token: string | undefined): token is string => Boolean(token && /^[A-Za-z0-9_-]{43}$/.test(token));
const projectUser = (user: Pick<UserRecord, "_id" | "displayName" | "email">): UserDTO => ({ id: user._id.toString(), displayName: user.displayName, email: user.email });
export const registrationAcknowledgement = { message: "Continue by signing in. If needed, use password reset." };

export async function register(input: RegisterInput) {
  const data = registerSchema.parse(input);
  await accessDatabase();
  return databaseOperation(async () => {
    // Hash for every valid registration, including duplicate addresses. Never update an existing account.
    const passwordHash = await hashPassword(data.password);
    try {
      await User.create({ displayName: data.displayName, email: data.email, emailNormalized: data.email.toLowerCase(), passwordHash, passwordChangedAt: new Date() });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    }
    return registrationAcknowledgement;
  });
}

export async function login(input: LoginInput, previousToken?: string) {
  const data = loginSchema.parse(input);
  await accessDatabase();
  return databaseOperation(async () => {
    const fallbackHash = await dummyPasswordHash();
    const user = await User.findOne({ emailNormalized: data.email.toLowerCase() }).select("+passwordHash").lean();
    const matched = await verifyPassword(user?.passwordHash || fallbackHash, data.password);
    if (!user || !matched || user.status !== "ACTIVE") throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + getServerConfig().SESSION_TTL_SECONDS * 1000);
    if (validToken(previousToken)) await Session.updateOne({ tokenHash: tokenHash(previousToken), revokedAt: null }, { $set: { revokedAt: new Date() } });
    await Session.create({ userId: user._id, tokenHash: tokenHash(token), userAuthVersion: user.authVersion, expiresAt });
    return { token, user: projectUser(user), expiresAt };
  });
}

// React deduplicates only within one server render; API calls always recheck.
export const inspectSession = cache(async function inspectSession(token?: string, now = new Date()) {
  if (!validToken(token)) return null;
  await accessDatabase();
  return databaseOperation(async () => {
    const session = await Session.findOne({ tokenHash: tokenHash(token), revokedAt: null, expiresAt: { $gt: now } }).lean();
    if (!session) return null;
    const user = await User.findOne({ _id: session.userId, status: "ACTIVE", authVersion: session.userAuthVersion }).lean();
    if (!user) return null;
    return { user: projectUser(user), expiresAt: session.expiresAt.toISOString() };
  });
});

export async function logout(token?: string) {
  if (!validToken(token)) return;
  await accessDatabase();
  await databaseOperation(async () => {
    await Session.updateOne({ tokenHash: tokenHash(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
  });
}
