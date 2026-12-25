import { PixCryptoError } from "../errors.js";
import { asRecord, defaultFetch, fetchJson, type FetchLike } from "./http.js";

export interface LiquidRpcConfig {
  url: string;
  user?: string;
  password?: string;
  timeoutMs: number;
}

export interface LiquidAddressInfo {
  isValid: boolean;
  isConfidential?: boolean;
  address?: string;
}

export interface LiquidTxInfo {
  txid: string;
  confirmations: number;
  blockhash?: string;
}

const READ_ONLY_METHODS = new Set([
  "getblockchaininfo",
  "getrawtransaction",
  "gettransaction",
  "validateaddress",
]);

export class LiquidRpcClient {
  constructor(
    private readonly config: LiquidRpcConfig,
    private readonly fetchImpl: FetchLike = defaultFetch,
  ) {}

  async validateAddress(address: string): Promise<LiquidAddressInfo> {
    const result = await this.call("validateaddress", [address]);
    const record = asRecord(result);
    if (!record) {
      throw new PixCryptoError("RPC_ERROR", "validateaddress returned an unexpected payload.");
    }
    return {
      isValid: record.isvalid === true,
      ...(typeof record.isconfidential === "boolean"
        ? { isConfidential: record.isconfidential }
        : {}),
      ...(typeof record.address === "string" ? { address: record.address } : {}),
    };
  }

  async getTransaction(txid: string): Promise<LiquidTxInfo> {
    try {
      const raw = await this.call("getrawtransaction", [txid, true]);
      return this.parseTx(txid, raw);
    } catch {
      const walletTx = await this.call("gettransaction", [txid]);
      return this.parseTx(txid, walletTx);
    }
  }

  async getBlockchainInfo(): Promise<Record<string, unknown>> {
    const result = await this.call("getblockchaininfo", []);
    const record = asRecord(result);
    if (!record) {
      throw new PixCryptoError("RPC_ERROR", "getblockchaininfo returned an unexpected payload.");
    }
    return record;
  }

  private parseTx(txid: string, raw: unknown): LiquidTxInfo {
    const record = asRecord(raw);
    if (!record) {
      throw new PixCryptoError("RPC_ERROR", "Transaction lookup returned an unexpected payload.");
    }
    const confirmations =
      typeof record.confirmations === "number" && Number.isInteger(record.confirmations)
        ? record.confirmations
        : 0;
    return {
      txid: typeof record.txid === "string" ? record.txid : txid,
      confirmations,
      ...(typeof record.blockhash === "string" ? { blockhash: record.blockhash } : {}),
    };
  }

  private async call(method: string, params: unknown[]): Promise<unknown> {
    if (!READ_ONLY_METHODS.has(method)) {
      throw new PixCryptoError("RPC_ERROR", `Refusing non-read-only Elements RPC method ${method}.`);
    }
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (this.config.user !== undefined) {
      const token = Buffer.from(
        `${this.config.user}:${this.config.password ?? ""}`,
        "utf8",
      ).toString("base64");
      headers.authorization = `Basic ${token}`;
    }
    const payload = await fetchJson(this.fetchImpl, this.config.url, {
      method: "POST",
      headers,
      timeoutMs: this.config.timeoutMs,
      body: {
        jsonrpc: "1.0",
        id: "pix-crypto-mcp",
        method,
        params,
      },
    });
    const record = asRecord(payload);
    if (!record) {
      throw new PixCryptoError("RPC_ERROR", "Elements RPC returned a non-object payload.");
    }
    if (record.error) {
      throw new PixCryptoError("RPC_ERROR", "Elements RPC returned an error.", {
        error: record.error,
      });
    }
    return record.result;
  }
}
