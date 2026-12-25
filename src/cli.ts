#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadDotEnv } from "./dotenv.js";
import { isPixCryptoError } from "./errors.js";
import { logError, logInfo } from "./logger.js";
import { createRuntime } from "./runtime.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

function printHelp(): void {
  logInfo(`${SERVER_NAME} ${SERVER_VERSION}

Usage:
  pix-crypto-mcp              Start the MCP server on stdio
  pix-crypto-mcp --help       Show this help
  pix-crypto-mcp --version    Print the version

Environment:
  PIX_CRYPTO_MODE=sandbox     Enable the in-memory demo rail (never inferred)
  PIX_CRYPTO_API_URL          Live REST base URL
  PIX_CRYPTO_API_KEY          Live REST API key
  READ_ONLY=true              Block payouts (default)
  MAX_PAYMENT_BRL_CENTS       Single-payment cap in integer cents
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return;
  }
  if (argv.includes("--version") || argv.includes("-v")) {
    logInfo(SERVER_VERSION);
    return;
  }

  loadDotEnv();
  const runtime = createRuntime();
  const transport = new StdioServerTransport();
  await runtime.server.connect(transport);
  logInfo(
    `${SERVER_NAME} ${SERVER_VERSION} running on stdio (mode=${runtime.config.mode}, readOnly=${String(runtime.config.readOnly)})`,
  );
}

main().catch((error: unknown) => {
  if (isPixCryptoError(error)) {
    logError(`${error.code}: ${error.message}`);
  } else if (error instanceof Error) {
    logError(error.message);
  } else {
    logError("Failed to start pix-crypto-mcp");
  }
  process.exitCode = 1;
});
