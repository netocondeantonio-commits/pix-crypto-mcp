import { PixCryptoError } from "../errors.js";

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string> | undefined;
    body?: string | undefined;
    signal?: AbortSignal | undefined;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}>;

export const defaultFetch: FetchLike = async (input, init) => {
  const requestInit: RequestInit = {};
  if (init?.method !== undefined) {
    requestInit.method = init.method;
  }
  if (init?.headers !== undefined) {
    requestInit.headers = init.headers;
  }
  if (init?.body !== undefined) {
    requestInit.body = init.body;
  }
  if (init?.signal !== undefined) {
    requestInit.signal = init.signal;
  }
  return fetch(input, requestInit);
};

export async function fetchJson(
  fetchImpl: FetchLike,
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs: number;
  },
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: init.method ?? "GET",
      headers: init.headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    const text = await response.text();
    let parsed: unknown = undefined;
    if (text !== "") {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        throw new PixCryptoError("PROVIDER_ERROR", `Provider returned non-JSON (HTTP ${response.status}).`, {
          status: response.status,
        });
      }
    }
    if (!response.ok) {
      throw new PixCryptoError("PROVIDER_ERROR", `Provider HTTP ${response.status}.`, {
        status: response.status,
        body: parsed,
      });
    }
    return parsed;
  } catch (error) {
    if (error instanceof PixCryptoError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new PixCryptoError("PROVIDER_ERROR", "Provider request timed out.");
    }
    const message = error instanceof Error ? error.message : "Provider request failed";
    throw new PixCryptoError("PROVIDER_ERROR", message);
  } finally {
    clearTimeout(timer);
  }
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function unwrapProviderPayload(value: unknown): Record<string, unknown> {
  const record = asRecord(value);
  if (!record) {
    throw new PixCryptoError("PROVIDER_ERROR", "Provider response was not an object.");
  }
  const nested = asRecord(record.response) ?? asRecord(record.data);
  return nested ?? record;
}

export function readString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value;
    }
  }
  return undefined;
}

export function readNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === "string" && /^-?[0-9]+$/.test(value)) {
      return Number(value);
    }
  }
  return undefined;
}
