import { PixCryptoError } from "../errors.js";

export interface IdempotencyRecord<T> {
  fingerprint: string;
  result: T;
  createdAtMs: number;
}

export class IdempotencyStore {
  private readonly records = new Map<string, IdempotencyRecord<unknown>>();

  constructor(private readonly ttlMs = 24 * 60 * 60 * 1000) {}

  remember<T>(scope: string, key: string, fingerprint: string, result: T, nowMs = Date.now()): T {
    this.evictExpired(nowMs);
    const mapKey = `${scope}:${key}`;
    const existing = this.records.get(mapKey);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new PixCryptoError(
          "IDEMPOTENCY_CONFLICT",
          "Idempotency key was reused with a different request payload.",
          { idempotencyKey: key, scope },
        );
      }
      return existing.result as T;
    }
    this.records.set(mapKey, { fingerprint, result, createdAtMs: nowMs });
    return result;
  }

  lookup<T>(scope: string, key: string, fingerprint: string, nowMs = Date.now()): T | undefined {
    this.evictExpired(nowMs);
    const existing = this.records.get(`${scope}:${key}`);
    if (!existing) {
      return undefined;
    }
    if (existing.fingerprint !== fingerprint) {
      throw new PixCryptoError(
        "IDEMPOTENCY_CONFLICT",
        "Idempotency key was reused with a different request payload.",
        { idempotencyKey: key, scope },
      );
    }
    return existing.result as T;
  }

  private evictExpired(nowMs: number): void {
    for (const [key, record] of this.records) {
      if (nowMs - record.createdAtMs > this.ttlMs) {
        this.records.delete(key);
      }
    }
  }
}

export function fingerprintPayload(payload: unknown): string {
  return JSON.stringify(payload);
}
