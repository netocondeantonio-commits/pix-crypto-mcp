import { describe, expect, it } from "vitest";
import { SandboxProvider } from "../src/providers/sandbox.js";
import { VALID_EMAIL } from "./helpers.js";

describe("SandboxProvider", () => {
  it("tags every response as sandbox and settles invoices on status check", async () => {
    const provider = new SandboxProvider();
    const invoice = await provider.createPixInvoice({
      amountBrlCents: 1990,
      expiresInSeconds: 900,
      idempotencyKey: "sandbox-invoice",
      description: "demo",
    });
    expect(invoice.mode).toBe("sandbox");
    expect(invoice.status).toBe("pending");
    expect(invoice.sandboxWarning).toMatch(/no real Pix/);

    const status = await provider.checkPaymentStatus(invoice.chargeId);
    expect(status.status).toBe("settled");
    expect(status.settlementTxid).toMatch(/^sandbox-settle-/);
    expect(status.mode).toBe("sandbox");
  });

  it("quotes with integer minor units and lists payments", async () => {
    const provider = new SandboxProvider();
    const quote = await provider.quotePixToCrypto({
      amountBrlCents: 10_000,
      asset: "DEPIx",
      direction: "pix_to_crypto",
    });
    expect(quote.mode).toBe("sandbox");
    expect(quote.fees.providerFeeBrlCents).toBe(100);
    expect(quote.destinationAmountMinor).toMatch(/^[0-9]+$/);
    expect(quote.fees.netAmountBrlCents).toBe(9900);

    await provider.createCryptoToPixPayout({
      amountBrlCents: 1200,
      pixKey: VALID_EMAIL,
      pixKeyType: "email",
      sourceAsset: "DEPIx",
      idempotencyKey: "sandbox-payout",
    });
    const page = await provider.listRecentPayments({ limit: 10 });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((item) => item.mode === "sandbox")).toBe(true);
  });
});
