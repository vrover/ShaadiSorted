"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { loginSchema, registerSchema } from "../schemas";
import styles from "./auth.module.css";

type Reply = { data?: { message?: string }; error?: { message?: string; fieldErrors?: Record<string, string[]> } };

export function AuthForm({ mode, invitation = false, onSignedIn, onModeChange }: {
  mode: "login" | "register";
  invitation?: boolean;
  onSignedIn?: () => void;
  onModeChange?: (mode: "login" | "register") => void;
}) {
  const registering = mode === "register";
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(""); setFieldErrors({});
    const schema = registering ? registerSchema : loginSchema;
    const input = registering ? { displayName, email, password } : { email, password };
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) (fields[issue.path.join(".") || "_form"] ??= []).push(issue.message);
      setFieldErrors(fields);
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify(parsed.data), signal: AbortSignal.timeout(15000) });
      const reply: Reply = await response.json();
      if (!response.ok) {
        setFieldErrors(reply.error?.fieldErrors || {});
        setError(reply.error?.message || "We couldn’t complete this request. Please try again.");
        return;
      }
      setPassword("");
      if (registering) setAcknowledged(true);
      else if (onSignedIn) onSignedIn();
      else { router.replace("/weddings"); router.refresh(); }
    } catch { setError("We couldn’t reach account access. Your form is still here; please try again."); }
    finally { setPending(false); }
  }

  if (acknowledged) return (
    <section className={styles.formContent} aria-labelledby="auth-title">
      <p className={styles.eyebrow}>Your next step</p><span className={styles.ackIcon} aria-hidden="true">↗</span>
      <h1 id="auth-title">Continue by<br /><em>signing in.</em></h1>
      <p className={styles.description}>{invitation ? "Sign in to continue to your invitation." : "Continue by signing in. If needed, use password reset."}</p>
      <p className={styles.helper}>Registration doesn’t sign you in automatically. If you already have an account, you can reset your password.</p>
      {onModeChange
        ? <button type="button" className={`button ${styles.submit}`} onClick={() => onModeChange("login")}>Continue to sign in</button>
        : <Link href="/login" className={`button ${styles.submit}`}>Continue to sign in <span aria-hidden="true">→</span></Link>}
      <p className={styles.switch}><Link href="/forgot-password">Reset your password</Link></p>
    </section>
  );

  return (
    <section className={styles.formContent} aria-labelledby="auth-title">
      <p className={styles.eyebrow}>{invitation ? "Wedding team invitation" : registering ? "A thoughtful beginning" : "Your account"}</p>
      <h1 id="auth-title">{invitation
        ? (registering ? "Create your account" : "Sign in to accept")
        : registering ? <>Let’s get your<br /><em>wedding sorted.</em></> : <>Welcome<br /><em>back.</em></>}</h1>
      <p className={styles.description}>{invitation
        ? "Use the email address that received the invitation."
        : registering ? "Create your personal account, then sign in to begin your wedding plan." : "Sign in to your shared space for everything ahead."}</p>
      <form onSubmit={submit} noValidate aria-busy={pending}>
        {error && <p className={styles.errorBanner} role="alert">{error}</p>}
        {fieldErrors._form && <p className={styles.errorBanner} role="alert">{fieldErrors._form.join(" ")}</p>}
        {registering && <div className={styles.field}><label htmlFor="display-name">Full name</label><input id="display-name" name="displayName" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} required aria-invalid={Boolean(fieldErrors.displayName)} aria-describedby={fieldErrors.displayName ? "name-error" : undefined} />{fieldErrors.displayName && <p id="name-error" className={styles.fieldError} role="alert">{fieldErrors.displayName.join(" ")}</p>}</div>}
        <div className={styles.field}><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete={registering ? "email" : "username"} autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "email-error" : undefined} />{fieldErrors.email && <p id="email-error" className={styles.fieldError} role="alert">{fieldErrors.email.join(" ")}</p>}</div>
        <div className={styles.field}><label htmlFor="password">Password</label><div className={styles.passwordField}><input id="password" name="password" type={visible ? "text" : "password"} autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={128} required aria-invalid={Boolean(fieldErrors.password)} aria-describedby={`password-hint${fieldErrors.password ? " password-error" : ""}`} /><button type="button" className={styles.visibility} onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}>{visible ? "Hide" : "Show"}</button></div><p id="password-hint" className={styles.helper}>12–128 characters. Spaces count.</p>{fieldErrors.password && <p id="password-error" className={styles.fieldError} role="alert">{fieldErrors.password.join(" ")}</p>}</div>
        <button className={`button ${styles.submit}`} type="submit" disabled={pending}>{pending ? "Please wait…" : registering ? "Create account" : "Sign in"}<span aria-hidden="true">→</span></button>
      </form>
      <p className={styles.switch}>{registering ? "Already have an account?" : "New here?"} {onModeChange
        ? <button type="button" className="text-link" onClick={() => onModeChange(registering ? "login" : "register")}>{registering ? "Sign in" : "Create an account"}</button>
        : <Link href={registering ? "/login" : "/register"}>{registering ? "Sign in" : "Create an account"}</Link>}</p>
      {!registering && <p className={styles.switch}><Link href="/forgot-password">Forgot your password?</Link></p>}
      <p className={styles.footnote}>{registering ? "An account identifies you. Wedding access comes through creating a wedding or an invitation." : "Sign in to open your weddings or accept an invitation."}</p>
    </section>
  );
}
