# Migration notes — payment-service extraction

Date: 2026-07-24  
Status: Complete (fourth microservice)

## What was extracted / created

`apps/payment-service/` — payments, invoices, invoice sequences, financial events.

## Responsibilities

- Own `Payment`, `Invoice`, `InvoiceSequence`, `FinancialEvent` in `flowcommerce_payments`
- REST `/api/v1/payments/*` and `/api/v1/invoices/*`
- Publish `payment.succeeded` | `payment.refunded` | `invoice.generated`
- Subscription money snapshot via monolith internal HTTP  
  `POST /api/v1/internal/payments/subscription-snapshot` + `x-internal-api-key`
- UUID refs only (customer/subscription); denormalized customer name/email on payment rows
- Does **not** mutate subscriptions — activation/renewal remains on monolith via `PaymentSucceededListener`

## Database ownership

- Logical database: `flowcommerce_payments`
- No FKs to customer/subscription domain DBs
- Invoice number sequences are local to this service

## Events published

| Event | When |
| --- | --- |
| `payment.succeeded` | Payment recorded as PAID |
| `payment.refunded` | Compensating refund created |
| `invoice.generated` | Invoice created for PAID payment |

## Strangler / monolith

- Clients still call API `:3000/api/v1/payments/*` and `/invoices/*`
- When `PAYMENT_SERVICE_URL` is set → HTTP proxy
- When unset → local Prisma payments (e2e/unit)
- Compose sets URL + `INTERNAL_API_KEY` shared with payment-service
- Monolith keeps `PaymentSucceededListener` until subscription-service extraction
- When strangler is on, monolith consumes RabbitMQ `payment.succeeded` (queue `api.payment-succeeded.subscriptions`) so activation/renewal still runs; consumer is **off** in local mode to avoid double-handling with in-process emit

## Auth

- End-user JWT (shared secret) on payment-service
- Internal snapshot uses `INTERNAL_API_KEY`

## Compose / ops

- Port `3005`
- Payment depends on healthy API (subscription snapshot)
- API does **not** wait on payment (avoids startup cycle)
- CI job + Docker image build

## Rollback

Unset `PAYMENT_SERVICE_URL` on the API (local payments resume).

## Next extraction (do not start until approved)

`customer-service`
