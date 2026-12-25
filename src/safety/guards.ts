import type { AppConfig } from "../config.js";
import { PixCryptoError } from "../errors.js";
import { assertPositiveCents, type BrlCents } from "../money.js";

export function assertWithinPaymentLimit(config: AppConfig, amountBrlCents: BrlCents): void {
  assertPositiveCents(amountBrlCents);
  if (amountBrlCents > config.maxPaymentBrlCents) {
    throw new PixCryptoError(
      "LIMIT_EXCEEDED",
      `Amount ${amountBrlCents} cents exceeds MAX_PAYMENT_BRL_CENTS=${config.maxPaymentBrlCents}.`,
      {
        amountBrlCents,
        maxPaymentBrlCents: config.maxPaymentBrlCents,
      },
    );
  }
}

export function assertPayoutsAllowed(config: AppConfig): void {
  if (config.readOnly) {
    throw new PixCryptoError(
      "READ_ONLY",
      "Payouts are blocked because READ_ONLY=true (the default). Set READ_ONLY=false to allow create_crypto_to_pix_payout.",
    );
  }
}
