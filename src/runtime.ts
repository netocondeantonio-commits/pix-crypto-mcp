import type { AppConfig } from "./config.js";
import { loadConfig } from "./config.js";
import { createPixCryptoServer } from "./mcp/server.js";
import { createLiquidRpcClient, createProvider, type ProviderFactoryOptions } from "./providers/factory.js";
import { defaultFetch } from "./providers/http.js";
import { PaymentService } from "./service.js";

export interface Runtime {
  config: AppConfig;
  service: PaymentService;
  server: ReturnType<typeof createPixCryptoServer>;
}

export function createRuntime(
  env: NodeJS.ProcessEnv = process.env,
  options: ProviderFactoryOptions = {},
): Runtime {
  const config = loadConfig(env);
  const provider = createProvider(config, options);
  const liquidRpc = createLiquidRpcClient(config, options.fetchImpl ?? defaultFetch);
  const service = new PaymentService(config, provider, undefined, liquidRpc);
  const server = createPixCryptoServer(service, config);
  return { config, service, server };
}
