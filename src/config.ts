import { PixCryptoError } from "./errors.js";

export type RuntimeMode = "sandbox" | "live";

export interface AppConfig {
  mode: RuntimeMode;
  apiUrl: string | undefined;
  apiKey: string | undefined;
  readOnly: boolean;
  maxPaymentBrlCents: number;
  httpTimeoutMs: number;
  defaultExpirySeconds: number;
  elementsRpcUrl: string | undefined;
  elementsRpcUser: string | undefined;
  elementsRpcPassword: string | undefined;
}

export interface PublicConfig {
  mode: RuntimeMode;
  readOnly: boolean;
  maxPaymentBrlCents: number;
  httpTimeoutMs: number;
  defaultExpirySeconds: number;
  liveApiConfigured: boolean;
  elementsRpcConfigured: boolean;
}

const DEFAULT_MAX_PAYMENT_BRL_CENTS = 100_000;
const DEFAULT_HTTP_TIMEOUT_MS = 15_000;
const DEFAULT_EXPIRY_SECONDS = 900;

function readEnv(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = env[key];
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) {
    return defaultValue;
  }
  const normalized = value.toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }
  throw new PixCryptoError("CONFIG_ERROR", `Invalid boolean value: ${value}`);
}

function parsePositiveInt(value: string | undefined, fallback: number, field: string): number {
  if (value === undefined) {
    return fallback;
  }
  if (!/^[0-9]+$/.test(value)) {
    throw new PixCryptoError("CONFIG_ERROR", `${field} must be a positive integer.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new PixCryptoError("CONFIG_ERROR", `${field} must be a positive safe integer.`);
  }
  return parsed;
}

function parseMode(value: string | undefined): RuntimeMode {
  if (value === undefined) {
    return "live";
  }
  if (value === "sandbox") {
    return "sandbox";
  }
  if (value === "live") {
    return "live";
  }
  throw new PixCryptoError(
    "CONFIG_ERROR",
    'PIX_CRYPTO_MODE must be "sandbox" or "live". Sandbox is never inferred.',
  );
}

function parseApiUrl(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new PixCryptoError("CONFIG_ERROR", "PIX_CRYPTO_API_URL must be an absolute URL.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new PixCryptoError("CONFIG_ERROR", "PIX_CRYPTO_API_URL must use http or https.");
  }
  return value.replace(/\/+$/, "");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const mode = parseMode(readEnv(env, "PIX_CRYPTO_MODE"));
  const apiUrl = parseApiUrl(readEnv(env, "PIX_CRYPTO_API_URL"));
  const apiKey = readEnv(env, "PIX_CRYPTO_API_KEY");
  if (mode === "live" && (!apiUrl || !apiKey)) {
    throw new PixCryptoError(
      "CONFIG_ERROR",
      "Live mode requires PIX_CRYPTO_API_URL and PIX_CRYPTO_API_KEY. Set PIX_CRYPTO_MODE=sandbox for the in-memory demo rail.",
    );
  }
  return {
    mode,
    apiUrl,
    apiKey,
    readOnly: parseBoolean(readEnv(env, "READ_ONLY"), true),
    maxPaymentBrlCents: parsePositiveInt(
      readEnv(env, "MAX_PAYMENT_BRL_CENTS"),
      DEFAULT_MAX_PAYMENT_BRL_CENTS,
      "MAX_PAYMENT_BRL_CENTS",
    ),
    httpTimeoutMs: parsePositiveInt(
      readEnv(env, "PIX_CRYPTO_HTTP_TIMEOUT_MS"),
      DEFAULT_HTTP_TIMEOUT_MS,
      "PIX_CRYPTO_HTTP_TIMEOUT_MS",
    ),
    defaultExpirySeconds: parsePositiveInt(
      readEnv(env, "PIX_CRYPTO_DEFAULT_EXPIRY_SECONDS"),
      DEFAULT_EXPIRY_SECONDS,
      "PIX_CRYPTO_DEFAULT_EXPIRY_SECONDS",
    ),
    elementsRpcUrl: parseApiUrl(readEnv(env, "ELEMENTS_RPC_URL")),
    elementsRpcUser: readEnv(env, "ELEMENTS_RPC_USER"),
    elementsRpcPassword: readEnv(env, "ELEMENTS_RPC_PASSWORD"),
  };
}

export function toPublicConfig(config: AppConfig): PublicConfig {
  return {
    mode: config.mode,
    readOnly: config.readOnly,
    maxPaymentBrlCents: config.maxPaymentBrlCents,
    httpTimeoutMs: config.httpTimeoutMs,
    defaultExpirySeconds: config.defaultExpirySeconds,
    liveApiConfigured: Boolean(config.apiUrl && config.apiKey),
    elementsRpcConfigured: Boolean(config.elementsRpcUrl),
  };
}
