import type { AppConfig } from "../config.js";
import { PixCryptoError } from "../errors.js";
import { defaultFetch, type FetchLike } from "./http.js";
import { LiquidRpcClient } from "./liquid-rpc.js";
import { LiquixCompatProvider } from "./liquix-compat.js";
import { SandboxProvider } from "./sandbox.js";
import type { PaymentRailProvider } from "./types.js";

export interface ProviderFactoryOptions {
  fetchImpl?: FetchLike;
  now?: () => Date;
}

export function createLiquidRpcClient(
  config: AppConfig,
  fetchImpl: FetchLike = defaultFetch,
): LiquidRpcClient | undefined {
  if (!config.elementsRpcUrl) {
    return undefined;
  }
  return new LiquidRpcClient(
    {
      url: config.elementsRpcUrl,
      timeoutMs: config.httpTimeoutMs,
      ...(config.elementsRpcUser ? { user: config.elementsRpcUser } : {}),
      ...(config.elementsRpcPassword ? { password: config.elementsRpcPassword } : {}),
    },
    fetchImpl,
  );
}

export function createProvider(
  config: AppConfig,
  options: ProviderFactoryOptions = {},
): PaymentRailProvider {
  const fetchImpl = options.fetchImpl ?? defaultFetch;
  if (config.mode === "sandbox") {
    return new SandboxProvider(options.now);
  }
  if (!config.apiUrl || !config.apiKey) {
    throw new PixCryptoError(
      "CONFIG_ERROR",
      "Live mode requires PIX_CRYPTO_API_URL and PIX_CRYPTO_API_KEY.",
    );
  }
  return new LiquixCompatProvider(
    {
      apiUrl: config.apiUrl,
      apiKey: config.apiKey,
      timeoutMs: config.httpTimeoutMs,
    },
    fetchImpl,
    createLiquidRpcClient(config, fetchImpl),
  );
}
