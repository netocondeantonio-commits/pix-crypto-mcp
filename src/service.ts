import type { AppConfig } from "./config.js";
import { PixCryptoError } from "./errors.js";
import { resolveIdempotencyKey } from "./ids.js";
import type { LiquidRpcClient } from "./providers/liquid-rpc.js";
import type {
  PaymentList,
  PaymentRailProvider,
  PaymentStatus,
  PayoutResult,
  PixInvoice,
  QuoteResult,
} from "./providers/types.js";
import { assertPayoutsAllowed, assertWithinPaymentLimit } from "./safety/guards.js";
import { fingerprintPayload, IdempotencyStore } from "./safety/idempotency.js";
import { parsePixKey } from "./validation/pix-key.js";
import {
  checkPaymentStatusSchema,
  createPayoutSchema,
  createPixInvoiceSchema,
  listRecentPaymentsSchema,
  quotePixToCryptoSchema,
} from "./validation/schemas.js";

export class PaymentService {
  constructor(
    private readonly config: AppConfig,
    private readonly provider: PaymentRailProvider,
    private readonly idempotency = new IdempotencyStore(),
    private readonly liquidRpc?: LiquidRpcClient,
  ) {}

  async createPixInvoice(raw: unknown): Promise<PixInvoice> {
    const input = parseOrThrow(createPixInvoiceSchema, raw);
    assertWithinPaymentLimit(this.config, input.amountBrlCents);
    if (input.settlementAddress && this.liquidRpc) {
      await this.assertRpcAddress(input.settlementAddress);
    }
    const idempotencyKey = resolveIdempotencyKey(input.idempotencyKey);
    const fingerprint = fingerprintPayload({
      amountBrlCents: input.amountBrlCents,
      description: input.description,
      expiresInSeconds: input.expiresInSeconds,
      settlementAddress: input.settlementAddress,
      payerTaxId: input.payerTaxId,
    });
    const cached = this.idempotency.lookup<PixInvoice>("invoice", idempotencyKey, fingerprint);
    if (cached) {
      return cached;
    }
    const invoice = await this.provider.createPixInvoice({
      amountBrlCents: input.amountBrlCents,
      expiresInSeconds: input.expiresInSeconds ?? this.config.defaultExpirySeconds,
      idempotencyKey,
      ...(input.description ? { description: input.description } : {}),
      ...(input.settlementAddress ? { settlementAddress: input.settlementAddress } : {}),
      ...(input.payerTaxId ? { payerTaxId: input.payerTaxId } : {}),
    });
    return this.idempotency.remember("invoice", idempotencyKey, fingerprint, invoice);
  }

  async checkPaymentStatus(raw: unknown): Promise<PaymentStatus> {
    const input = parseOrThrow(checkPaymentStatusSchema, raw);
    const status = await this.provider.checkPaymentStatus(input.chargeId);
    if (status.settlementTxid && this.liquidRpc && status.confirmations === undefined) {
      try {
        const tx = await this.liquidRpc.getTransaction(status.settlementTxid);
        return { ...status, confirmations: tx.confirmations };
      } catch {
        return status;
      }
    }
    return status;
  }

  async quotePixToCrypto(raw: unknown): Promise<QuoteResult> {
    const input = parseOrThrow(quotePixToCryptoSchema, raw);
    return this.provider.quotePixToCrypto({
      amountBrlCents: input.amountBrlCents,
      asset: input.asset,
      direction: input.direction,
    });
  }

  async createCryptoToPixPayout(raw: unknown): Promise<PayoutResult> {
    assertPayoutsAllowed(this.config);
    const input = parseOrThrow(createPayoutSchema, raw);
    assertWithinPaymentLimit(this.config, input.amountBrlCents);
    const parsedKey = parsePixKey(input.pixKey, input.pixKeyType);
    const idempotencyKey = resolveIdempotencyKey(input.idempotencyKey);
    const fingerprint = fingerprintPayload({
      amountBrlCents: input.amountBrlCents,
      pixKey: parsedKey.normalized,
      pixKeyType: parsedKey.type,
      sourceAsset: input.sourceAsset,
      beneficiaryTaxId: input.beneficiaryTaxId,
    });
    const cached = this.idempotency.lookup<PayoutResult>("payout", idempotencyKey, fingerprint);
    if (cached) {
      return cached;
    }
    const payout = await this.provider.createCryptoToPixPayout({
      amountBrlCents: input.amountBrlCents,
      pixKey: parsedKey.normalized,
      pixKeyType: parsedKey.type,
      sourceAsset: input.sourceAsset,
      idempotencyKey,
      ...(input.beneficiaryTaxId ? { beneficiaryTaxId: input.beneficiaryTaxId } : {}),
    });
    return this.idempotency.remember("payout", idempotencyKey, fingerprint, payout);
  }

  async listRecentPayments(raw: unknown): Promise<PaymentList> {
    const input = parseOrThrow(listRecentPaymentsSchema, raw ?? {});
    return this.provider.listRecentPayments({
      limit: input.limit,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
  }

  private async assertRpcAddress(address: string): Promise<void> {
    if (!this.liquidRpc) {
      return;
    }
    const info = await this.liquidRpc.validateAddress(address);
    if (!info.isValid) {
      throw new PixCryptoError(
        "VALIDATION_ERROR",
        "Elements RPC rejected the settlement address.",
        { address },
      );
    }
  }
}

function parseOrThrow<T>(
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false; error: { issues: { message: string; path: PropertyKey[] }[] } } },
  raw: unknown,
): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new PixCryptoError("VALIDATION_ERROR", parsed.error.issues.map((issue) => issue.message).join("; "), {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}
