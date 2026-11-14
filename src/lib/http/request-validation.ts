import "server-only";

import { getServerConfig } from "../config/server.ts";
import { unavailable } from "../db/access.ts";
import { ApiError } from "./errors.ts";

const MAX_BODY_BYTES = 64 * 1024;

export function validateOrigin(request: Request) {
  const origin = getServerConfig().APP_ORIGIN;
  if (!origin) throw unavailable();
  if (request.headers.get("origin") !== new URL(origin).origin || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "ORIGIN_NOT_ALLOWED", "Please submit this form from ShaadiSorted.");
  }
}

export async function readJson(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;.*)?$/i.test(request.headers.get("content-type") || "")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Use a JSON request body.");
  }
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    throw new ApiError(413, "REQUEST_TOO_LARGE", "The submitted form is too large.");
  }
  if (!request.body) throw new ApiError(400, "INVALID_JSON", "The request body must be JSON.");
  const reader = request.body.getReader();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; void reader.cancel().catch(() => {}); }, 5000);
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new ApiError(413, "REQUEST_TOO_LARGE", "The submitted form is too large.");
      }
      chunks.push(value);
    }
    if (timedOut) throw new ApiError(400, "INVALID_JSON", "The request body was not received in time.");
    try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
    catch { throw new ApiError(400, "INVALID_JSON", "The request body must be valid JSON."); }
  } finally { clearTimeout(timeout); reader.releaseLock(); }
}
