import type { RuntimeMode } from "../config.js";
import type { Asset, QuoteDirection } from "../validation/schemas.js";
import type { PixKeyType } from "../validation/pix-key.js";

export type PaymentStatusValue =
  | "pending"
  | "paid"
  | "settled"
  | "expired"
  | "failed"
  | "refunded"
  | "cancelled";

export type PaymentKind = "invoice" | "payout";

export interface ModeTagged {
  mode: RuntimeMode;
  provider: string;
  sandboxWarning?: string;
}

export interface FeeBreakdown {
  grossAmountBrlCents: number;
  providerFeeBrlCents: number;
  networkFeeBrlCents: number;
  netAmountBrlCents: number;
  feeBps: number;
  notes: string[];
}

export interface PixInvoice extends ModeTagged {
  chargeId: string;
  status: PaymentStatusValue;
  amountBrlCents: number;
  brCode: string;
  expiresAt: string;
  createdAt: string;
  description?: string;
  settlementAddress?: string;
  idempotencyKey: string;
}

export interface PaymentStatus extends ModeTagged {
  chargeId: string;
  kind: PaymentKind;
  status: PaymentStatusValue;
  amountBrlCents: number;
  createdAt: string;
  paidAt?: string;
  expiresAt?: string;
  settlementTxid?: string;
  confirmations?: number;
  pixKey?: string;
}

export interface QuoteResult extends ModeTagged {
  direction: QuoteDirection;
  asset: Asset;
  amountBrlCents: number;
  destinationAmountMinor: string;
  destinationDecimals: number;
  rateBrlPerAsset: string;
  fees: FeeBreakdown;
  expiresAt: string;
}

export interface PayoutResult extends ModeTagged {
  payoutId: string;
  status: PaymentStatusValue;
  amountBrlCents: number;
  pixKey: string;
  pixKeyType: PixKeyType;
  sourceAsset: Asset;
  createdAt: string;
  idempotencyKey: string;
  settlementTxid?: string;
}

export interface PaymentSummary extends ModeTagged {
  id: string;
  kind: PaymentKind;
  status: PaymentStatusValue;
  amountBrlCents: number;
  createdAt: string;
  paidAt?: string;
  settlementTxid?: string;
}

export interface PaymentList extends ModeTagged {
  items: PaymentSummary[];
  nextCursor?: string;
}

export interface CreateInvoiceRequest {
  amountBrlCents: number;
  description?: string;
  expiresInSeconds: number;
  settlementAddress?: string;
  payerTaxId?: string;
  idempotencyKey: string;
}

export interface QuoteRequest {
  amountBrlCents: number;
  asset: Asset;
  direction: QuoteDirection;
}

export interface CreatePayoutRequest {
  amountBrlCents: number;
  pixKey: string;
  pixKeyType: PixKeyType;
  sourceAsset: Asset;
  beneficiaryTaxId?: string;
  idempotencyKey: string;
}

export interface ListPaymentsRequest {
  limit: number;
  cursor?: string;
}

export interface PaymentRailProvider {
  readonly id: string;
  readonly mode: RuntimeMode;
  createPixInvoice(input: CreateInvoiceRequest): Promise<PixInvoice>;
  checkPaymentStatus(chargeId: string): Promise<PaymentStatus>;
  quotePixToCrypto(input: QuoteRequest): Promise<QuoteResult>;
  createCryptoToPixPayout(input: CreatePayoutRequest): Promise<PayoutResult>;
  listRecentPayments(input: ListPaymentsRequest): Promise<PaymentList>;
}

export const SANDBOX_WARNING =
  "SANDBOX MODE: no real Pix, Bitcoin, Liquid, or stablecoin value moves. Do not treat this as money.";
