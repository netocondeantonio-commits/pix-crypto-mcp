import { PixCryptoError } from "./errors.js";

/** Integer BRL cents. Never use floating-point reais for money. */
export type BrlCents = number;

export function assertPositiveCents(value: unknown, field = "amountBrlCents"): BrlCents {
  if (typeof value !== "number" || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new PixCryptoError(
      "VALIDATION_ERROR",
      `${field} must be a positive integer number of BRL cents (never a float).`,
      { field, value },
    );
  }
  if (value <= 0) {
    throw new PixCryptoError("VALIDATION_ERROR", `${field} must be greater than zero.`, {
      field,
      value,
    });
  }
  return value;
}

export function formatBrlFromCents(cents: BrlCents): string {
  assertNonNegativeCents(cents, "cents");
  const reais = Math.trunc(cents / 100);
  const remainder = cents % 100;
  return `R$ ${reais.toString()}.${remainder.toString().padStart(2, "0")}`;
}

export function assertNonNegativeCents(value: unknown, field = "amountBrlCents"): BrlCents {
  if (typeof value !== "number" || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new PixCryptoError(
      "VALIDATION_ERROR",
      `${field} must be an integer number of BRL cents (never a float).`,
      { field, value },
    );
  }
  if (value < 0) {
    throw new PixCryptoError("VALIDATION_ERROR", `${field} must not be negative.`, { field, value });
  }
  return value;
}

/**
 * Integer fee: ceil(amount * bps / 10_000). Uses bigint so large cent amounts stay exact.
 */
export function feeFromBps(amountCents: BrlCents, feeBps: number): BrlCents {
  assertNonNegativeCents(amountCents);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
    throw new PixCryptoError("VALIDATION_ERROR", "feeBps must be an integer between 0 and 10000.", {
      feeBps,
    });
  }
  const fee = (BigInt(amountCents) * BigInt(feeBps) + 9_999n) / 10_000n;
  return Number(fee);
}

export function mulDivFloor(amount: bigint, numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new PixCryptoError("VALIDATION_ERROR", "Division by zero in money conversion.");
  }
  return (amount * numerator) / denominator;
}

export function centsToMinorUnits(cents: BrlCents, decimals: number): string {
  assertNonNegativeCents(cents);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new PixCryptoError("VALIDATION_ERROR", "decimals must be an integer between 0 and 18.");
  }
  if (decimals < 2) {
    const scale = 10n ** BigInt(2 - decimals);
    return (BigInt(cents) / scale).toString();
  }
  const scale = 10n ** BigInt(decimals - 2);
  return (BigInt(cents) * scale).toString();
}
