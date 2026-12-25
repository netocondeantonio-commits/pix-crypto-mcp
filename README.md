# pix-crypto-mcp

Open-source [Model Context Protocol](https://modelcontextprotocol.io) server that gives AI agents native instant-payment rails between Brazilian **Pix** and **Bitcoin / Liquid Network** assets (DePix, L-USDT, L-BTC) plus other stablecoin quotes.

Agents can create a Pix invoice, watch settlement, quote BRL against Liquid assets, and — only when you explicitly allow it — request a crypto-to-Pix payout. Money is always integer cents. Secrets stay in the environment.

## Why Pix + Bitcoin/Liquid rails matter for AI commerce

Pix settled Brazil around a 24/7 instant-payment rail: a QR or copy-paste code, confirmation in seconds, and no card network in the middle. Autonomous agents that buy APIs, data, compute, or real-world goods in Brazil need that rail if they are going to pay like a local business.

Bitcoin and the Liquid Network sit on the other side of the same problem. Agents that already hold BTC, L-BTC, or dollar stablecoins cannot spend those balances at a Brazilian merchant without a bridge. DePix (a BRL-referenced Liquid asset) and L-USDT are the practical hop: Pix in, Liquid settlement out, or the reverse for payouts.

`pix-crypto-mcp` is the MCP surface for that hop. A Claude, Cursor, or Grok session can:

1. Quote Pix BRL against DePix / L-USDT / BTC with a fee breakdown.
2. Issue a Pix BR Code for a customer or counterparty to pay.
3. Poll settlement and, when configured, confirm the Liquid transaction.
4. Request a guarded payout back to a Pix key.

The server does **not** custody keys. Live mode talks to a REST backend you operate or subscribe to. Sandbox mode never moves real money.

## Install

```bash
npx pix-crypto-mcp
```

Or from a clone:

```bash
npm install
npm run build
node dist/cli.js
```

Requires Node.js 20+.

## Quickstart: sandbox demo

Sandbox is **opt-in**. It is enabled only when `PIX_CRYPTO_MODE=sandbox`. Every sandbox response includes `"mode": "sandbox"` and a warning that no real value moves.

```bash
PIX_CRYPTO_MODE=sandbox npx pix-crypto-mcp
```

### Claude Desktop

`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pix-crypto": {
      "command": "npx",
      "args": ["-y", "pix-crypto-mcp"],
      "env": {
        "PIX_CRYPTO_MODE": "sandbox"
      }
    }
  }
}
```

### Cursor

`.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "pix-crypto": {
      "command": "npx",
      "args": ["-y", "pix-crypto-mcp"],
      "env": {
        "PIX_CRYPTO_MODE": "sandbox"
      }
    }
  }
}
```

### Grok

Add a local MCP server with command `npx`, args `-y pix-crypto-mcp`, and env `PIX_CRYPTO_MODE=sandbox`. For live use, also set `PIX_CRYPTO_API_URL` and `PIX_CRYPTO_API_KEY`.

## Live mode

```bash
export PIX_CRYPTO_MODE=live
export PIX_CRYPTO_API_URL=https://payments.example
export PIX_CRYPTO_API_KEY=...
export READ_ONLY=true
export MAX_PAYMENT_BRL_CENTS=100000
npx pix-crypto-mcp
```

Live mode requires the URL and key. There is no hardcoded provider host. The REST adapter expects the contract in [docs/REST.md](docs/REST.md).

Optional read-only Elements / Liquid RPC:

```bash
export ELEMENTS_RPC_URL=http://127.0.0.1:7041
export ELEMENTS_RPC_USER=...
export ELEMENTS_RPC_PASSWORD=...
```

When set, the server can validate addresses and attach confirmation counts to settlement TXIDs. It only calls read methods (`validateaddress`, `getrawtransaction`, `gettransaction`, `getblockchaininfo`).

## Safety defaults

| Control | Default | Effect |
| --- | --- | --- |
| `READ_ONLY` | `true` | `create_crypto_to_pix_payout` is rejected |
| `MAX_PAYMENT_BRL_CENTS` | `100000` (R$ 1,000.00) | Caps invoices and payouts |
| Idempotency keys | generated if omitted | Replays return the original charge/payout |
| Amounts | integer cents | Floats such as `10.50` are rejected |
| Sandbox | off unless `PIX_CRYPTO_MODE=sandbox` | Demo rail cannot be inferred from missing credentials |

Pix keys are checked as CPF, CNPJ (including the alphanumeric format), email, `+55` phone, or EVP UUID. Settlement addresses must be Liquid (`lq1…` confidential or `ex1…`) or Bitcoin.

## MCP tools

| Tool | Purpose |
| --- | --- |
| `create_pix_invoice` | Create a Pix charge. Returns BR Code copy-paste, charge ID, expiration, amount in BRL cents |
| `check_payment_status` | Status, paid timestamp, settlement TXID when settled |
| `quote_pix_to_crypto` | Pix BRL ↔ DePix / L-USDT / L-BTC / BTC with fee breakdown |
| `create_crypto_to_pix_payout` | Guarded by `READ_ONLY=false` and `MAX_PAYMENT_BRL_CENTS` |
| `list_recent_payments` | Paginated audit summary |

## Library usage

```ts
import { createRuntime } from "pix-crypto-mcp";

const { server } = createRuntime({
  PIX_CRYPTO_MODE: "sandbox",
});
```

`PaymentRailProvider`, `SandboxProvider`, `LiquixCompatProvider`, and `LiquidRpcClient` are exported for custom hosts.

## Configuration

Copy [`.env.example`](.env.example). The CLI loads `.env` if present and never overrides variables already set in the environment.

## Development

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
```

## License

MIT. See [LICENSE](LICENSE).

This software can initiate payment instructions against a backend you configure. You are responsible for custody, KYC/AML, consumer protection, and Brazilian payment rules that apply to your deployment.
