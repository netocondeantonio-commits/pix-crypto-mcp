import { createHash } from "node:crypto";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function sha256(data: Buffer): Buffer {
  return createHash("sha256").update(data).digest();
}

export function decodeBase58(value: string): Buffer | null {
  if (value.length === 0) {
    return null;
  }
  let zeros = 0;
  while (zeros < value.length && value[zeros] === "1") {
    zeros += 1;
  }
  const bytes: number[] = [];
  for (const char of value) {
    const digit = ALPHABET.indexOf(char);
    if (digit < 0) {
      return null;
    }
    let carry = digit;
    for (let i = 0; i < bytes.length; i += 1) {
      const current = (bytes[i] ?? 0) * 58 + carry;
      bytes[i] = current & 0xff;
      carry = current >> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const decoded = Buffer.alloc(zeros + bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    decoded[zeros + i] = bytes[bytes.length - 1 - i] ?? 0;
  }
  return decoded;
}

export function decodeBase58Check(value: string): Buffer | null {
  const decoded = decodeBase58(value);
  if (!decoded || decoded.length < 5) {
    return null;
  }
  const payload = decoded.subarray(0, decoded.length - 4);
  const checksum = decoded.subarray(decoded.length - 4);
  const expected = sha256(sha256(payload)).subarray(0, 4);
  if (!checksum.equals(expected)) {
    return null;
  }
  return payload;
}

export function encodeBase58Check(payload: Buffer): string {
  const checksum = sha256(sha256(payload)).subarray(0, 4);
  const bytes = Buffer.concat([payload, checksum]);
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) {
    zeros += 1;
  }
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i += 1) {
      const current = (digits[i] ?? 0) * 256 + carry;
      digits[i] = current % 58;
      carry = Math.floor(current / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let encoded = "1".repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    encoded += ALPHABET[digits[i] ?? 0] ?? "";
  }
  return encoded;
}
