"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import styles from "./auth.module.css";

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setPending(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: "{}", signal: AbortSignal.timeout(15000) });
      if (!response.ok) { setError("We couldn’t sign you out. Please try again."); return; }
      router.replace("/login"); router.refresh();
    } catch { setError("We couldn’t reach account access. Please try again."); }
    finally { setPending(false); }
  }
  return <div><button className={styles.logout} type="button" onClick={signOut} disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>{error && <p className={styles.logoutError} role="alert">{error}</p>}</div>;
}
