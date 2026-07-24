# Migration notes — notification-service extraction

Date: 2026-07-23  
Status: Complete (first microservice)

## What was extracted / created

Greenfield service (Sprint 9 notifications were not yet a monolith module). Created:

`apps/notification-service/`

## Responsibilities

- Consume RabbitMQ domain events from exchange `flowcommerce.events`
- Persist tenant-scoped notification delivery logs
- Stub “send” (mark `SENT`) until SMTP/provider wiring
- Read API for ops: `GET /api/v1/notifications?tenantId=` + `x-internal-api-key`

## Database ownership

- Logical database: `flowcommerce_notifications` (same Postgres instance, separate DB)
- Models: `Notification`, `NotificationPreference`
- **No other service may connect to this database**

## Events consumed

| Event | Template key |
| --- | --- |
| `payment.succeeded` | `payment_succeeded` |
| `payment.refunded` | `payment_refunded` |
| `invoice.generated` | `invoice_generated` |
| `subscription.activated` | `subscription_activated` |

Queue: `notification-service.events`  
Idempotency: unique `(tenantId, sourceEventId, templateKey)`

## Events published

None required in v1 (optional `notification.dispatched` later).

## Compose / ops

- Service added to `infrastructure/docker/docker-compose.yml`
- Postgres init script creates `flowcommerce_notifications` on fresh volumes
- Port `3002`
- CI job + Docker image build in `.github/workflows/ci.yml`

## Auth note

REST uses `INTERNAL_API_KEY` until `auth-service` exists. Consumers authenticate via broker membership, not end-user JWT.

## Rollback

Remove/stop `notification-service` container. Monolith continues publishing events; messages accumulate in the queue until the consumer returns.

## Next extraction (do not start until approved)

`payment-service`
