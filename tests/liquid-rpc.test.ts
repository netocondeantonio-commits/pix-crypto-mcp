import { describe, expect, it } from "vitest";
import type { FetchLike } from "../src/providers/http.js";
import { LiquidRpcClient } from "../src/providers/liquid-rpc.js";
import { makeLiquidConfidential } from "./helpers.js";

describe("LiquidRpcClient", () => {
  it("validates addresses and reads confirmations with mocked JSON-RPC", async () => {
    const methods: string[] = [];
    const fetchImpl: FetchLike = async (_url, init) => {
      const body = JSON.parse(init?.body ?? "{}") as { method: string; params: unknown[] };
      methods.push(body.method);
      if (body.method === "validateaddress") {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            JSON.stringify({
              result: { isvalid: true, isconfidential: true, address: body.params[0] },
              error: null,
              id: "pix-crypto-mcp",
            }),
        };
      }
      if (body.method === "getrawtransaction") {
        return {
          ok: true,
          status: 200,
          json: async () => ({}),
          text: async () =>
            JSON.stringify({
              result: { txid: "deadbeef", confirmations: 3, blockhash: "block" },
              error: null,
              id: "pix-crypto-mcp",
            }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () => JSON.stringify({ result: null, error: { message: "unknown" } }),
      };
    };

    const client = new LiquidRpcClient(
      { url: "http://127.0.0.1:7041", user: "rpc", password: "rpc", timeoutMs: 500 },
      fetchImpl,
    );
    const address = makeLiquidConfidential();
    const info = await client.validateAddress(address);
    expect(info.isValid).toBe(true);
    expect(info.isConfidential).toBe(true);
    const tx = await client.getTransaction("deadbeef");
    expect(tx.confirmations).toBe(3);
    expect(methods).toEqual(["validateaddress", "getrawtransaction"]);
  });
});
