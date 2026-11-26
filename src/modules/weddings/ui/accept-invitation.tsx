"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthForm } from "../../auth/ui/auth-form";
import styles from "../../auth/ui/auth.module.css";

export function AcceptInvitation({ signedIn }: { signedIn: boolean }) {
  const [credential, setCredential] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(signedIn);
  const [mode, setMode] = useState<"login" | "register">("register");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [weddingId, setWeddingId] = useState("");
  const initialToken = useRef<string | null>(null);

  useEffect(() => {
    function readFragment() {
      initialToken.current = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
      if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    function showInvitation() {
      const token = initialToken.current ?? "";
      setCredential(/^[A-Za-z0-9_-]{43}$/.test(token) ? token : null);
      setReady(true);
    }
    function openNewLink() {
      if (!window.location.hash.startsWith("#token=")) return;
      readFragment();
      setWeddingId("");
      setError("");
      setMode("register");
      showInvitation();
    }
    if (initialToken.current === null) readFragment();
    const timer = window.setTimeout(showInvitation, 0);
    window.addEventListener("hashchange", openNewLink);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", openNewLink);
    };
  }, []);

  async function act(action: "accept" | "switch") {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(action === "accept" ? "/api/team-invitations/accept" : "/api/auth/logout", {
        method: "POST", cache: "no-store", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "accept" ? { token: credential } : {}), signal: AbortSignal.timeout(15000),
      });
      if (action === "switch" && response.ok) {
        setMode("login");
        setAuthenticated(false);
        return;
      }
      const reply = await response.json();
      if (response.status === 401) {
        setMode("login");
        setAuthenticated(false);
      }
      if (action === "accept" && response.ok && /^[a-f0-9]{24}$/.test(reply.data?.weddingId)) {
        setWeddingId(reply.data.weddingId);
        initialToken.current = "";
        setCredential(null);
        return;
      }
      setError(reply.error?.message ?? "We couldn’t complete this request. Try again.");
    } catch {
      setError("We couldn’t confirm the result. Try again.");
    } finally { setPending(false); }
  }

  if (ready && credential && !authenticated) {
    return <AuthForm invitation key={mode} mode={mode} onModeChange={setMode} onSignedIn={() => { setError(""); setAuthenticated(true); }} />;
  }

  return <section className={styles.formContent} aria-labelledby="invitation-heading">
    <h1 id="invitation-heading">{weddingId ? "You’ve joined the wedding team." : "Wedding team invitation"}</h1>
    {error && <p className={styles.errorBanner} role="alert">{error}</p>}
    {weddingId ? <Link className={`button ${styles.submit}`} href={`/weddings/${weddingId}/dashboard`}>Open wedding</Link>
      : !ready ? <p role="status">Opening invitation…</p>
      : !credential ? <p>Open the link from your invitation email. If it has expired, ask an Admin for a new invitation.</p>
      : <>
        <p>Accept to add this wedding to Your weddings.</p>
        <button className={`button ${styles.submit}`} type="button" disabled={pending} onClick={() => void act("accept")}>
          {pending ? "Please wait…" : "Accept invitation"}
        </button>
        <button className="text-link" type="button" disabled={pending} onClick={() => void act("switch")}>Use a different account</button>
      </>}
    <p className={styles.switch}><Link href="/weddings">Your weddings</Link></p>
  </section>;
}
