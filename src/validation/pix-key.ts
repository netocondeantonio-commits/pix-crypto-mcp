import { PixCryptoError } from "../errors.js";

export type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "evp";

export interface ParsedPixKey {
  type: PixKeyType;
  value: string;
  normalized: string;
}

const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const EVP_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE_PATTERN = /^\+55[1-9][0-9](?:9[0-9]{8}|[2-9][0-9]{7})$/;

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function allSameDigits(value: string): boolean {
  return /^(\d)\1+$/.test(value);
}

export function isValidCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || allSameDigits(digits)) {
    return false;
  }
  const nums = digits.split("").map((digit) => Number(digit));
  const check = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += (nums[i] ?? 0) * (length + 1 - i);
    }
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };
  return check(9) === nums[9] && check(10) === nums[10];
}

function cnpjCharValue(char: string): number {
  return char.charCodeAt(0) - 48;
}

function cnpjCheckDigit(chars: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i += 1) {
    sum += cnpjCharValue(chars[i] ?? "0") * (weights[i] ?? 0);
  }
  const mod = sum % 11;
  return mod < 2 ? 0 : 11 - mod;
}

export function isValidCnpj(value: string): boolean {
  const normalized = value.replace(/[./-]/g, "").toUpperCase();
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(normalized)) {
    return false;
  }
  if (/^([0-9A-Z])\1+$/.test(normalized)) {
    return false;
  }
  const first = cnpjCheckDigit(normalized, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = cnpjCheckDigit(normalized, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first === Number(normalized[12]) && second === Number(normalized[13]);
}

export function normalizePhoneKey(value: string): string | null {
  const trimmed = value.trim();
  if (PHONE_PATTERN.test(trimmed)) {
    return trimmed;
  }
  // Tax-id punctuation (CPF/CNPJ masks) must not be reinterpreted as a phone key.
  if (/[./-]/.test(trimmed) && !trimmed.startsWith("+")) {
    return null;
  }
  const digits = onlyDigits(trimmed);
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    const e164 = `+${digits}`;
    return PHONE_PATTERN.test(e164) ? e164 : null;
  }
  if (digits.length === 10 || digits.length === 11) {
    const e164 = `+55${digits}`;
    return PHONE_PATTERN.test(e164) ? e164 : null;
  }
  return null;
}

export function parsePixKey(raw: string, expectedType?: PixKeyType): ParsedPixKey {
  const value = raw.trim();
  if (value.length === 0) {
    throw new PixCryptoError("VALIDATION_ERROR", "Pix key must not be empty.");
  }

  const candidates: ParsedPixKey[] = [];

  if (isValidCpf(value)) {
    candidates.push({ type: "cpf", value, normalized: onlyDigits(value) });
  }
  if (isValidCnpj(value)) {
    candidates.push({
      type: "cnpj",
      value,
      normalized: value.replace(/[./-]/g, "").toUpperCase(),
    });
  }
  if (EMAIL_PATTERN.test(value) && value.length <= 77) {
    candidates.push({ type: "email", value, normalized: value.toLowerCase() });
  }
  const phone = normalizePhoneKey(value);
  if (phone) {
    candidates.push({ type: "phone", value, normalized: phone });
  }
  if (EVP_PATTERN.test(value)) {
    candidates.push({ type: "evp", value, normalized: value.toLowerCase() });
  }

  const matched = expectedType
    ? candidates.filter((candidate) => candidate.type === expectedType)
    : candidates;

  if (matched.length === 1 && matched[0]) {
    return matched[0];
  }
  if (matched.length > 1) {
    throw new PixCryptoError(
      "VALIDATION_ERROR",
      "Pix key is ambiguous; pass pixKeyType explicitly.",
      { value },
    );
  }
  throw new PixCryptoError(
    "VALIDATION_ERROR",
    expectedType
      ? `Invalid Pix ${expectedType} key.`
      : "Invalid Pix key. Expected CPF, CNPJ, email, phone (+55...), or EVP UUID.",
    { value, expectedType },
  );
}
