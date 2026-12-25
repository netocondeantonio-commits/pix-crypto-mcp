import { decodeBase58Check } from "../encoding/base58.js";
import { convertBits, decodeBech32, decodeBlech32 } from "../encoding/bech32.js";
import { PixCryptoError } from "../errors.js";

export type AddressKind =
  | "bitcoin"
  | "liquid-unconfidential"
  | "liquid-confidential"
  | "liquid-or-bitcoin";

export interface ParsedAddress {
  address: string;
  kind: AddressKind;
  network: "bitcoin-mainnet" | "bitcoin-testnet" | "liquid" | "liquid-testnet" | "elements-regtest";
  confidential: boolean;
}

const BITCOIN_BASE58_VERSIONS = new Set([0x00, 0x05, 0x6f, 0xc4]);
const LIQUID_UNCONFIDENTIAL_HRP = new Set(["ex", "tex", "ert"]);
const LIQUID_CONFIDENTIAL_HRP = new Set(["lq", "tlq", "el"]);
const BITCOIN_BECH32_HRP = new Set(["bc", "tb"]);

function witnessProgramOk(version: number, program: number[], encoding: string): boolean {
  if (version < 0 || version > 16) {
    return false;
  }
  if (version === 0) {
    if (encoding !== "bech32" && encoding !== "blech32") {
      return false;
    }
    return program.length === 20 || program.length === 32;
  }
  if (encoding !== "bech32m" && encoding !== "blech32m") {
    return false;
  }
  return program.length >= 2 && program.length <= 40;
}

function parseSegwit(address: string, hrps: Set<string>): { version: number; program: number[] } | null {
  const decoded = decodeBech32(address);
  if (!decoded || !hrps.has(decoded.hrp) || decoded.data.length === 0) {
    return null;
  }
  const version = decoded.data[0] ?? -1;
  const program = convertBits(decoded.data.slice(1), 5, 8, false);
  if (!program || !witnessProgramOk(version, program, decoded.encoding)) {
    return null;
  }
  return { version, program };
}

function parseConfidential(address: string): ParsedAddress | null {
  const decoded = decodeBlech32(address);
  if (!decoded || !LIQUID_CONFIDENTIAL_HRP.has(decoded.hrp) || decoded.data.length === 0) {
    return null;
  }
  const version = decoded.data[0] ?? -1;
  const payload = convertBits(decoded.data.slice(1), 5, 8, false);
  if (!payload || payload.length < 34) {
    return null;
  }
  const program = payload.slice(33);
  if (!witnessProgramOk(version, program, decoded.encoding)) {
    return null;
  }
  const network =
    decoded.hrp === "lq" ? "liquid" : decoded.hrp === "tlq" ? "liquid-testnet" : "elements-regtest";
  return {
    address: address.toLowerCase(),
    kind: "liquid-confidential",
    network,
    confidential: true,
  };
}

export function parseBitcoinAddress(address: string): ParsedAddress | null {
  const trimmed = address.trim();
  const payload = decodeBase58Check(trimmed);
  if (payload && payload.length === 21 && BITCOIN_BASE58_VERSIONS.has(payload[0] ?? -1)) {
    const version = payload[0] ?? 0;
    const network = version === 0x00 || version === 0x05 ? "bitcoin-mainnet" : "bitcoin-testnet";
    return { address: trimmed, kind: "bitcoin", network, confidential: false };
  }
  const segwit = parseSegwit(trimmed, BITCOIN_BECH32_HRP);
  if (!segwit) {
    return null;
  }
  const decoded = decodeBech32(trimmed);
  return {
    address: trimmed.toLowerCase(),
    kind: "bitcoin",
    network: decoded?.hrp === "tb" ? "bitcoin-testnet" : "bitcoin-mainnet",
    confidential: false,
  };
}

export function parseLiquidAddress(address: string): ParsedAddress | null {
  const trimmed = address.trim();
  const confidential = parseConfidential(trimmed);
  if (confidential) {
    return confidential;
  }
  const unconfidential = parseSegwit(trimmed, LIQUID_UNCONFIDENTIAL_HRP);
  if (!unconfidential) {
    return null;
  }
  const decoded = decodeBech32(trimmed);
  const hrp = decoded?.hrp ?? "";
  const network = hrp === "ex" ? "liquid" : hrp === "tex" ? "liquid-testnet" : "elements-regtest";
  return {
    address: trimmed.toLowerCase(),
    kind: "liquid-unconfidential",
    network,
    confidential: false,
  };
}

export function parseSettlementAddress(address: string): ParsedAddress {
  const liquid = parseLiquidAddress(address);
  if (liquid) {
    return liquid;
  }
  const bitcoin = parseBitcoinAddress(address);
  if (bitcoin) {
    return bitcoin;
  }
  throw new PixCryptoError(
    "VALIDATION_ERROR",
    "Invalid settlement address. Expected a Liquid lq1/ex1 address or a Bitcoin address.",
    { address },
  );
}

export function assertLiquidAddress(address: string): ParsedAddress {
  const parsed = parseLiquidAddress(address);
  if (!parsed) {
    throw new PixCryptoError(
      "VALIDATION_ERROR",
      "Invalid Liquid address. Confidential addresses start with lq1; unconfidential addresses start with ex1.",
      { address },
    );
  }
  return parsed;
}
