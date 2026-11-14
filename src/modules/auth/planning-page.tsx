import "server-only";

import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { ApiError } from "../../lib/http/errors.ts";
import { sessionCookieName } from "./session-cookie.ts";

export async function planningRead<T>(read: (token?: string) => Promise<T>): Promise<T | null> {
  try { return await read((await cookies()).get(sessionCookieName())?.value); }
  catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect("/login");
      if (error.status === 404) notFound();
      if (error.code === "INVALID_CURSOR") redirect("/weddings");
      if (error.status === 503) return null;
    }
    throw error;
  }
}

export function AccountUnavailable() {
  return <section aria-labelledby="unavailable-title"><p className="eyebrow">Please try again</p><h1 id="unavailable-title">Let’s try again shortly.</h1><p>Account access is temporarily unavailable. Please try again later.</p><Link className="text-link" href="/login">Return to account access</Link></section>;
}
