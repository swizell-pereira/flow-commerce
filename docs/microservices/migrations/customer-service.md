# Migration notes — customer-service extraction

Date: 2026-07-24  
Status: Complete (sixth microservice)

## What was extracted / created

`apps/customer-service/` — customer CRM CRUD, soft-delete, search.

## Responsibilities

- Own `Customer` in `flowcommerce_customers`
- REST `/api/v1/customers/*`
- Publish `customer.created` | `customer.status_changed`
- Soft-delete guard via subscription-service `has-live` (fallback monolith)
- Internal `POST /api/v1/internal/customers/snapshot` (+ `assert-active`)
- UUID `tenantId` only (no Tenant FK)

## Database ownership

- Logical database: `flowcommerce_customers`
- Uniqueness reclaim on soft-delete (`uniqueSafeDeletedValue`)

## Events published

| Event | When |
| --- | --- |
| `customer.created` | Customer created |
| `customer.status_changed` | Status field updated |

## Strangler / monolith

- Clients still call API `:3000/api/v1/customers/*`
- When `CUSTOMER_SERVICE_URL` is set → HTTP proxy
- When unset → local Prisma (e2e/unit)
- Monolith `internal/subscriptions/customer-snapshot` dual-mode (proxies to customer-service)
- Attendance eligibility + local subscription create validate customers via remote snapshot when strangler on
- subscription-service prefers `CUSTOMER_SERVICE_URL` for snapshots; falls back to monolith

## Compose / ops

- Port `3007`
- Depends on healthy API (delete-guard fallback); prefers `SUBSCRIPTION_SERVICE_URL` for has-live
- API does **not** wait on customer-service (avoids startup cycle)
- CI job + Docker image (already present)

## Rollback

Unset `CUSTOMER_SERVICE_URL` on the API (and optionally on subscription-service).

## Next extraction (do not start until approved)

Done — `auth-service` extracted. Next roadmap item: frontend split.
