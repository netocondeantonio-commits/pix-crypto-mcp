import { describe, expect, it } from "vitest";
import { loadConfig, toPublicConfig } from "../src/config.js";

describe("config", () => {
  it("defaults to live mode, read-only payouts, and a cent cap", () => {
    const config = loadConfig({
      PIX_CRYPTO_API_URL: "https://payments.example.test",
      PIX_CRYPTO_API_KEY: "test-key",
    });
    expect(config.mode).toBe("live");
    expect(config.readOnly).toBe(true);
    expect(config.maxPaymentBrlCents).toBe(100_000);
    expect(toPublicConfig(config).liveApiConfigured).toBe(true);
  });

  it("enables sandbox only when PIX_CRYPTO_MODE is exactly sandbox", () => {
    const sandbox = loadConfig({ PIX_CRYPTO_MODE: "sandbox" });
    expect(sandbox.mode).toBe("sandbox");
    expect(() => loadConfig({ PIX_CRYPTO_MODE: "SANDBOX" })).toThrow(/sandbox/);
    expect(() => loadConfig({})).toThrow(/PIX_CRYPTO_API_URL/);
  });

  it("never exposes secrets in the public config", () => {
    const config = loadConfig({
      PIX_CRYPTO_MODE: "live",
      PIX_CRYPTO_API_URL: "https://payments.example.test/",
      PIX_CRYPTO_API_KEY: "super-secret",
      ELEMENTS_RPC_URL: "http://127.0.0.1:7041",
      ELEMENTS_RPC_PASSWORD: "rpc-secret",
    });
    const published = JSON.stringify(toPublicConfig(config));
    expect(published).not.toContain("super-secret");
    expect(published).not.toContain("rpc-secret");
    expect(config.apiUrl).toBe("https://payments.example.test");
  });
});
