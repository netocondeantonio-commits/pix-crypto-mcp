import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { createPixCryptoServer } from "../src/mcp/server.js";
import { SandboxProvider } from "../src/providers/sandbox.js";
import { PaymentService } from "../src/service.js";
import { VALID_CPF } from "./helpers.js";

async function withClient(
  env: NodeJS.ProcessEnv,
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const config = loadConfig(env);
  const service = new PaymentService(config, new SandboxProvider());
  const server = createPixCryptoServer(service, config);
  const client = new Client({ name: "test-client", version: "0.0.1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

function parseToolText(result: unknown): Record<string, unknown> {
  if (typeof result !== "object" || result === null || !("content" in result)) {
    throw new Error("tool result is missing content");
  }
  const content = (result as { content: unknown }).content;
  if (!Array.isArray(content) || content.length === 0) {
    throw new Error("missing tool text");
  }
  const first = content[0] as { text?: string };
  if (!first.text) {
    throw new Error("missing tool text");
  }
  return JSON.parse(first.text) as Record<string, unknown>;
}

describe("MCP tool registration and execution", () => {
  it("registers the five payment tools", async () => {
    await withClient({ PIX_CRYPTO_MODE: "sandbox" }, async (client) => {
      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      expect(names).toEqual(
        [
          "check_payment_status",
          "create_crypto_to_pix_payout",
          "create_pix_invoice",
          "list_recent_payments",
          "quote_pix_to_crypto",
        ].sort(),
      );
    });
  });

  it("creates a sandbox invoice, quotes, lists, and blocks payouts by default", async () => {
    await withClient({ PIX_CRYPTO_MODE: "sandbox" }, async (client) => {
      const created = await client.callTool({
        name: "create_pix_invoice",
        arguments: { amountBrlCents: 2500, description: "mcp demo" },
      });
      const invoice = parseToolText(created);
      expect(invoice.mode).toBe("sandbox");
      expect(invoice.amountBrlCents).toBe(2500);
      expect(typeof invoice.brCode).toBe("string");
      expect(typeof invoice.chargeId).toBe("string");

      const statusResult = await client.callTool({
        name: "check_payment_status",
        arguments: { chargeId: invoice.chargeId },
      });
      const status = parseToolText(statusResult);
      expect(status.mode).toBe("sandbox");
      expect(status.status).toBe("settled");

      const quoteResult = await client.callTool({
        name: "quote_pix_to_crypto",
        arguments: { amountBrlCents: 2500, asset: "LUSDT" },
      });
      const quote = parseToolText(quoteResult);
      expect(quote.mode).toBe("sandbox");
      expect(quote.asset).toBe("LUSDT");

      const listResult = await client.callTool({
        name: "list_recent_payments",
        arguments: { limit: 10 },
      });
      const list = parseToolText(listResult);
      expect(Array.isArray(list.items)).toBe(true);

      const payoutResult = await client.callTool({
        name: "create_crypto_to_pix_payout",
        arguments: { amountBrlCents: 1000, pixKey: VALID_CPF },
      });
      expect("isError" in payoutResult && payoutResult.isError).toBe(true);
      const payoutError = parseToolText(payoutResult);
      expect(payoutError.code).toBe("READ_ONLY");
    });
  });

  it("rejects floating-point invoice amounts at the tool boundary", async () => {
    await withClient({ PIX_CRYPTO_MODE: "sandbox" }, async (client) => {
      const result = await client.callTool({
        name: "create_pix_invoice",
        arguments: { amountBrlCents: 10.5 },
      });
      expect("isError" in result && result.isError).toBe(true);
    });
  });
});
