import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import mongoose, { Types, type ClientSession } from "mongoose";
import { getServerConfig } from "../../lib/config/server.ts";
import { accessDatabase, databaseOperation, unavailable } from "../../lib/db/access.ts";
import { requireAccessIndexes } from "../../lib/db/access-indexes.ts";
import { TeamEmail, type TeamEmailRecord } from "../../lib/email/models.ts";
import { reserveEmailCapacity, settleEmail } from "../../lib/email/quota.ts";
import { resendTransport, type EmailPayload, type EmailTransport, type SendOutcome } from "../../lib/email/resend.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { User } from "../auth/models.ts";
import type { UserDTO } from "../auth/schemas.ts";
import { inspectSession, tokenHash } from "../auth/service.ts";
import { Membership, Wedding, type MembershipRecord } from "./models.ts";
import { readWeddingContext } from "./read-service.ts";
import { TeamInvitation, type TeamInvitationRecord } from "./team-model.ts";
import { inviteTeamSchema, type MemberDTO, type TeamDeliveryDTO, type TeamInvitationDTO, type TeamPage } from "./team-schemas.ts";

const openWedding = { $in: ["DRAFT", "ACTIVE"] as const };
const missing = () => new ApiError(404, "RESOURCE_NOT_FOUND", "This wedding or team record is unavailable.");
const invalid = () => new ApiError(400, "INVITATION_INVALID", "This invitation is invalid or has expired. Ask an Admin for a new one.");
const pendingExists = () => new ApiError(409, "INVITATION_PENDING", "An invitation is already pending. Replace it from the invitation list if needed.");
const activeMember = () => new ApiError(409, "MEMBER_ALREADY_ACTIVE", "That person already has access to this wedding.");
const noEmail = () => new ApiError(503, "EMAIL_NOT_CONFIGURED", "Team invitation email is currently unavailable.", true);
const id = (value: string) => {
  if (!/^[a-f0-9]{24}$/i.test(value)) throw missing();
  return new Types.ObjectId(value);
};
type List = { cursor?: string; limit?: number };
type InviteList = List & { status?: TeamInvitationDTO["status"] };

function memberDTO(member: MembershipRecord, user: Pick<UserDTO, "displayName" | "email">): MemberDTO {
  return { id: member._id.toString(), userId: member.userId.toString(), displayName: user.displayName,
    email: user.email, role: member.role, status: member.status, joinedAt: member.joinedAt.toISOString(), version: member.version };
}

function deliveryDTO(delivery: TeamEmailRecord): TeamDeliveryDTO {
  return { id: delivery._id.toString(), status: delivery.status, lastAttemptAt: delivery.lastAttemptAt.toISOString() };
}

function invitationDTO(invite: TeamInvitationRecord, now: Date, delivery: TeamDeliveryDTO | null): TeamInvitationDTO {
  return { id: invite._id.toString(), email: invite.email, role: invite.role, expiresAt: invite.expiresAt.toISOString(),
    status: invite.status === "PENDING" && invite.expiresAt <= now ? "EXPIRED" : invite.status,
    acceptedAt: invite.acceptedAt?.toISOString() ?? null, delivery };
}

function cursorFor(scope: string, lastId: string) {
  const secret = getServerConfig().RATE_LIMIT_IP_SECRET;
  if (!secret) throw unavailable();
  const mac = createHmac("sha256", secret).update(`team-list:v1:${scope}:${lastId}`).digest("base64url");
  return `${lastId}.${mac}`;
}

function cursorFilter(scope: string, value?: string) {
  if (value === undefined) return {};
  const match = /^([a-f0-9]{24})\.[A-Za-z0-9_-]{43}$/.exec(value);
  if (!match || !timingSafeEqual(Buffer.from(value), Buffer.from(cursorFor(scope, match[1])))) {
    throw new ApiError(400, "INVALID_CURSOR", "Reopen this list to continue.");
  }
  return { _id: { $gt: id(match[1]) } };
}

async function requireTeamStorage() {
  const db = await accessDatabase();
  await databaseOperation(() => requireAccessIndexes(db, true));
}

async function teamContext(token: string | undefined, weddingId: string, adminOnly = false) {
  const context = await readWeddingContext(token, weddingId);
  if (adminOnly && context.wedding.myRole !== "ADMIN") {
    throw new ApiError(403, "ADMIN_REQUIRED", "Only an Admin can manage wedding team access.");
  }
  return { ...context, weddingId: id(context.wedding.id), userId: id(context.user.id) };
}

type TeamContext = Awaited<ReturnType<typeof teamContext>>;

async function checkCurrentAdmin(context: TeamContext, session: ClientSession) {
  const wedding = await Wedding.exists({ _id: context.weddingId, status: openWedding }).session(session);
  const admin = wedding && await Membership.exists({
    weddingId: context.weddingId, userId: context.userId, role: "ADMIN", status: "ACTIVE",
  }).session(session);
  if (!admin) throw missing();
}

async function listMembers(context: TeamContext, query: List): Promise<TeamPage<MemberDTO>> {
  const scope = `${context.wedding.id}:${context.user.id}:members`;
  const limit = query.limit ?? 25;
  const cursor = cursorFilter(scope, query.cursor);
  return databaseOperation(async () => {
    const members = await Membership.find({ weddingId: context.weddingId, status: "ACTIVE", ...cursor })
      .sort({ _id: 1 }).limit(limit + 1).lean();
    const page = members.slice(0, limit);
    const accounts = await User.find({ _id: { $in: page.map((member) => member.userId) } })
      .select({ displayName: 1, email: 1 }).lean();
    const byId = new Map(accounts.map((user) => [user._id.toString(), user]));
    const items = page.flatMap((member) => {
      const account = byId.get(member.userId.toString());
      return account ? [memberDTO(member, account)] : [];
    });
    return { items, nextCursor: members.length > limit ? cursorFor(scope, page[limit - 1]._id.toString()) : null };
  });
}

async function listInvitations(context: TeamContext, query: InviteList, now: Date): Promise<TeamPage<TeamInvitationDTO>> {
  const scope = `${context.wedding.id}:${context.user.id}:invites:${query.status ?? "all"}`;
  const limit = query.limit ?? 25;
  const cursor = cursorFilter(scope, query.cursor);
  const filter = query.status === "EXPIRED"
    ? { $or: [{ status: "EXPIRED" as const }, { status: "PENDING" as const, expiresAt: { $lte: now } }] }
    : query.status === "PENDING" ? { status: "PENDING" as const, expiresAt: { $gt: now } }
    : query.status ? { status: query.status } : {};
  await requireTeamStorage();
  return databaseOperation(async () => {
    const records = await TeamInvitation.find({ weddingId: context.weddingId, ...cursor, ...filter }).sort({ _id: 1 }).limit(limit + 1).lean();
    const page = records.slice(0, limit);
    const deliveries = await TeamEmail.find({
      scope: "TEAM", weddingId: context.weddingId, teamInvitationId: { $in: page.map((record) => record._id) },
    }).lean();
    const byInvite = new Map(deliveries.map((delivery) => [delivery.teamInvitationId.toString(), deliveryDTO(delivery)]));
    return { items: page.map((record) => invitationDTO(record, now, byInvite.get(record._id.toString()) ?? null)),
      nextCursor: records.length > limit ? cursorFor(scope, page[limit - 1]._id.toString()) : null };
  });
}

/** Transport injection is for isolated tests. Runtime sends only through the configured provider. */
export function createTeamService(transport: EmailTransport, clock = () => new Date()) {
  async function issue(context: TeamContext, input: { email: string; role: TeamInvitationDTO["role"] }, replacement?: Types.ObjectId) {
    const data = inviteTeamSchema.parse(input);
    let settings;
    try { settings = transport.preflight(); }
    catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_NOT_CONFIGURED") throw noEmail();
      throw error;
    }
    const emailNormalized = data.email.toLowerCase();
    if (settings.testRecipient && emailNormalized !== settings.testRecipient.toLowerCase()) {
      throw new ApiError(422, "EMAIL_TEST_RECIPIENT_ONLY", "Email test mode only allows the configured test recipient.");
    }
    await requireTeamStorage();
    const rawToken = randomBytes(32).toString("base64url");
    const invitationId = new Types.ObjectId(), deliveryId = new Types.ObjectId();
    const link = new URL("/team-invitation", settings.origin);
    link.hash = `token=${rawToken}`;
    const payload: EmailPayload = { from: settings.from, to: [data.email], subject: "Join a wedding team on ShaadiSorted",
      text: `You’ve been invited to join a wedding planning team as ${data.role === "ADMIN" ? "an Admin" : "an Organiser"}.\n\nSign in with this email address to accept within seven days:\n${link.href}\n\nIf you weren’t expecting this invitation, you can ignore it.` };
    const idempotencyKey = `team-invitation/${invitationId}`;
    const digest = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
    const saved = await databaseOperation(async () => {
      try {
        return await mongoose.connection.transaction(async (session) => {
          const now = clock();
          await checkCurrentAdmin(context, session);
          const account = await User.findOne({ emailNormalized }).select({ _id: 1 }).session(session).lean();
          if (account && await Membership.exists({ weddingId: context.weddingId, userId: account._id, status: "ACTIVE" }).session(session)) {
            throw activeMember();
          }
          if (replacement) {
            const old = await TeamInvitation.findOneAndUpdate({
              _id: replacement, weddingId: context.weddingId, emailNormalized, status: { $in: ["PENDING", "EXPIRED"] },
            }, { $set: { status: "REVOKED" } }, { session, returnDocument: "before" }).lean();
            if (!old) throw new ApiError(409, "INVITATION_CHANGED", "This invitation can no longer be replaced.");
            if (old.expiresAt <= now) await TeamInvitation.updateOne({ _id: old._id, weddingId: context.weddingId }, { $set: { status: "EXPIRED" } }, { session });
          }
          await TeamInvitation.updateMany({ weddingId: context.weddingId, emailNormalized, status: "PENDING", expiresAt: { $lte: now } },
            { $set: { status: "EXPIRED" } }, { session });
          if (await TeamInvitation.exists({ weddingId: context.weddingId, emailNormalized, status: "PENDING" }).session(session)) throw pendingExists();
          const [invite] = await TeamInvitation.create([{ _id: invitationId, weddingId: context.weddingId, email: data.email, emailNormalized,
            role: data.role, tokenHash: tokenHash(rawToken), invitedBy: context.userId, status: "PENDING",
            expiresAt: new Date(now.getTime() + 7 * 86400000) }], { session });
          const quotaReservation = await reserveEmailCapacity(settings, now, session);
          await TeamEmail.create([{ _id: deliveryId, scope: "TEAM", kind: "TEAM_INVITATION", weddingId: context.weddingId,
            teamInvitationId: invitationId, recipientEmail: data.email, payloadHash: digest, idempotencyKey, status: "SENDING",
            firstAttemptAt: now, lastAttemptAt: now, attemptCount: 1, providerDedupeUntil: new Date(now.getTime() + 86400000), quotaReservation }], { session });
          return { invite: invite.toObject(), sentAt: now };
        });
      } catch (error) {
        if (error instanceof ApiError && error.code === "EMAIL_QUOTA_EXCEEDED") {
          throw new ApiError(503, error.code, "Team invitation email is temporarily unavailable because its sending allowance was reached.", true);
        }
        if (error && typeof error === "object" && "code" in error && error.code === 11000 &&
            "keyPattern" in error && (error.keyPattern as Record<string, number> | undefined)?.emailNormalized) throw pendingExists();
        throw error;
      }
    });
    let outcome: SendOutcome;
    try { outcome = await transport.send(payload, idempotencyKey); }
    catch { outcome = { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" }; }
    let deliveryStatus: TeamDeliveryDTO["status"] = outcome.status;
    try { await settleEmail(deliveryId, outcome, clock(), { scope: "TEAM", weddingId: context.weddingId }); }
    catch { deliveryStatus = "SENDING"; }
    const delivery: TeamDeliveryDTO = { id: deliveryId.toString(), status: deliveryStatus, lastAttemptAt: saved.sentAt.toISOString() };
    return { invitation: invitationDTO(saved.invite, clock(), delivery), delivery };
  }

  return {
    async readPage(token: string | undefined, weddingId: string, members: List, invitations: InviteList) {
      const context = await teamContext(token, weddingId);
      const memberPage = await listMembers(context, members);
      return { wedding: context.wedding, members: memberPage, invitations: context.wedding.myRole === "ADMIN"
        ? await listInvitations(context, invitations, clock()) : null };
    },
    async members(token: string | undefined, weddingId: string, query: List) {
      return listMembers(await teamContext(token, weddingId), query);
    },
    async invitations(token: string | undefined, weddingId: string, query: InviteList) {
      return listInvitations(await teamContext(token, weddingId, true), query, clock());
    },
    async invite(token: string | undefined, weddingId: string, input: { email: string; role: TeamInvitationDTO["role"] }) {
      return issue(await teamContext(token, weddingId, true), input);
    },
    async replace(token: string | undefined, weddingId: string, invitationId: string) {
      const context = await teamContext(token, weddingId, true);
      await requireTeamStorage();
      const old = await databaseOperation(() => TeamInvitation.findOne({ _id: id(invitationId), weddingId: context.weddingId }).lean().exec());
      if (!old) throw missing();
      return issue(context, { email: old.email, role: old.role }, old._id);
    },
    async revokeInvitation(token: string | undefined, weddingId: string, invitationId: string) {
      const context = await teamContext(token, weddingId, true);
      await requireTeamStorage();
      await databaseOperation(() => mongoose.connection.transaction(async (session) => {
        await checkCurrentAdmin(context, session);
        const invite = await TeamInvitation.findOne({ _id: id(invitationId), weddingId: context.weddingId }).session(session).lean();
        if (!invite) throw missing();
        if (invite.status === "REVOKED") return;
        if (invite.status !== "PENDING") throw new ApiError(409, "INVITATION_CHANGED", "This invitation is no longer pending.");
        await TeamInvitation.updateOne({ _id: invite._id, weddingId: context.weddingId, status: "PENDING" },
          { $set: { status: "REVOKED" } }, { session });
      }));
    },
    async removeOrganiser(token: string | undefined, weddingId: string, userId: string, expectedVersion: number) {
      const context = await teamContext(token, weddingId, true);
      await databaseOperation(() => mongoose.connection.transaction(async (session) => {
        await checkCurrentAdmin(context, session);
        const filter = { weddingId: context.weddingId, userId: id(userId) };
        const member = await Membership.findOne(filter).session(session).lean();
        if (!member || member.status !== "ACTIVE") throw missing();
        if (member.role === "ADMIN") throw new ApiError(409, "ADMIN_REMOVAL_NOT_SUPPORTED", "Admins cannot be removed here.");
        if (member.version !== expectedVersion) throw new ApiError(409, "VERSION_CONFLICT", "This membership changed. Refresh the team list.");
        await Membership.updateOne({ ...filter, status: "ACTIVE", role: "ORGANISER", version: expectedVersion },
          { $set: { status: "REVOKED", revokedAt: clock() }, $inc: { version: 1 } }, { session });
      }));
    },
    async accept(token: string | undefined, rawToken: string) {
      const account = await inspectSession(token);
      if (!account) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Sign in with the email address that received this invitation.");
      if (!/^[A-Za-z0-9_-]{43}$/.test(rawToken)) throw invalid();
      await requireTeamStorage();
      const userId = id(account.user.id);
      return databaseOperation(() => mongoose.connection.transaction(async (session) => {
        const now = clock();
        const invite = await TeamInvitation.findOne({ tokenHash: tokenHash(rawToken) }).session(session).lean();
        if (!invite || !["PENDING", "ACCEPTED"].includes(invite.status) || invite.expiresAt <= now) throw invalid();
        const wedding = await Wedding.exists({ _id: invite.weddingId, status: openWedding }).session(session);
        if (!wedding) throw invalid();
        if (invite.emailNormalized !== account.user.email.toLowerCase()) {
          throw new ApiError(403, "INVITATION_ACCOUNT_MISMATCH", "Sign in with the email address that received this invitation.");
        }
        const filter = { weddingId: invite.weddingId, userId };
        const existing = await Membership.findOne(filter).session(session).lean();
        if (invite.status === "ACCEPTED") {
          if (!invite.acceptedBy?.equals(userId) || existing?.status !== "ACTIVE" || existing.version !== invite.acceptedMembershipVersion) throw invalid();
          return { weddingId: invite.weddingId.toString(), membership: memberDTO(existing, account.user) };
        }
        if (existing?.status === "ACTIVE") throw activeMember();
        const version = existing ? existing.version + 1 : 0;
        await TeamInvitation.updateOne({ _id: invite._id, weddingId: invite.weddingId, status: "PENDING" },
          { $set: { status: "ACCEPTED", acceptedAt: now, acceptedBy: userId, acceptedMembershipVersion: version } }, { session });
        const fields = { role: invite.role, status: "ACTIVE" as const, joinedAt: now, revokedAt: null, invitedBy: invite.invitedBy, version };
        const member = existing
          ? await Membership.findOneAndUpdate({ ...filter, status: "REVOKED" }, { $set: fields }, { session, returnDocument: "after" }).lean()
          : (await Membership.create([{ ...filter, ...fields }], { session }))[0].toObject();
        if (!member) throw invalid();
        if (invite.role === "ADMIN") {
          await Wedding.updateOne({ _id: invite.weddingId, status: openWedding }, { $inc: { adminCount: 1 } }, { session, timestamps: false });
        }
        return { weddingId: invite.weddingId.toString(), membership: memberDTO(member, account.user) };
      }));
    },
  };
}

export const teamService = createTeamService(resendTransport);
