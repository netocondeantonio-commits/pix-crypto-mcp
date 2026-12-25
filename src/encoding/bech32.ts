const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;
const BLECH32_CONST = 1n;
const BLECH32M_CONST = 0x455972a3350f7a1n;

export type ChecksumEncoding = "bech32" | "bech32m" | "blech32" | "blech32m";

export interface DecodedAddress {
  hrp: string;
  data: number[];
  encoding: ChecksumEncoding;
}

function charsetIndex(char: string): number {
  return CHARSET.indexOf(char);
}

function hasMixedCase(value: string): boolean {
  return value.toLowerCase() !== value && value.toUpperCase() !== value;
}

function expandHrp(hrp: string): number[] {
  const high: number[] = [];
  const low: number[] = [];
  for (const char of hrp) {
    const code = char.charCodeAt(0);
    high.push(code >> 5);
    low.push(code & 31);
  }
  return [...high, 0, ...low];
}

function bech32Polymod(values: number[]): number {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const value of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) {
      if ((top >> i) & 1) {
        chk ^= generators[i] ?? 0;
      }
    }
  }
  return chk;
}

function blech32Polymod(values: number[]): bigint {
  const generators = [
    0x7d52fba40bd886n,
    0x5e8dbf1a03950cn,
    0x1c3a3c74072a18n,
    0x385d72fa0e5139n,
    0x7093e5a608865bn,
  ];
  let chk = 1n;
  for (const value of values) {
    const top = chk >> 55n;
    chk = ((chk & 0x7fffffffffffffn) << 5n) ^ BigInt(value);
    for (let i = 0; i < 5; i += 1) {
      if ((top >> BigInt(i)) & 1n) {
        chk ^= generators[i] ?? 0n;
      }
    }
  }
  return chk;
}

function decodeCommon(address: string, checksumLength: number, maxLength: number): {
  hrp: string;
  values: number[];
} | null {
  if (address.length < 8 || address.length > maxLength || hasMixedCase(address)) {
    return null;
  }
  for (const char of address) {
    const code = char.charCodeAt(0);
    if (code < 33 || code > 126) {
      return null;
    }
  }
  const lowered = address.toLowerCase();
  const separator = lowered.lastIndexOf("1");
  if (separator < 1 || separator + checksumLength + 1 > lowered.length) {
    return null;
  }
  const hrp = lowered.slice(0, separator);
  const values: number[] = [];
  for (const char of lowered.slice(separator + 1)) {
    const index = charsetIndex(char);
    if (index === -1) {
      return null;
    }
    values.push(index);
  }
  return { hrp, values };
}

export function decodeBech32(address: string): DecodedAddress | null {
  const decoded = decodeCommon(address, 6, 90);
  if (!decoded) {
    return null;
  }
  const checksum = bech32Polymod([...expandHrp(decoded.hrp), ...decoded.values]);
  let encoding: ChecksumEncoding | null = null;
  if (checksum === BECH32_CONST) {
    encoding = "bech32";
  } else if (checksum === BECH32M_CONST) {
    encoding = "bech32m";
  }
  if (!encoding) {
    return null;
  }
  return { hrp: decoded.hrp, data: decoded.values.slice(0, -6), encoding };
}

export function decodeBlech32(address: string): DecodedAddress | null {
  const decoded = decodeCommon(address, 12, 1000);
  if (!decoded) {
    return null;
  }
  const checksum = blech32Polymod([...expandHrp(decoded.hrp), ...decoded.values]);
  let encoding: ChecksumEncoding | null = null;
  if (checksum === BLECH32_CONST) {
    encoding = "blech32";
  } else if (checksum === BLECH32M_CONST) {
    encoding = "blech32m";
  }
  if (!encoding) {
    return null;
  }
  return { hrp: decoded.hrp, data: decoded.values.slice(0, -12), encoding };
}

export function convertBits(
  data: number[],
  fromBits: number,
  toBits: number,
  pad: boolean,
): number[] | null {
  let acc = 0;
  let bits = 0;
  const result: number[] = [];
  const maxValue = (1 << toBits) - 1;
  const maxAcc = (1 << (fromBits + toBits - 1)) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits !== 0) {
      return null;
    }
    acc = ((acc << fromBits) | value) & maxAcc;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      result.push((acc >> bits) & maxValue);
    }
  }
  if (pad) {
    if (bits > 0) {
      result.push((acc << (toBits - bits)) & maxValue);
    }
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxValue) !== 0) {
    return null;
  }
  return result;
}

export function encodeBech32(hrp: string, data: number[], encoding: "bech32" | "bech32m"): string {
  const constant = encoding === "bech32" ? BECH32_CONST : BECH32M_CONST;
  const values = [...expandHrp(hrp), ...data, 0, 0, 0, 0, 0, 0];
  const polymod = bech32Polymod(values) ^ constant;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    checksum.push((polymod >> (5 * (5 - i))) & 31);
  }
  return `${hrp}1${[...data, ...checksum].map((value) => CHARSET[value] ?? "").join("")}`;
}

export function encodeBlech32(
  hrp: string,
  data: number[],
  encoding: "blech32" | "blech32m",
): string {
  const constant = encoding === "blech32" ? BLECH32_CONST : BLECH32M_CONST;
  const zeros = Array.from({ length: 12 }, () => 0);
  const polymod = blech32Polymod([...expandHrp(hrp), ...data, ...zeros]) ^ constant;
  const checksum: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    checksum.push(Number((polymod >> BigInt(5 * (11 - i))) & 31n));
  }
  return `${hrp}1${[...data, ...checksum].map((value) => CHARSET[value] ?? "").join("")}`;
}
