# Notification Service

Independent NestJS microservice that consumes domain events and records delivery intents.

## Run locally

```bash
cp .env.example .env
# ensure Postgres DB flowcommerce_notifications exists
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

- Health: `GET /health`, `GET /ready`
- Docs: `GET /docs`
- List: `GET /api/v1/notifications?tenantId=...` with header `x-internal-api-key`

## Consumed events

| Routing key | Template |
| --- | --- |
| `payment.succeeded` | payment_succeeded |
| `payment.refunded` | payment_refunded |
| `invoice.generated` | invoice_generated |
| `subscription.activated` | subscription_activated |

Queue: `notification-service.events`  
Exchange: `flowcommerce.events` (topic)

## Ownership

PostgreSQL database `flowcommerce_notifications` — no other service may access it.
