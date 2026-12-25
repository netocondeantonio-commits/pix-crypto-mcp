import { z } from "zod";
import { parseSettlementAddress } from "./addresses.js";
import { parsePixKey, type PixKeyType } from "./pix-key.js";

export const ASSETS = ["DEPIx", "LUSDT", "LBTC", "BTC"] as const;
export type Asset = (typeof ASSETS)[number];

export const QUOTE_DIRECTIONS = ["pix_to_crypto", "crypto_to_pix"] as const;
export type QuoteDirection = (typeof QUOTE_DIRECTIONS)[number];

export const pixKeyTypeSchema = z.enum(["cpf", "cnpj", "email", "phone", "evp"]);

export const amountBrlCentsSchema = z
  .number()
  .int()
  .positive()
  .refine((value) => Number.isSafeInteger(value), "amount must be a safe integer of BRL cents");

export const idempotencyKeySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:-]{8,255}$/, "idempotencyKey must be 8-255 URL-safe characters");

export const pixKeySchema = z.string().trim().min(1).superRefine((value, ctx) => {
  try {
    parsePixKey(value);
  } catch (error) {
    ctx.addIssue({
      code: "custom",
      message: error instanceof Error ? error.message : "Invalid Pix key",
    });
  }
});

export const settlementAddressSchema = z.string().trim().min(1).superRefine((value, ctx) => {
  try {
    parseSettlementAddress(value);
  } catch (error) {
    ctx.addIssue({
      code: "custom",
      message: error instanceof Error ? error.message : "Invalid settlement address",
    });
  }
});

export const createPixInvoiceSchema = z.object({
  amountBrlCents: amountBrlCentsSchema,
  description: z.string().trim().max(140).optional(),
  expiresInSeconds: z.number().int().min(60).max(86_400).optional(),
  settlementAddress: settlementAddressSchema.optional(),
  payerTaxId: z.string().trim().min(11).max(18).optional(),
  idempotencyKey: idempotencyKeySchema.optional(),
});

export const checkPaymentStatusSchema = z.object({
  chargeId: z.string().trim().min(1).max(128),
});

export const quotePixToCryptoSchema = z.object({
  amountBrlCents: amountBrlCentsSchema,
  asset: z.enum(ASSETS),
  direction: z.enum(QUOTE_DIRECTIONS).default("pix_to_crypto"),
});

export const createPayoutSchema = z
  .object({
    amountBrlCents: amountBrlCentsSchema,
    pixKey: pixKeySchema,
    pixKeyType: pixKeyTypeSchema.optional(),
    sourceAsset: z.enum(ASSETS).default("DEPIx"),
    beneficiaryTaxId: z.string().trim().min(11).max(18).optional(),
    idempotencyKey: idempotencyKeySchema.optional(),
  })
  .superRefine((value, ctx) => {
    try {
      parsePixKey(value.pixKey, value.pixKeyType as PixKeyType | undefined);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        path: ["pixKey"],
        message: error instanceof Error ? error.message : "Invalid Pix key",
      });
    }
  });

export const listRecentPaymentsSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
  cursor: z.string().trim().min(1).max(256).optional(),
});

export type CreatePixInvoiceInput = z.infer<typeof createPixInvoiceSchema>;
export type CheckPaymentStatusInput = z.infer<typeof checkPaymentStatusSchema>;
export type QuotePixToCryptoInput = z.infer<typeof quotePixToCryptoSchema>;
export type CreatePayoutInput = z.infer<typeof createPayoutSchema>;
export type ListRecentPaymentsInput = z.infer<typeof listRecentPaymentsSchema>;
