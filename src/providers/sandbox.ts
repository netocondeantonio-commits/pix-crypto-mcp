import { buildPixBrCode } from "../brcode.js";
import { PixCryptoError } from "../errors.js";
import { generateChargeId } from "../ids.js";
import { centsToMinorUnits, feeFromBps, mulDivFloor } from "../money.js";
import type { Asset } from "../validation/schemas.js";
import {
  SANDBOX_WARNING,
  type CreateInvoiceRequest,
  type CreatePayoutRequest,
  type ListPaymentsRequest,
  type PaymentList,
  type PaymentRailProvider,
  type PaymentStatus,
  type PaymentSummary,
  type PayoutResult,
  type PixInvoice,
  type QuoteRequest,
  type QuoteResult,
} from "./types.js";

interface StoredInvoice {
  invoice: PixInvoice;
  paidAt?: string;
  settlementTxid?: string;
}

interface StoredPayout {
  payout: PayoutResult;
}

const SANDBOX_PIX_KEY = "sandbox@pix-crypto-mcp.invalid";
const FEE_BPS = 100;

/** Simulated sandbox FX, expressed as integer BRL cents per 1 whole asset. */
const SANDBOX_CENTS_PER_ASSET: Record<Asset, { cents: bigint; decimals: number }> = {
  DEPIx: { cents: 100n, decimals: 8 },
  LUSDT: { cents: 550n, decimals: 8 },
  LBTC: { cents: 50_000_000n, decimals: 8 },
  BTC: { cents: 50_000_000n, decimals: 8 },
};

export class SandboxProvider implements PaymentRailProvider {
  readonly id = "sandbox";
  readonly mode = "sandbox" as const;

  private readonly invoices = new Map<string, StoredInvoice>();
  private readonly payouts = new Map<string, StoredPayout>();
  private readonly order: string[] = [];

  constructor(private readonly now: () => Date = () => new Date()) {}

  async createPixInvoice(input: CreateInvoiceRequest): Promise<PixInvoice> {
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + input.expiresInSeconds * 1000);
    const chargeId = generateChargeId("sbx_inv");
    const invoice: PixInvoice = {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      chargeId,
      status: "pending",
      amountBrlCents: input.amountBrlCents,
      brCode: buildPixBrCode({
        pixKey: SANDBOX_PIX_KEY,
        merchantName: "SANDBOX NOT REAL",
        merchantCity: "SAO PAULO",
        amountBrlCents: input.amountBrlCents,
        txid: chargeId.replace(/[^A-Za-z0-9]/g, "").slice(0, 25),
        ...(input.description ? { description: input.description } : {}),
      }),
      expiresAt: expiresAt.toISOString(),
      createdAt: createdAt.toISOString(),
      idempotencyKey: input.idempotencyKey,
      ...(input.description ? { description: input.description } : {}),
      ...(input.settlementAddress ? { settlementAddress: input.settlementAddress } : {}),
    };
    this.invoices.set(chargeId, { invoice });
    this.order.unshift(chargeId);
    return invoice;
  }

  async checkPaymentStatus(chargeId: string): Promise<PaymentStatus> {
    const storedInvoice = this.invoices.get(chargeId);
    if (storedInvoice) {
      this.maybeSettleInvoice(storedInvoice);
      return this.invoiceStatus(storedInvoice);
    }
    const storedPayout = this.payouts.get(chargeId);
    if (storedPayout) {
      return {
        mode: "sandbox",
        provider: this.id,
        sandboxWarning: SANDBOX_WARNING,
        chargeId,
        kind: "payout",
        status: storedPayout.payout.status,
        amountBrlCents: storedPayout.payout.amountBrlCents,
        createdAt: storedPayout.payout.createdAt,
        paidAt: storedPayout.payout.createdAt,
        pixKey: storedPayout.payout.pixKey,
        ...(storedPayout.payout.settlementTxid
          ? { settlementTxid: storedPayout.payout.settlementTxid }
          : {}),
      };
    }
    throw new PixCryptoError("NOT_FOUND", `No sandbox payment found for chargeId ${chargeId}.`);
  }

  async quotePixToCrypto(input: QuoteRequest): Promise<QuoteResult> {
    const feeBps = FEE_BPS;
    const providerFeeBrlCents = feeFromBps(input.amountBrlCents, feeBps);
    const networkFeeBrlCents = 0;
    const spec = SANDBOX_CENTS_PER_ASSET[input.asset];
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + 60_000);

    let grossAmountBrlCents = input.amountBrlCents;
    let netAmountBrlCents = input.amountBrlCents;
    let destinationAmountMinor: string;

    if (input.direction === "pix_to_crypto") {
      netAmountBrlCents = input.amountBrlCents - providerFeeBrlCents;
      if (netAmountBrlCents <= 0) {
        throw new PixCryptoError("VALIDATION_ERROR", "Amount is too small to cover sandbox fees.");
      }
      destinationAmountMinor = this.brlCentsToAssetMinor(netAmountBrlCents, spec);
    } else {
      grossAmountBrlCents = input.amountBrlCents + providerFeeBrlCents;
      destinationAmountMinor = this.brlCentsToAssetMinor(input.amountBrlCents, spec);
    }

    return {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      direction: input.direction,
      asset: input.asset,
      amountBrlCents: input.amountBrlCents,
      destinationAmountMinor,
      destinationDecimals: spec.decimals,
      rateBrlPerAsset: `${spec.cents.toString()} cents per 1 ${input.asset} (simulated sandbox rate)`,
      fees: {
        grossAmountBrlCents,
        providerFeeBrlCents,
        networkFeeBrlCents,
        netAmountBrlCents,
        feeBps,
        notes: [
          "Sandbox quotes use fixed simulated rates and a 1% provider fee.",
          "No order book, spread, or on-chain fee is consulted.",
        ],
      },
      expiresAt: expiresAt.toISOString(),
    };
  }

  async createCryptoToPixPayout(input: CreatePayoutRequest): Promise<PayoutResult> {
    const createdAt = this.now().toISOString();
    const payoutId = generateChargeId("sbx_pay");
    const payout: PayoutResult = {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      payoutId,
      status: "settled",
      amountBrlCents: input.amountBrlCents,
      pixKey: input.pixKey,
      pixKeyType: input.pixKeyType,
      sourceAsset: input.sourceAsset,
      createdAt,
      idempotencyKey: input.idempotencyKey,
      settlementTxid: `sandbox-payout-${payoutId}`,
    };
    this.payouts.set(payoutId, { payout });
    this.order.unshift(payoutId);
    return payout;
  }

  async listRecentPayments(input: ListPaymentsRequest): Promise<PaymentList> {
    const start = input.cursor ? Number.parseInt(input.cursor, 10) : 0;
    if (!Number.isInteger(start) || start < 0) {
      throw new PixCryptoError("VALIDATION_ERROR", "cursor must be a non-negative integer offset.");
    }
    const slice = this.order.slice(start, start + input.limit);
    const items: PaymentSummary[] = slice.map((id) => this.summarize(id));
    const next = start + input.limit;
    return {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      items,
      ...(next < this.order.length ? { nextCursor: String(next) } : {}),
    };
  }

  private maybeSettleInvoice(stored: StoredInvoice): void {
    if (stored.invoice.status !== "pending") {
      return;
    }
    const now = this.now();
    if (now.getTime() >= Date.parse(stored.invoice.expiresAt)) {
      stored.invoice = { ...stored.invoice, status: "expired" };
      return;
    }
    stored.invoice = { ...stored.invoice, status: "settled" };
    stored.paidAt = now.toISOString();
    stored.settlementTxid = `sandbox-settle-${stored.invoice.chargeId}`;
  }

  private invoiceStatus(stored: StoredInvoice): PaymentStatus {
    return {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      chargeId: stored.invoice.chargeId,
      kind: "invoice",
      status: stored.invoice.status,
      amountBrlCents: stored.invoice.amountBrlCents,
      createdAt: stored.invoice.createdAt,
      expiresAt: stored.invoice.expiresAt,
      ...(stored.paidAt ? { paidAt: stored.paidAt } : {}),
      ...(stored.settlementTxid ? { settlementTxid: stored.settlementTxid } : {}),
    };
  }

  private summarize(id: string): PaymentSummary {
    const invoice = this.invoices.get(id);
    if (invoice) {
      return {
        mode: "sandbox",
        provider: this.id,
        sandboxWarning: SANDBOX_WARNING,
        id,
        kind: "invoice",
        status: invoice.invoice.status,
        amountBrlCents: invoice.invoice.amountBrlCents,
        createdAt: invoice.invoice.createdAt,
        ...(invoice.paidAt ? { paidAt: invoice.paidAt } : {}),
        ...(invoice.settlementTxid ? { settlementTxid: invoice.settlementTxid } : {}),
      };
    }
    const payout = this.payouts.get(id);
    if (!payout) {
      throw new PixCryptoError("NOT_FOUND", `Missing sandbox payment ${id}.`);
    }
    return {
      mode: "sandbox",
      provider: this.id,
      sandboxWarning: SANDBOX_WARNING,
      id,
      kind: "payout",
      status: payout.payout.status,
      amountBrlCents: payout.payout.amountBrlCents,
      createdAt: payout.payout.createdAt,
      paidAt: payout.payout.createdAt,
      ...(payout.payout.settlementTxid ? { settlementTxid: payout.payout.settlementTxid } : {}),
    };
  }

  private brlCentsToAssetMinor(
    cents: number,
    spec: { cents: bigint; decimals: number },
  ): string {
    const assetMinorPerWhole = 10n ** BigInt(spec.decimals);
    const minor = mulDivFloor(BigInt(cents), assetMinorPerWhole, spec.cents);
    if (spec.cents === 100n) {
      return centsToMinorUnits(cents, spec.decimals);
    }
    return minor.toString();
  }
}
