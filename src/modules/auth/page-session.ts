import "server-only";

import { cookies } from "next/headers";
import { ApiError } from "../../lib/http/errors.ts";
import { inspectSession } from "./service.ts";
import { sessionCookieName } from "./session-cookie.ts";

/** Public presentation uses the same current database-backed session as protected services. */
export async function readPageSession() {
  try {
    const token = (await cookies()).get(sessionCookieName())?.value;
    return { user: (await inspectSession(token))?.user ?? null, unavailable: false };
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) return { user: null, unavailable: true };
    throw error;
  }
}
