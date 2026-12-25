import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { SandboxProvider } from "../src/providers/sandbox.js";
import { assertPayoutsAllowed, assertWithinPaymentLimit } from "../src/safety/guards.js";
import { fingerprintPayload, IdempotencyStore } from "../src/safety/idempotency.js";
import { PaymentService } from "../src/service.js";
import { VALID_CPF } from "./helpers.js";

describe("idempotency store", () => {
  it("replays the same key and rejects a conflicting payload", () => {
    const store = new IdempotencyStore();
    const first = store.remember("invoice", "key-12345", fingerprintPayload({ a: 1 }), { id: "one" });
    const replay = store.remember("invoice", "key-12345", fingerprintPayload({ a: 1 }), { id: "two" });
    expect(replay).toEqual(first);
    expect(() =>
      store.remember("invoice", "key-12345", fingerprintPayload({ a: 2 }), { id: "three" }),
    ).toThrow(/different request payload/);
  });
});

describe("safety guards", () => {
  it("blocks payouts in read-only mode and amounts over the cap", () => {
    const config = loadConfig({ PIX_CRYPTO_MODE: "sandbox", READ_ONLY: "true" });
    expect(() => assertPayoutsAllowed(config)).toThrow(/READ_ONLY=true/);
    expect(() => assertWithinPaymentLimit(config, config.maxPaymentBrlCents + 1)).toThrow(
      /MAX_PAYMENT_BRL_CENTS/,
    );
  });
});

describe("PaymentService guardrails", () => {
  it("replays invoice creation for the same idempotency key", async () => {
    const config = loadConfig({ PIX_CRYPTO_MODE: "sandbox", READ_ONLY: "false" });
    const service = new PaymentService(config, new SandboxProvider());
    const first = await service.createPixInvoice({
      amountBrlCents: 2500,
      idempotencyKey: "invoice-key-1",
    });
    const second = await service.createPixInvoice({
      amountBrlCents: 2500,
      idempotencyKey: "invoice-key-1",
    });
    expect(second.chargeId).toBe(first.chargeId);
    expect(first.mode).toBe("sandbox");
    expect(first.brCode.length).toBeGreaterThan(20);
  });

  it("refuses payouts while READ_ONLY is true", async () => {
    const config = loadConfig({ PIX_CRYPTO_MODE: "sandbox" });
    const service = new PaymentService(config, new SandboxProvider());
    await expect(
      service.createCryptoToPixPayout({
        amountBrlCents: 1000,
        pixKey: VALID_CPF,
      }),
    ).rejects.toThrow(/READ_ONLY=true/);
  });

  it("creates a sandbox payout when READ_ONLY is false", async () => {
    const config = loadConfig({
      PIX_CRYPTO_MODE: "sandbox",
      READ_ONLY: "false",
      MAX_PAYMENT_BRL_CENTS: "5000",
    });
    const service = new PaymentService(config, new SandboxProvider());
    const payout = await service.createCryptoToPixPayout({
      amountBrlCents: 1500,
      pixKey: VALID_CPF,
      idempotencyKey: "payout-key-1",
    });
    expect(payout.mode).toBe("sandbox");
    expect(payout.sandboxWarning).toMatch(/SANDBOX MODE/);
    const replay = await service.createCryptoToPixPayout({
      amountBrlCents: 1500,
      pixKey: VALID_CPF,
      idempotencyKey: "payout-key-1",
    });
    expect(replay.payoutId).toBe(payout.payoutId);
  });
});
