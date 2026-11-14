import "server-only";

import { isIP } from "node:net";

import { ApiError } from "../http/errors.ts";

export function normalizeIp(value: string): string {
  const ip = value.trim();
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes("%")) throw new Error("Invalid client IP");
  const normalized = new URL(`http://[${ip}]/`).hostname.slice(1, -1).toLowerCase();
  const mapped = normalized.match(/^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/);
  if (mapped) {
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }
  return normalized;
}

export function clientIp(request: Request, vercel = process.env.VERCEL === "1") {
  try {
    if (vercel) {
      // Vercel sets this ingress header; client-selected identity headers are ignored.
      const supplied = request.headers.get("x-vercel-forwarded-for");
      if (!supplied || supplied.includes(",")) throw new Error("Missing trusted IP");
      return normalizeIp(supplied);
    }
    // Local servers must bind to loopback. All local requests share one allowance.
    const hostname = new URL(request.url).hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) throw new Error("Unsupported ingress");
    return "127.0.0.1";
  } catch {
    throw new ApiError(503, "SERVICE_UNAVAILABLE", "The request cannot be processed right now.", true);
  }
}
