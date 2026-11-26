"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { WeddingDTO } from "../schemas";
import { weddingTitle } from "../schemas";
import { inviteTeamSchema, type MemberDTO, type TeamDeliveryDTO, type TeamInvitationDTO, type TeamPage } from "../team-schemas";
import common from "./onboarding.module.css";
import styles from "./team.module.css";

const roleName = (role: MemberDTO["role"]) => role === "ADMIN" ? "Admin" : "Organiser";
const deliveryMessage: Record<TeamDeliveryDTO["status"], string> = {
  SENT: "Accepted by email provider",
  FAILED: "Email rejected",
  UNKNOWN: "Delivery outcome unknown",
  SENDING: "Email result pending",
};

type Confirmation = { name: string; action: "replace" | "revoke" | "remove"; id: string; version?: number };
type Reply = { data?: { delivery?: TeamDeliveryDTO }; error?: { message?: string; fieldErrors?: Record<string, string[]> } };

export function TeamPanel({ wedding, members, invitations, emailAvailable, memberCursor, inviteCursor }: {
  wedding: WeddingDTO; members: TeamPage<MemberDTO>; invitations: TeamPage<TeamInvitationDTO> | null;
  emailAvailable: boolean; memberCursor?: string; inviteCursor?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberDTO["role"]>("ORGANISER");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const busy = useRef(false);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const inviteTrigger = useRef<HTMLButtonElement>(null);
  const inviteDialog = useRef<HTMLDialogElement>(null);
  const inviteEmail = useRef<HTMLInputElement>(null);
  useEffect(() => { if (confirmation) confirmationHeading.current?.focus(); }, [confirmation]);
  const base = `/weddings/${wedding.id}`;
  const isAdmin = wedding.myRole === "ADMIN";

  function pageLink(nextMembers?: string, nextInvites?: string) {
    const params = new URLSearchParams();
    if (nextMembers) params.set("members", nextMembers);
    if (nextInvites) params.set("invitations", nextInvites);
    return `${base}/team${params.size ? `?${params}` : ""}`;
  }

  async function mutate(path: string, method: "POST" | "DELETE", body?: object) {
    if (busy.current) return;
    const creatingInvite = path === "team-invitations";
    const reportError = creatingInvite ? setInviteError : setError;
    busy.current = true;
    setPending(true); setMessage(""); setError(""); setInviteError("");
    try {
      const response = await fetch(`/api${base}/${path}`, {
        method, credentials: "same-origin", cache: "no-store",
        ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(20000),
      });
      const reply: Reply = response.status === 204 ? {} : await response.json();
      if (!response.ok) {
        reportError(reply.error?.fieldErrors?.email?.[0] || reply.error?.message || "The team change could not be completed.");
      } else if (reply.data?.delivery) {
        if (creatingInvite) {
          setEmail("");
          setRole("ORGANISER");
          inviteDialog.current?.close();
        }
        setMessage(`Invitation saved. ${deliveryMessage[reply.data.delivery.status]}.`);
      } else {
        setMessage(path.startsWith("members/") ? "Organiser access removed." : "Invitation revoked.");
      }
    } catch {
      reportError("We couldn’t confirm the result. Check the team list before trying again.");
    } finally {
      setConfirmation(null);
      busy.current = false;
      setPending(false);
      router.refresh();
    }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = inviteTeamSchema.safeParse({ email, role });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0].message);
      inviteEmail.current?.focus();
      return;
    }
    void mutate("team-invitations", "POST", parsed.data);
  }

  function openInvite() {
    setInviteError("");
    inviteDialog.current?.showModal();
    inviteEmail.current?.focus();
  }

  function confirmChange() {
    if (!confirmation) return;
    const { id, action, version } = confirmation;
    if (action === "remove") void mutate(`members/${id}?expectedVersion=${version}`, "DELETE");
    else if (action === "replace") void mutate(`team-invitations/${id}/replace`, "POST", { confirm: true });
    else void mutate(`team-invitations/${id}`, "DELETE");
  }

  return <section className={common.formPage}>
    <Link className="text-link" href={`${base}/dashboard`}>← Back to dashboard</Link>
    <div className={common.pageHeading}>
      <div><p className={styles.wedding}>{weddingTitle(wedding.couple)}</p><h1>Wedding team</h1></div>
      {isAdmin && emailAvailable && <button className={`button ${styles.inviteTrigger}`} type="button"
        ref={inviteTrigger} aria-haspopup="dialog" disabled={pending || Boolean(confirmation)} onClick={openInvite}>Invite teammate</button>}
    </div>
    {error && <p className={common.errorBanner} role="alert">{error}</p>}
    {message && <p className={styles.notice} role="status">{message}</p>}
    {confirmation && <section className={styles.notice} aria-labelledby="team-confirm">
      <h2 id="team-confirm" ref={confirmationHeading} tabIndex={-1}>{confirmation.action === "remove" ? "Remove access?" : confirmation.action === "revoke" ? "Revoke invitation?" : "Replace invitation?"}</h2>
      <p>{confirmation.action === "remove"
        ? `${confirmation.name} will lose access to this wedding.`
        : confirmation.action === "revoke" ? `The link for ${confirmation.name} will stop working.`
          : `A new link will be issued to ${confirmation.name}. Their previous link will stop working.`}</p>
      <button className="button" type="button" disabled={pending} onClick={confirmChange}>{pending ? "Please wait…" : "Confirm"}</button>
      <button className="text-link" type="button" disabled={pending} onClick={() => setConfirmation(null)}>Cancel</button>
    </section>}
    {isAdmin && !emailAvailable && <p className={styles.notice}>Team invitation email is currently unavailable.</p>}
    {isAdmin && emailAvailable && <dialog className={styles.inviteDialog} ref={inviteDialog}
      aria-labelledby="team-invite-heading"
      onCancel={(event) => { if (busy.current) event.preventDefault(); }}
      onClose={() => requestAnimationFrame(() => inviteTrigger.current?.focus())}>
      <h2 id="team-invite-heading">Invite a teammate</h2>
      <p className={common.lead}>Invite someone by email. They’ll need to sign in with that address to accept.</p>
      {inviteError && <p className={common.errorBanner} role="alert">{inviteError}</p>}
      <form onSubmit={invite} noValidate aria-busy={pending}>
        <fieldset className={styles.inviteFields} disabled={pending}>
          <div className={common.field}>
            <label htmlFor="team-email">Email address</label>
            <input id="team-email" ref={inviteEmail} type="email" autoComplete="email"
              maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className={common.field}>
            <label htmlFor="team-role">Wedding role</label>
            <select id="team-role" value={role} onChange={(event) => setRole(event.target.value === "ADMIN" ? "ADMIN" : "ORGANISER")}>
              <option value="ORGANISER">Organiser</option><option value="ADMIN">Admin</option>
            </select>
            <p className={common.helper}>Both roles can plan. Admins can also manage team access.</p>
          </div>
          <div className={styles.inviteActions}>
            <button type="button" className="text-link" onClick={() => inviteDialog.current?.close()}>Cancel</button>
            <button type="submit" className="button">{pending ? "Sending…" : "Send invitation"}</button>
          </div>
        </fieldset>
      </form>
    </dialog>}
    <section className={`${common.formCard} ${styles.section}`} aria-labelledby="wedding-members">
      <h2 id="wedding-members">Members</h2>
      <ul className={styles.list}>{members.items.map((member) => <li key={member.id}>
        <div><strong>{member.displayName}</strong><p>{member.email}</p></div>
        <span className={common.badge}>{roleName(member.role)}</span>
        {isAdmin && member.role === "ORGANISER" && <button type="button" className="text-link" disabled={pending || Boolean(confirmation)}
          onClick={() => setConfirmation({ name: member.displayName, action: "remove", id: member.userId, version: member.version })}>Remove</button>}
      </li>)}</ul>
      <nav className={styles.actions} aria-label="Member pages">
        {memberCursor && <Link className="text-link" href={pageLink(undefined, inviteCursor)}>First members</Link>}
        {members.nextCursor && <Link className="text-link" href={pageLink(members.nextCursor, inviteCursor)}>More members</Link>}
      </nav>
    </section>
    {invitations && <section className={`${common.formCard} ${styles.section}`} aria-labelledby="team-invitations">
      <h2 id="team-invitations">Invitations</h2>
      {invitations.items.length === 0 && <p className={common.lead}>No invitations on this page.</p>}
      <ul className={styles.list}>{invitations.items.map((entry) => <li key={entry.id}>
        <div><strong>{entry.email}</strong><p>{roleName(entry.role)} · {entry.status.toLowerCase()}</p>
          {entry.delivery && <p>{deliveryMessage[entry.delivery.status]}</p>}</div>
        <div className={styles.actions}>
          {emailAvailable && (entry.status === "PENDING" || entry.status === "EXPIRED") && <button className="text-link" type="button"
            disabled={pending || Boolean(confirmation)} onClick={() => setConfirmation({ name: entry.email, action: "replace", id: entry.id })}>Replace</button>}
          {entry.status === "PENDING" && <button className="text-link" type="button" disabled={pending || Boolean(confirmation)}
            onClick={() => setConfirmation({ name: entry.email, action: "revoke", id: entry.id })}>Revoke</button>}
        </div>
      </li>)}</ul>
      <nav className={styles.actions} aria-label="Invitation pages">
        {inviteCursor && <Link className="text-link" href={pageLink(memberCursor)}>First invitations</Link>}
        {invitations.nextCursor && <Link className="text-link" href={pageLink(memberCursor, invitations.nextCursor)}>More invitations</Link>}
      </nav>
    </section>}
  </section>;
}
