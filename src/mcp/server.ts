import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { toPublicConfig } from "../config.js";
import type { PaymentService } from "../service.js";
import { SERVER_NAME, SERVER_VERSION } from "../version.js";
import { errorResult, jsonResult } from "./result.js";

const amountBrlCents = z
  .number()
  .int()
  .positive()
  .describe("Amount in integer BRL cents. R$ 10,00 = 1000. Never send a float.");

export function createPixCryptoServer(service: PaymentService, config: AppConfig): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  const publicConfig = toPublicConfig(config);
  const modeNote =
    config.mode === "sandbox"
      ? " SANDBOX MODE is active: responses are tagged mode=\"sandbox\" and no real money moves."
      : " LIVE MODE: this talks to the configured REST provider.";

  server.registerTool(
    "create_pix_invoice",
    {
      title: "Create Pix invoice",
      description:
        "Create a Pix charge and return the copy-paste BR Code, charge ID, expiration, and amount in BRL cents." +
        modeNote,
      inputSchema: {
        amountBrlCents,
        description: z.string().max(140).optional().describe("Optional invoice description."),
        expiresInSeconds: z
          .number()
          .int()
          .min(60)
          .max(86_400)
          .optional()
          .describe("Invoice lifetime in seconds. Defaults to PIX_CRYPTO_DEFAULT_EXPIRY_SECONDS."),
        settlementAddress: z
          .string()
          .optional()
          .describe("Optional Liquid lq1/ex1 or Bitcoin address that should receive settlement."),
        payerTaxId: z.string().optional().describe("Optional payer CPF or CNPJ."),
        idempotencyKey: z
          .string()
          .optional()
          .describe("Optional idempotency key. Generated automatically when omitted."),
      },
    },
    async (args) => {
      try {
        return jsonResult(await service.createPixInvoice(args));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "check_payment_status",
    {
      title: "Check payment status",
      description:
        "Look up a Pix invoice or payout by charge ID. Returns status, paid timestamp, and settlement TXID when settled." +
        modeNote,
      inputSchema: {
        chargeId: z.string().min(1).describe("Charge ID returned by create_pix_invoice or a payout ID."),
      },
    },
    async (args) => {
      try {
        return jsonResult(await service.checkPaymentStatus(args));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "quote_pix_to_crypto",
    {
      title: "Quote Pix to crypto",
      description:
        "Quote Pix BRL against DePix, L-USDT, L-BTC, or BTC with a transparent fee breakdown. Amounts stay in integer cents and integer minor units." +
        modeNote,
      inputSchema: {
        amountBrlCents,
        asset: z.enum(["DEPIx", "LUSDT", "LBTC", "BTC"]).describe("Destination or source asset."),
        direction: z
          .enum(["pix_to_crypto", "crypto_to_pix"])
          .optional()
          .describe("Quote direction. Defaults to pix_to_crypto."),
      },
    },
    async (args) => {
      try {
        return jsonResult(await service.quotePixToCrypto(args));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "create_crypto_to_pix_payout",
    {
      title: "Create crypto-to-Pix payout",
      description:
        "Send a Pix payout from crypto/stablecoin balance. Blocked unless READ_ONLY=false, and always capped by MAX_PAYMENT_BRL_CENTS." +
        modeNote,
      inputSchema: {
        amountBrlCents,
        pixKey: z
          .string()
          .describe("Destination Pix key: CPF, CNPJ, email, phone (+55...), or EVP UUID."),
        pixKeyType: z
          .enum(["cpf", "cnpj", "email", "phone", "evp"])
          .optional()
          .describe("Optional Pix key type. Detected automatically when omitted."),
        sourceAsset: z
          .enum(["DEPIx", "LUSDT", "LBTC", "BTC"])
          .optional()
          .describe("Asset sold to fund the Pix payout. Defaults to DEPIx."),
        beneficiaryTaxId: z.string().optional().describe("Optional beneficiary CPF or CNPJ."),
        idempotencyKey: z
          .string()
          .optional()
          .describe("Optional idempotency key. Generated automatically when omitted."),
      },
    },
    async (args) => {
      try {
        return jsonResult(await service.createCryptoToPixPayout(args));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "list_recent_payments",
    {
      title: "List recent payments",
      description:
        "Return a paginated audit summary of recent invoices and payouts." + modeNote,
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().describe("Page size, default 20."),
        cursor: z.string().optional().describe("Opaque pagination cursor from a previous response."),
      },
    },
    async (args) => {
      try {
        return jsonResult({
          ...((await service.listRecentPayments(args)) as object),
          config: publicConfig,
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}
