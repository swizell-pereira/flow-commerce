# Migration notes — subscription-service extraction

Date: 2026-07-24  
Status: Complete (fifth microservice)

## What was extracted / created

`apps/subscription-service/` — membership plans, subscriptions, lifecycle events, payment activation.

## Responsibilities

- Own `MembershipPlan`, `Subscription`, `SubscriptionLifecycleEvent` in `flowcommerce_subscriptions`
- REST `/api/v1/subscriptions/*` and `/api/v1/membership-plans/*`
- Publish `subscription.activated`, `subscription.status_changed`, `membership_plan.upserted`
- Consume `payment.succeeded` (activate PENDING / renew dates) — owns activation formerly on monolith
- Customer identity via monolith `POST /api/v1/internal/subscriptions/customer-snapshot`
- Internal APIs: `snapshot`, `grant`, `has-live`, `count-by-plan` (`x-internal-api-key`)
- UUID refs only; denormalized customer name/email on subscription rows

## Database ownership

- Logical database: `flowcommerce_subscriptions`
- No FKs to customer/tenant domain DBs
- Local FK: Subscription → MembershipPlan

## Events

| Direction | Event | When |
| --- | --- | --- |
| Publish | `subscription.activated` | After payment-driven activate/renew |
| Publish | `subscription.status_changed` | Create / freeze / unfreeze / cancel |
| Publish | `membership_plan.upserted` | Plan create / update / soft-delete |
| Consume | `payment.succeeded` | Queue `subscription-service.payment-succeeded` |

## Strangler / monolith

- Clients still call API `:3000/api/v1/subscriptions/*` and `/membership-plans/*`
- When `SUBSCRIPTION_SERVICE_URL` is set → HTTP proxy
- When unset → local Prisma (e2e/unit)
- Compose sets URL + `INTERNAL_API_KEY`
- When strangler on: monolith skips in-process + RabbitMQ `PaymentSucceeded` handling (subscription-service owns it)
- Payment snapshot / attendance grant / customer delete-guard dual-mode via remote client

## Auth

- End-user JWT (shared secret)
- Internal APIs use `INTERNAL_API_KEY`

## Compose / ops

- Port `3006`
- Depends on healthy API (customer snapshot)
- API does **not** wait on subscription-service (avoids startup cycle)
- CI job + Docker image build

## Rollback

Unset `SUBSCRIPTION_SERVICE_URL` on the API (local subscriptions resume; re-enable monolith payment activation paths).

## Next extraction (do not start until approved)

`auth-service`
