"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { forgotPasswordSchema, resetPasswordFormSchema } from "../schemas";
import styles from "./auth.module.css";

type Reply = { data?: { message?: string }; error?: { code?: string; message?: string; fieldErrors?: Record<string, string[]> } };

export function PasswordResetForm({ mode, testRecipientOnly = false }: { mode: "request" | "reset"; testRecipientOnly?: boolean }) {
  const resetting = mode === "reset";
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [token, setToken] = useState("");
  const [linkReady, setLinkReady] = useState(!resetting);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const initialFragment = useRef<string | null>(null);

  useEffect(() => {
    if (!resetting) return;
    // The fragment never reaches the server. Remove it from the visible URL/history immediately.
    if (initialFragment.current === null) {
      initialFragment.current = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    }
    const value = initialFragment.current;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    // Async initialization avoids displaying the missing-link state before hydration finishes.
    const timer = window.setTimeout(() => {
      setToken(/^[A-Za-z0-9_-]{43}$/.test(value) ? value : "");
      setLinkReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [resetting]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(""); setFieldErrors({});
    const parsed = resetting ? resetPasswordFormSchema.safeParse({ token, newPassword, confirmPassword }) : forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      const fields: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) (fields[issue.path.join(".") || "_form"] ??= []).push(issue.message);
      setFieldErrors(fields); return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/auth/${resetting ? "reset-password" : "forgot-password"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        signal: AbortSignal.timeout(15000), body: JSON.stringify(resetting ? { token, newPassword } : { email: email.trim() }),
      });
      const reply: Reply = await response.json();
      if (!response.ok) {
        setFieldErrors(reply.error?.fieldErrors || {});
        setError(reply.error?.message || "We couldn’t complete this request. Please try again.");
        if (reply.error?.code === "RESET_LINK_INVALID") setToken("");
        return;
      }
      setNewPassword(""); setConfirmPassword(""); setToken(""); setDone(true);
    } catch { setError("We couldn’t reach account access. Please try again. If your reset was submitted, try signing in before requesting another link."); }
    finally { setPending(false); }
  }

  if (done) return (
    <section className={styles.formContent} aria-labelledby="auth-title">
      <p className={styles.eyebrow}>{resetting ? "A fresh start" : "Your next step"}</p>
      <h1 id="auth-title">{resetting ? <>Your password<br /><em>is reset.</em></> : <>Check your<br /><em>inbox.</em></>}</h1>
      <p className={styles.description} role="status">{resetting ? "Sign in with your new password. Your previous sessions have been signed out." : "If an eligible account matches that address, you’ll receive a password reset link. Check your inbox and spam folder."}</p>
      {!resetting && <p className={styles.helper}>Links expire after 30 minutes. Only the newest link works.</p>}
      <Link href="/login" className={`button ${styles.submit}`}>Back to sign in <span aria-hidden="true">→</span></Link>
      {!resetting && <p className={styles.switch}><Link href="/forgot-password" onClick={() => setDone(false)}>Request another link</Link></p>}
    </section>
  );

  const missingLink = resetting && linkReady && !token;
  return (
    <section className={styles.formContent} aria-labelledby="auth-title">
      <p className={styles.eyebrow}>Account recovery</p>
      <h1 id="auth-title">{resetting ? <>A new password.<br /><em>A fresh start.</em></> : <>Let’s get you<br /><em>back in.</em></>}</h1>
      <p className={styles.description}>{resetting ? "Choose a password for your account. You’ll sign in separately once it’s reset." : "Enter your account email and we’ll send you a link to reset your password."}</p>
      {!resetting && testRecipientOnly && <p className={styles.helper}>Email is in test mode. Reset links can only be sent to the configured test recipient.</p>}
      {error && <p className={styles.errorBanner} role="alert">{error}</p>}
      {missingLink ? <>
        {!error && <p className={styles.errorBanner} role="alert">This reset link is missing or invalid. Please request a new one.</p>}
        <Link href="/forgot-password" className={`button ${styles.submit}`}>Request a new link <span aria-hidden="true">→</span></Link>
      </> : !linkReady ? <p role="status">Opening your reset form…</p> : (
        <form noValidate onSubmit={submit} aria-busy={pending}>
          {!resetting ? <div className={styles.field}>
            <label htmlFor="recovery-email">Email address</label>
            <input id="recovery-email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "recovery-email-error" : undefined} />
            {fieldErrors.email && <p className={styles.fieldError} id="recovery-email-error" role="alert">{fieldErrors.email.join(" ")}</p>}
          </div> : <>
            <div className={styles.field}>
              <label htmlFor="new-password">New password</label>
              <div className={styles.passwordField}>
                <input id="new-password" name="newPassword" type={visible ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} aria-invalid={Boolean(fieldErrors.newPassword)} aria-describedby={`new-password-hint${fieldErrors.newPassword ? " new-password-error" : ""}`} />
                <button type="button" className={styles.visibility} onClick={() => setVisible(!visible)} aria-label={visible ? "Hide passwords" : "Show passwords"} aria-pressed={visible}>{visible ? "Hide" : "Show"}</button>
              </div>
              <p id="new-password-hint" className={styles.helper}>12–128 characters. Spaces count.</p>
              {fieldErrors.newPassword && <p id="new-password-error" className={styles.fieldError} role="alert">{fieldErrors.newPassword.join(" ")}</p>}
            </div>
            <div className={styles.field}>
              <label htmlFor="confirm-password">Confirm new password</label>
              <input id="confirm-password" name="confirmPassword" type={visible ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} aria-invalid={Boolean(fieldErrors.confirmPassword)} aria-describedby={fieldErrors.confirmPassword ? "confirm-password-error" : undefined} />
              {fieldErrors.confirmPassword && <p id="confirm-password-error" className={styles.fieldError} role="alert">{fieldErrors.confirmPassword.join(" ")}</p>}
            </div>
          </>}
          {fieldErrors._form && <p className={styles.errorBanner} role="alert">{fieldErrors._form.join(" ")}</p>}
          <button type="submit" className={`button ${styles.submit}`} disabled={pending}>{pending ? "Please wait…" : resetting ? "Reset password" : "Send reset link"}<span aria-hidden="true">→</span></button>
        </form>
      )}
      <p className={styles.switch}><Link href="/login">Back to sign in</Link></p>
    </section>
  );
}
