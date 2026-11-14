import "server-only";

import { getServerConfig } from "../../lib/config/server.ts";

export function sessionCookieName() {
  return getServerConfig().APP_ORIGIN?.startsWith("https:") ? "__Host-ss_session" : "ss_session";
}

export function readSessionCookie(request: Request) {
  const name = sessionCookieName();
  const values = (request.headers.get("cookie") || "").split(";").map((value) => value.trim()).filter((value) => value.startsWith(`${name}=`));
  return values.length === 1 ? values[0].slice(name.length + 1) : undefined;
}

export function sessionCookie(token: string, expiresAt?: Date) {
  const config = getServerConfig();
  const secure = config.APP_ORIGIN?.startsWith("https:");
  const clear = !expiresAt;
  return `${sessionCookieName()}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : config.SESSION_TTL_SECONDS}; Expires=${(expiresAt || new Date(0)).toUTCString()}${secure ? "; Secure" : ""}`;
}
