import { encodeBase58Check } from "../src/encoding/base58.js";
import { convertBits, encodeBech32, encodeBlech32 } from "../src/encoding/bech32.js";

export function makeBitcoinP2wpkh(): string {
  const program = Array.from({ length: 20 }, (_, i) => i + 1);
  const data = [0, ...(convertBits(program, 8, 5, true) ?? [])];
  return encodeBech32("bc", data, "bech32");
}

export function makeBitcoinP2pkh(): string {
  const payload = Buffer.alloc(21);
  payload[0] = 0x00;
  for (let i = 1; i < 21; i += 1) {
    payload[i] = i;
  }
  return encodeBase58Check(payload);
}

export function makeLiquidConfidential(): string {
  const blinding = Array.from({ length: 33 }, (_, i) => (i === 0 ? 2 : i));
  const program = Array.from({ length: 20 }, (_, i) => 20 - i);
  const payload = [...blinding, ...program];
  const data = [0, ...(convertBits(payload, 8, 5, true) ?? [])];
  return encodeBlech32("lq", data, "blech32");
}

export function makeLiquidUnconfidential(): string {
  const program = Array.from({ length: 20 }, (_, i) => i + 3);
  const data = [0, ...(convertBits(program, 8, 5, true) ?? [])];
  return encodeBech32("ex", data, "bech32");
}

export const VALID_CPF = "529.982.247-25";
export const VALID_CNPJ = "04.252.011/0001-10";
export const VALID_EVP = "123e4567-e89b-12d3-a456-426614174000";
export const VALID_EMAIL = "payments@example.com";
export const VALID_PHONE = "+5511987654321";
