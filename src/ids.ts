import { randomUUID } from "node:crypto";
import { PixCryptoError } from "./errors.js";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,255}$/;

export function generateIdempotencyKey(): string {
  return randomUUID();
}

export function generateChargeId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}

export function isValidIdempotencyKey(value: string): boolean {
  return IDEMPOTENCY_KEY_PATTERN.test(value);
}

export function resolveIdempotencyKey(provided: string | undefined): string {
  if (provided === undefined || provided.trim() === "") {
    return generateIdempotencyKey();
  }
  const key = provided.trim();
  if (!isValidIdempotencyKey(key)) {
    throw new PixCryptoError(
      "VALIDATION_ERROR",
      "idempotencyKey must be 8-255 characters of letters, digits, '.', '_', ':' or '-'.",
    );
  }
  return key;
}
