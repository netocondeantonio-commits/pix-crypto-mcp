export type ErrorCode =
  | "VALIDATION_ERROR"
  | "CONFIG_ERROR"
  | "READ_ONLY"
  | "LIMIT_EXCEEDED"
  | "IDEMPOTENCY_CONFLICT"
  | "NOT_FOUND"
  | "PROVIDER_ERROR"
  | "RPC_ERROR"
  | "UNSUPPORTED";

export class PixCryptoError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "PixCryptoError";
    this.code = code;
    this.details = details;
  }
}

export function isPixCryptoError(error: unknown): error is PixCryptoError {
  return error instanceof PixCryptoError;
}

export function toErrorPayload(error: unknown): {
  error: true;
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
} {
  if (isPixCryptoError(error)) {
    return {
      error: true,
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    };
  }
  const message = error instanceof Error ? error.message : "Unknown error";
  return { error: true, code: "PROVIDER_ERROR", message };
}
