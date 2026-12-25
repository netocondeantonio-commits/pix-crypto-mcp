# Contributing

Thanks for helping improve `pix-crypto-mcp`.

## Development

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
```

Use Node.js 20 or newer. The package is ESM-only and TypeScript `strict`.

## Ground rules

- Never commit API keys, RPC passwords, Pix keys that belong to a real person, or wallet seeds.
- Keep money in integer cents / integer minor units. Do not introduce floating-point reais.
- Sandbox mode must stay opt-in (`PIX_CRYPTO_MODE=sandbox`) and every sandbox payload must keep `mode: "sandbox"`.
- Payouts stay behind `READ_ONLY=true` by default.
- New provider adapters should implement `PaymentRailProvider` and ship mocked HTTP tests.
- Log to stderr only. stdout is the MCP JSON-RPC channel.

## Pull requests

1. Fork and create a branch.
2. Add or update tests for the change.
3. Run lint, typecheck, tests, and build.
4. Describe the user-facing behavior in the pull request.

## Security

If you find a vulnerability that could move funds, leak credentials, or bypass read-only / limit checks, report it privately to the maintainers instead of opening a public issue.
