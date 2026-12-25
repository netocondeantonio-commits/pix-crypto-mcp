# Liquix-compatible REST contract

`LiquixCompatProvider` talks to any backend that implements this contract. The MCP server never ships a default host. Set:

```bash
PIX_CRYPTO_API_URL=https://payments.example
PIX_CRYPTO_API_KEY=...
```

All requests send:

- `Authorization: Bearer $PIX_CRYPTO_API_KEY`
- `Accept: application/json`
- `Idempotency-Key` on invoice and payout creation

Amounts are **integer BRL cents**. `1000` means R$ 10,00.

Responses may be bare objects or wrapped as `{ "response": { ... } }` / `{ "data": { ... } }`. Field names may be `snake_case` or the camelCase aliases listed below.

## `POST /v1/invoices`

Create a Pix charge.

```json
{
  "amount_brl_cents": 2500,
  "expires_in_seconds": 900,
  "description": "optional",
  "settlement_address": "lq1...",
  "payer_tax_id": "optional CPF/CNPJ"
}
```

Required response fields:

| Canonical | Aliases |
| --- | --- |
| `id` | `charge_id`, `chargeId`, `deposit_id` |
| `qr_copy_paste` | `br_code`, `brCode`, `qrCopyPaste`, `pix_copy_paste` |
| `amount_brl_cents` | `amountBrlCents`, `amountInCents`, `amount_in_cents` |
| `status` | Pix/DePix status string |
| `expires_at` | `expiresAt` |

## `GET /v1/invoices/{id}`

Return status. When settled, include `settlement_txid` / `blockchain_tx_id` / `txid` and `paid_at`.

Recognized statuses include `pending`, `under_review`, `approved`, `paid`, `depix_sent`, `settled`, `expired`, `failed`, `refunded`, `canceled`.

## `POST /v1/quotes`

```json
{
  "amount_brl_cents": 10000,
  "asset": "DEPIx",
  "direction": "pix_to_crypto"
}
```

`asset` is one of `DEPIx`, `LUSDT`, `LBTC`, `BTC`. `direction` is `pix_to_crypto` or `crypto_to_pix`.

Required response fields: `destination_amount_minor` (integer string), `rate`, and a fee object with `provider_fee_brl_cents`, `network_fee_brl_cents`, `gross_amount_brl_cents`, `net_amount_brl_cents`.

## `POST /v1/payouts`

```json
{
  "amount_brl_cents": 1500,
  "pix_key": "52998224725",
  "pix_key_type": "cpf",
  "source_asset": "DEPIx",
  "beneficiary_tax_id": "optional"
}
```

Required response field: `id` / `payout_id` / `withdrawalId`.

## `GET /v1/payments?limit=20&cursor=`

```json
{
  "items": [
    {
      "id": "inv_123",
      "kind": "invoice",
      "status": "settled",
      "amount_brl_cents": 2500,
      "created_at": "2026-12-25T14:00:00.000Z"
    }
  ],
  "next_cursor": "optional"
}
```

The adapter is intentionally generic. Map a vendor-specific DePix API onto this contract with a thin gateway if the vendor paths differ.
