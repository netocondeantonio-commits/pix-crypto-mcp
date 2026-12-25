import { describe, expect, it } from "vitest";
import { LiquixCompatProvider } from "../src/providers/liquix-compat.js";
import type { FetchLike } from "../src/providers/http.js";

interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe("LiquixCompatProvider", () => {
  it("creates invoices, quotes, payouts, and lists payments over mocked HTTP", async () => {
    const calls: RecordedCall[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({
        url,
        method: init?.method ?? "GET",
        headers: init?.headers ?? {},
        ...(init?.body ? { body: init.body } : {}),
      });
      if (url.endsWith("/v1/invoices") && init?.method === "POST") {
        return jsonResponse(200, {
          response: {
            id: "inv_123",
            qrCopyPaste: "00020101021226sandbox6304ABCD",
            amountInCents: 2500,
            status: "pending",
            expiresAt: "2026-12-25T15:00:00.000Z",
          },
        });
      }
      if (url.includes("/v1/invoices/inv_123")) {
        return jsonResponse(200, {
          id: "inv_123",
          status: "depix_sent",
          amount_brl_cents: 2500,
          paid_at: "2026-12-25T14:01:00.000Z",
          blockchain_tx_id: "abc123txid",
        });
      }
      if (url.endsWith("/v1/quotes")) {
        return jsonResponse(200, {
          destination_amount_minor: "9900000000",
          destination_decimals: 8,
          rate: "1 DEPIx = 1 BRL",
          fees: {
            provider_fee_brl_cents: 100,
            network_fee_brl_cents: 0,
            gross_amount_brl_cents: 10000,
            net_amount_brl_cents: 9900,
            fee_bps: 100,
          },
        });
      }
      if (url.endsWith("/v1/payouts")) {
        return jsonResponse(200, {
          withdrawalId: "wd_9",
          status: "pending",
          payoutAmountInCents: 1500,
        });
      }
      if (url.includes("/v1/payments")) {
        return jsonResponse(200, {
          items: [
            {
              id: "inv_123",
              kind: "invoice",
              status: "settled",
              amount_brl_cents: 2500,
              created_at: "2026-12-25T14:00:00.000Z",
            },
          ],
          next_cursor: "cursor-2",
        });
      }
      return jsonResponse(404, { error: "not found" });
    };

    const provider = new LiquixCompatProvider(
      {
        apiUrl: "https://payments.example.test",
        apiKey: "test-api-key",
        timeoutMs: 1000,
      },
      fetchImpl,
    );

    const invoice = await provider.createPixInvoice({
      amountBrlCents: 2500,
      expiresInSeconds: 900,
      idempotencyKey: "live-invoice-1",
    });
    expect(invoice.chargeId).toBe("inv_123");
    expect(invoice.brCode).toContain("000201");
    expect(invoice.mode).toBe("live");
    expect(calls[0]?.headers.authorization).toBe("Bearer test-api-key");
    expect(calls[0]?.headers["idempotency-key"]).toBe("live-invoice-1");

    const status = await provider.checkPaymentStatus("inv_123");
    expect(status.status).toBe("settled");
    expect(status.settlementTxid).toBe("abc123txid");

    const quote = await provider.quotePixToCrypto({
      amountBrlCents: 10_000,
      asset: "DEPIx",
      direction: "pix_to_crypto",
    });
    expect(quote.fees.providerFeeBrlCents).toBe(100);
    expect(quote.destinationAmountMinor).toBe("9900000000");

    const payout = await provider.createCryptoToPixPayout({
      amountBrlCents: 1500,
      pixKey: "52998224725",
      pixKeyType: "cpf",
      sourceAsset: "DEPIx",
      idempotencyKey: "live-payout-1",
    });
    expect(payout.payoutId).toBe("wd_9");
    expect(calls.some((call) => call.headers["idempotency-key"] === "live-payout-1")).toBe(true);

    const list = await provider.listRecentPayments({ limit: 20 });
    expect(list.items).toHaveLength(1);
    expect(list.nextCursor).toBe("cursor-2");
  });

  it("maps provider HTTP failures to PROVIDER_ERROR", async () => {
    const fetchImpl: FetchLike = async () => jsonResponse(503, { error: "unavailable" });
    const provider = new LiquixCompatProvider(
      { apiUrl: "https://payments.example.test", apiKey: "k", timeoutMs: 500 },
      fetchImpl,
    );
    await expect(provider.checkPaymentStatus("missing")).rejects.toThrow(/HTTP 503/);
  });
});
