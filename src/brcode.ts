import { PixCryptoError } from "./errors.js";
import { assertPositiveCents, type BrlCents } from "./money.js";

function tlv(id: string, value: string): string {
  if (id.length !== 2) {
    throw new PixCryptoError("VALIDATION_ERROR", "EMV field id must be two digits.");
  }
  if (value.length > 99) {
    throw new PixCryptoError("VALIDATION_ERROR", "EMV field value exceeds 99 characters.");
  }
  return `${id}${value.length.toString().padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE used by Pix BR Codes (poly 0x1021, init 0xFFFF). */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface BrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amountBrlCents: BrlCents;
  txid: string;
  description?: string;
}

export function buildPixBrCode(input: BrCodeInput): string {
  assertPositiveCents(input.amountBrlCents);
  const merchantName = input.merchantName.slice(0, 25);
  const merchantCity = input.merchantCity.slice(0, 15);
  const txid = input.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const gui = tlv("00", "br.gov.bcb.pix") + tlv("01", input.pixKey);
  const additional = tlv("05", txid);
  const reais = Math.trunc(input.amountBrlCents / 100);
  const remainder = input.amountBrlCents % 100;
  const amount = `${reais.toString()}.${remainder.toString().padStart(2, "0")}`;
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("26", gui) +
    tlv("52", "0000") +
    tlv("53", "986") +
    tlv("54", amount) +
    tlv("58", "BR") +
    tlv("59", merchantName) +
    tlv("60", merchantCity) +
    tlv("62", additional) +
    "6304";
  return `${body}${crc16Ccitt(body)}`;
}

export function isWellFormedBrCode(payload: string): boolean {
  if (payload.length < 20 || !payload.includes("br.gov.bcb.pix") || !payload.includes("6304")) {
    return false;
  }
  const marker = payload.lastIndexOf("6304");
  if (marker < 0 || marker + 8 !== payload.length) {
    return false;
  }
  const body = payload.slice(0, marker + 4);
  const crc = payload.slice(marker + 4);
  return crc16Ccitt(body) === crc.toUpperCase();
}
