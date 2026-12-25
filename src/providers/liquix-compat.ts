import { PixCryptoError } from "../errors.js";
import { assertPositiveCents } from "../money.js";
import type { Asset, QuoteDirection } from "../validation/schemas.js";
import type { PixKeyType } from "../validation/pix-key.js";
import {
  asRecord,
  fetchJson,
  readNumber,
  readString,
  unwrapProviderPayload,
  defaultFetch,
  type FetchLike,
} from "./http.js";
import type { LiquidRpcClient } from "./liquid-rpc.js";
import type {
  CreateInvoiceRequest,
  CreatePayoutRequest,
  FeeBreakdown,
  ListPaymentsRequest,
  PaymentKind,
  PaymentList,
  PaymentRailProvider,
  PaymentStatus,
  PaymentStatusValue,
  PaymentSummary,
  PayoutResult,
  PixInvoice,
  QuoteRequest,
  QuoteResult,
} from "./types.js";

export interface LiquixCompatConfig {
  apiUrl: string;
  apiKey: string;
  timeoutMs: number;
}

const STATUS_MAP: Record<string, PaymentStatusValue> = {
  pending: "pending",
  waiting: "pending",
  created: "pending",
  under_review: "pending",
  delayed: "pending",
  paid: "paid",
  approved: "paid",
  confirmed: "paid",
  settled: "settled",
  depix_sent: "settled",
  completed: "settled",
  expired: "expired",
  failed: "failed",
  error: "failed",
  refunded: "refunded",
  canceled: "cancelled",
  cancelled: "cancelled",
};

export class LiquixCompatProvider implements PaymentRailProvider {
  readonly id = "liquix-compat";
  readonly mode = "live" as const;

  constructor(
    private readonly config: LiquixCompatConfig,
    private readonly fetchImpl: FetchLike = defaultFetch,
    private readonly liquidRpc?: LiquidRpcClient,
  ) {}

  async createPixInvoice(input: CreateInvoiceRequest): Promise<PixInvoice> {
    const payload = await this.request("POST", "/v1/invoices", {
      body: {
        amount_brl_cents: input.amountBrlCents,
        expires_in_seconds: input.expiresInSeconds,
        ...(input.description ? { description: input.description } : {}),
        ...(input.settlementAddress ? { settlement_address: input.settlementAddress } : {}),
        ...(input.payerTaxId ? { payer_tax_id: input.payerTaxId } : {}),
      },
      idempotencyKey: input.idempotencyKey,
    });
    const chargeId = requiredString(payload, ["charge_id", "chargeId", "id", "deposit_id"]);
    const brCode = requiredString(payload, [
      "br_code",
      "brCode",
      "qr_copy_paste",
      "qrCopyPaste",
      "pix_copy_paste",
    ]);
    const amount = readNumber(payload, ["amount_brl_cents", "amountBrlCents", "amountInCents", "amount_in_cents"]);
    const expiresAt =
      readString(payload, ["expires_at", "expiresAt"]) ??
      new Date(Date.now() + input.expiresInSeconds * 1000).toISOString();
    const createdAt = readString(payload, ["created_at", "createdAt"]) ?? new Date().toISOString();
    return {
      mode: "live",
      provider: this.id,
      chargeId,
      status: mapStatus(readString(payload, ["status"]) ?? "pending"),
      amountBrlCents: amount ?? input.amountBrlCents,
      brCode,
      expiresAt,
      createdAt,
      idempotencyKey: input.idempotencyKey,
      ...(input.description ? { description: input.description } : {}),
      ...(input.settlementAddress ? { settlementAddress: input.settlementAddress } : {}),
    };
  }

  async checkPaymentStatus(chargeId: string): Promise<PaymentStatus> {
    const payload = await this.request("GET", `/v1/invoices/${encodeURIComponent(chargeId)}`);
    const status = await this.toPaymentStatus(chargeId, payload, "invoice");
    if (status.settlementTxid && this.liquidRpc) {
      try {
        const tx = await this.liquidRpc.getTransaction(status.settlementTxid);
        return { ...status, confirmations: tx.confirmations };
      } catch {
        return status;
      }
    }
    return status;
  }

  async quotePixToCrypto(input: QuoteRequest): Promise<QuoteResult> {
    const payload = await this.request("POST", "/v1/quotes", {
      body: {
        amount_brl_cents: input.amountBrlCents,
        asset: input.asset,
        direction: input.direction,
      },
    });
    const fees = parseFees(payload, input.amountBrlCents);
    return {
      mode: "live",
      provider: this.id,
      direction: (readString(payload, ["direction"]) as QuoteDirection | undefined) ?? input.direction,
      asset: (readString(payload, ["asset"]) as Asset | undefined) ?? input.asset,
      amountBrlCents: input.amountBrlCents,
      destinationAmountMinor: requiredString(payload, [
        "destination_amount_minor",
        "destinationAmountMinor",
        "amount_out_minor",
      ]),
      destinationDecimals:
        readNumber(payload, ["destination_decimals", "destinationDecimals", "decimals"]) ?? 8,
      rateBrlPerAsset: requiredString(payload, ["rate", "rate_brl_per_asset", "rateBrlPerAsset"]),
      fees,
      expiresAt:
        readString(payload, ["expires_at", "expiresAt"]) ??
        new Date(Date.now() + 60_000).toISOString(),
    };
  }

  async createCryptoToPixPayout(input: CreatePayoutRequest): Promise<PayoutResult> {
    const payload = await this.request("POST", "/v1/payouts", {
      body: {
        amount_brl_cents: input.amountBrlCents,
        pix_key: input.pixKey,
        pix_key_type: input.pixKeyType,
        source_asset: input.sourceAsset,
        ...(input.beneficiaryTaxId ? { beneficiary_tax_id: input.beneficiaryTaxId } : {}),
      },
      idempotencyKey: input.idempotencyKey,
    });
    const settlementTxid = readString(payload, [
      "settlement_txid",
      "settlementTxid",
      "txid",
      "blockchain_tx_id",
    ]);
    return {
      mode: "live",
      provider: this.id,
      payoutId: requiredString(payload, ["payout_id", "payoutId", "id", "withdrawal_id", "withdrawalId"]),
      status: mapStatus(readString(payload, ["status"]) ?? "pending"),
      amountBrlCents:
        readNumber(payload, ["amount_brl_cents", "amountBrlCents", "payoutAmountInCents"]) ??
        input.amountBrlCents,
      pixKey: input.pixKey,
      pixKeyType: input.pixKeyType,
      sourceAsset: input.sourceAsset,
      createdAt: readString(payload, ["created_at", "createdAt"]) ?? new Date().toISOString(),
      idempotencyKey: input.idempotencyKey,
      ...(settlementTxid ? { settlementTxid } : {}),
    };
  }

  async listRecentPayments(input: ListPaymentsRequest): Promise<PaymentList> {
    const params = new URLSearchParams({ limit: String(input.limit) });
    if (input.cursor) {
      params.set("cursor", input.cursor);
    }
    const payload = await this.request("GET", `/v1/payments?${params.toString()}`);
    const itemsRaw = payload.items ?? payload.payments ?? payload.data;
    if (!Array.isArray(itemsRaw)) {
      throw new PixCryptoError("PROVIDER_ERROR", "Payment list response is missing an items array.");
    }
    const items: PaymentSummary[] = itemsRaw.map((item, index) => {
      const record = asRecord(item);
      if (!record) {
        throw new PixCryptoError("PROVIDER_ERROR", `Payment list item ${index} is not an object.`);
      }
      const amount = readNumber(record, ["amount_brl_cents", "amountBrlCents", "amountInCents"]);
      if (amount === undefined) {
        throw new PixCryptoError("PROVIDER_ERROR", `Payment list item ${index} is missing amount.`);
      }
      assertPositiveCents(amount, "amountBrlCents");
      const kindRaw = readString(record, ["kind", "type"]) ?? "invoice";
      const kind: PaymentKind = kindRaw === "payout" || kindRaw === "withdraw" ? "payout" : "invoice";
      const paidAt = readString(record, ["paid_at", "paidAt"]);
      const settlementTxid = readString(record, ["settlement_txid", "settlementTxid", "txid"]);
      return {
        mode: "live" as const,
        provider: this.id,
        id: requiredString(record, ["id", "charge_id", "chargeId", "payout_id"]),
        kind,
        status: mapStatus(readString(record, ["status"]) ?? "pending"),
        amountBrlCents: amount,
        createdAt: readString(record, ["created_at", "createdAt"]) ?? new Date().toISOString(),
        ...(paidAt ? { paidAt } : {}),
        ...(settlementTxid ? { settlementTxid } : {}),
      };
    });
    const nextCursor = readString(payload, ["next_cursor", "nextCursor", "cursor"]);
    return {
      mode: "live",
      provider: this.id,
      items,
      ...(nextCursor ? { nextCursor } : {}),
    };
  }

  private async toPaymentStatus(
    chargeId: string,
    payload: Record<string, unknown>,
    kind: PaymentKind,
  ): Promise<PaymentStatus> {
    const amount = readNumber(payload, ["amount_brl_cents", "amountBrlCents", "amountInCents"]);
    if (amount === undefined) {
      throw new PixCryptoError("PROVIDER_ERROR", "Payment status response is missing amount.");
    }
    const paidAt = readString(payload, ["paid_at", "paidAt"]);
    const expiresAt = readString(payload, ["expires_at", "expiresAt"]);
    const settlementTxid = readString(payload, [
      "settlement_txid",
      "settlementTxid",
      "txid",
      "blockchain_tx_id",
    ]);
    const pixKey = readString(payload, ["pix_key", "pixKey"]);
    return {
      mode: "live",
      provider: this.id,
      chargeId: readString(payload, ["charge_id", "chargeId", "id"]) ?? chargeId,
      kind,
      status: mapStatus(readString(payload, ["status"]) ?? "pending"),
      amountBrlCents: amount,
      createdAt: readString(payload, ["created_at", "createdAt"]) ?? new Date().toISOString(),
      ...(paidAt ? { paidAt } : {}),
      ...(expiresAt ? { expiresAt } : {}),
      ...(settlementTxid ? { settlementTxid } : {}),
      ...(pixKey ? { pixKey } : {}),
    };
  }

  private async request(
    method: string,
    path: string,
    options?: { body?: unknown; idempotencyKey?: string },
  ): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = {
      accept: "application/json",
      authorization: `Bearer ${this.config.apiKey}`,
    };
    if (options?.body !== undefined) {
      headers["content-type"] = "application/json";
    }
    if (options?.idempotencyKey) {
      headers["idempotency-key"] = options.idempotencyKey;
    }
    const payload = await fetchJson(this.fetchImpl, `${this.config.apiUrl}${path}`, {
      method,
      headers,
      timeoutMs: this.config.timeoutMs,
      ...(options?.body !== undefined ? { body: options.body } : {}),
    });
    return unwrapProviderPayload(payload);
  }
}

function requiredString(record: Record<string, unknown>, keys: string[]): string {
  const value = readString(record, keys);
  if (!value) {
    throw new PixCryptoError("PROVIDER_ERROR", `Provider response missing ${keys[0] ?? "field"}.`, {
      keys,
    });
  }
  return value;
}

function mapStatus(status: string): PaymentStatusValue {
  return STATUS_MAP[status.toLowerCase()] ?? "pending";
}

function parseFees(payload: Record<string, unknown>, amountBrlCents: number): FeeBreakdown {
  const nested = asRecord(payload.fees) ?? payload;
  const providerFeeBrlCents =
    readNumber(nested, ["provider_fee_brl_cents", "providerFeeBrlCents", "fee_brl_cents"]) ?? 0;
  const networkFeeBrlCents =
    readNumber(nested, ["network_fee_brl_cents", "networkFeeBrlCents"]) ?? 0;
  const grossAmountBrlCents =
    readNumber(nested, ["gross_amount_brl_cents", "grossAmountBrlCents"]) ?? amountBrlCents;
  const netAmountBrlCents =
    readNumber(nested, ["net_amount_brl_cents", "netAmountBrlCents"]) ??
    amountBrlCents - providerFeeBrlCents - networkFeeBrlCents;
  const feeBps = readNumber(nested, ["fee_bps", "feeBps"]) ?? 0;
  return {
    grossAmountBrlCents,
    providerFeeBrlCents,
    networkFeeBrlCents,
    netAmountBrlCents,
    feeBps,
    notes: ["Fees are reported by the configured REST provider."],
  };
}

export type { PixKeyType };
