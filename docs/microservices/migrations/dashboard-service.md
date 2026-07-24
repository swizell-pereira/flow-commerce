# Migration notes — dashboard-service extraction

Date: 2026-07-24  
Status: Complete (second microservice)

## What was extracted / created

`apps/dashboard-service/` — analytics read models owned by a dedicated Nest app.

## Responsibilities

- Consume RabbitMQ domain events from exchange `flowcommerce.events`
- Project into analytics tables (`PaymentFact`, `AttendanceFact`, counters, etc.)
- Serve REST `/api/v1/dashboard/*` with JWT + RBAC (STAFF ops vs OWNER/ADMIN finance)
- Redis cache for overview + timezone (optional `REDIS_URL`)
- Do **not** write to domain databases

## Database ownership

- Logical database: `flowcommerce_dashboard`
- **No other service may connect to this database**

## Events consumed

| Event | Projection effect |
| --- | --- |
| `tenant.updated` | Tenant timezone |
| `customer.created` / `customer.status_changed` | Customer facts + counters |
| `membership_plan.upserted` | Plan facts + counters |
| `subscription.activated` / `subscription.status_changed` | Subscription facts + lifecycle |
| `payment.succeeded` / `payment.refunded` | Payment facts (revenue) |
| `attendance.checked_in` / `checked_out` / `denied` | Attendance facts + inside count |
| `invoice.generated` | Reserved (paid path; outstanding drafts TBD) |

Queue: `dashboard-service.events`  
Idempotency: `ProcessedEvent.eventId`

## Strangler / monolith

- Clients still call API `:3000/api/v1/dashboard/*`
- When `DASHBOARD_SERVICE_URL` is set, monolith proxies with the caller’s `Authorization` header
- When unset (local e2e/unit), monolith uses legacy Prisma analytics (dual-mode)

Compose sets `DASHBOARD_SERVICE_URL=http://dashboard-service:3003`.

## Auth note

Dashboard-service validates JWT with shared `JWT_SECRET` (stateless claims). Full user/`tokenVersion` checks remain on the monolith until `auth-service`.

## Backfill

Historical KPIs are empty until events flow or a one-time backfill script loads facts from the monolith DB. Run after cutover if needed.

## Compose / ops

- Port `3003`
- Postgres init creates `flowcommerce_dashboard`
- CI job + Docker image build
- Apply migrations: `npx prisma migrate deploy` in `apps/dashboard-service`

## Rollback

Unset `DASHBOARD_SERVICE_URL` on the API (falls back to local analytics) and/or stop the dashboard-service container.

## Next extraction (do not start until approved)

`payment-service` (attendance-service complete — see [attendance-service.md](./attendance-service.md))
