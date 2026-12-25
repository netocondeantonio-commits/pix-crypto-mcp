import { describe, expect, it } from "vitest";
import { isWellFormedBrCode, buildPixBrCode, crc16Ccitt } from "../src/brcode.js";
import { parsePixKey, isValidCnpj, isValidCpf } from "../src/validation/pix-key.js";
import {
  parseBitcoinAddress,
  parseLiquidAddress,
  parseSettlementAddress,
} from "../src/validation/addresses.js";
import {
  createPayoutSchema,
  createPixInvoiceSchema,
  quotePixToCryptoSchema,
} from "../src/validation/schemas.js";
import {
  VALID_CNPJ,
  VALID_CPF,
  VALID_EMAIL,
  VALID_EVP,
  VALID_PHONE,
  makeBitcoinP2pkh,
  makeBitcoinP2wpkh,
  makeLiquidConfidential,
  makeLiquidUnconfidential,
} from "./helpers.js";

describe("Pix key validation", () => {
  it("accepts CPF, CNPJ, email, phone, and EVP keys", () => {
    expect(isValidCpf(VALID_CPF)).toBe(true);
    expect(isValidCnpj(VALID_CNPJ)).toBe(true);
    expect(parsePixKey(VALID_CPF).type).toBe("cpf");
    expect(parsePixKey(VALID_CNPJ).normalized).toBe("04252011000110");
    expect(parsePixKey(VALID_EMAIL).normalized).toBe(VALID_EMAIL);
    expect(parsePixKey(VALID_PHONE).type).toBe("phone");
    expect(parsePixKey("11987654321", "phone").normalized).toBe(VALID_PHONE);
    expect(() => parsePixKey("52998224725")).toThrow(/ambiguous/);
    expect(parsePixKey("52998224725", "cpf").type).toBe("cpf");
    expect(parsePixKey(VALID_EVP).type).toBe("evp");
  });

  it("rejects invalid checksums and empty keys", () => {
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-26")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(() => parsePixKey("not-a-key")).toThrow(/Invalid Pix key/);
    expect(() => parsePixKey("")).toThrow(/empty/);
  });
});

describe("address validation", () => {
  it("accepts generated Bitcoin and Liquid addresses", () => {
    const btc = makeBitcoinP2wpkh();
    const legacy = makeBitcoinP2pkh();
    const lq = makeLiquidConfidential();
    const ex = makeLiquidUnconfidential();
    expect(parseBitcoinAddress(btc)?.kind).toBe("bitcoin");
    expect(parseBitcoinAddress(legacy)?.kind).toBe("bitcoin");
    expect(parseLiquidAddress(lq)?.confidential).toBe(true);
    expect(parseLiquidAddress(ex)?.kind).toBe("liquid-unconfidential");
    expect(parseSettlementAddress(lq).kind).toBe("liquid-confidential");
  });

  it("rejects truncated or mixed-case garbage", () => {
    expect(parseLiquidAddress("lq1qqshort")).toBeNull();
    expect(parseBitcoinAddress("bc1invalid")).toBeNull();
    expect(() => parseSettlementAddress("not-an-address")).toThrow(/Invalid settlement address/);
  });
});

describe("Zod money and tool schemas", () => {
  it("rejects floating-point reais and non-positive cents", () => {
    expect(createPixInvoiceSchema.safeParse({ amountBrlCents: 10.5 }).success).toBe(false);
    expect(createPixInvoiceSchema.safeParse({ amountBrlCents: 0 }).success).toBe(false);
    expect(createPixInvoiceSchema.safeParse({ amountBrlCents: -100 }).success).toBe(false);
    expect(createPixInvoiceSchema.safeParse({ amountBrlCents: 1000 }).success).toBe(true);
  });

  it("validates payout Pix keys and quote assets", () => {
    expect(
      createPayoutSchema.safeParse({
        amountBrlCents: 1500,
        pixKey: VALID_CPF,
      }).success,
    ).toBe(true);
    expect(
      createPayoutSchema.safeParse({
        amountBrlCents: 1500,
        pixKey: "bad",
      }).success,
    ).toBe(false);
    expect(
      quotePixToCryptoSchema.safeParse({
        amountBrlCents: 2500,
        asset: "DEPIx",
      }).success,
    ).toBe(true);
    expect(
      quotePixToCryptoSchema.safeParse({
        amountBrlCents: 2500,
        asset: "DOGE",
      }).success,
    ).toBe(false);
  });
});

describe("Pix BR Code", () => {
  it("builds a CRC-valid copy-paste payload from integer cents", () => {
    const brCode = buildPixBrCode({
      pixKey: "sandbox@pix-crypto-mcp.invalid",
      merchantName: "SANDBOX NOT REAL",
      merchantCity: "SAO PAULO",
      amountBrlCents: 1234,
      txid: "SBXINV123",
    });
    expect(brCode).toContain("540512.34");
    expect(isWellFormedBrCode(brCode)).toBe(true);
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });
});
