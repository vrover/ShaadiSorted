import "server-only";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly fieldErrors?: Record<string, string[]>;
  public readonly details?: { currentVersion: number };

  constructor(
    status: number,
    code: string,
    message: string,
    retryable = false,
    fieldErrors?: Record<string, string[]>,
    details?: { currentVersion: number },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.fieldErrors = fieldErrors;
    this.details = details;
  }
}
