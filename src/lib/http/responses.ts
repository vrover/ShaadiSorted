import "server-only";

import { randomUUID } from "node:crypto";

import { ApiError } from "./errors.ts";

function responseHeaders(requestId: string, headers?: HeadersInit) {
  const result = new Headers(headers);
  result.set("X-Request-Id", requestId);
  result.set("Cache-Control", "private, no-store");
  return result;
}

export function successResponse<T>(
  data: T,
  {
    status = 200,
    requestId = randomUUID(),
    headers,
  }: { status?: 200 | 201 | 202; requestId?: string; headers?: HeadersInit } = {},
) {
  return Response.json(
    { data, meta: { requestId } },
    { status, headers: responseHeaders(requestId, headers) },
  );
}

export function errorResponse(error: unknown, requestId: string = randomUUID()) {
  const safeError =
    error instanceof ApiError
      ? error
      : new ApiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");

  return Response.json(
    {
      error: {
        code: safeError.code,
        message: safeError.message,
        requestId,
        retryable: safeError.retryable,
        ...(safeError.fieldErrors ? { fieldErrors: safeError.fieldErrors } : {}),
        ...(safeError.details ? { details: safeError.details } : {}),
      },
    },
    { status: safeError.status, headers: responseHeaders(requestId) },
  );
}
