# customer-service

FlowCommerce microservice owning the **Customer** aggregate (CRM CRUD, search,
soft-delete with uniqueness reclaim). Extracted from
`apps/api/src/modules/customers/**` per
[`docs/microservices/service-boundaries.md`](../../docs/microservices/service-boundaries.md#32-customer-service).

## Responsibilities

- Customer CRUD, search, and pagination (`/api/v1/customers`)
- Soft-delete with email uniqueness reclaim (`uniqueSafeDeletedValue`)
- Delete guard: rejects soft-delete while the customer has a live
  (`PENDING`/`ACTIVE`/`FROZEN`) subscription
- Publishes `customer.created` and `customer.status_changed` domain events
- Internal snapshot API for downstream services (subscription-service,
  payment-service, attendance-service, the monolith)

This service does **not** own subscriptions, payments, or attendance — see
"Delete guard" below for how it validates against subscription-service.

## Environment variables

See [`.env.example`](./.env.example).

| Variable | Required | Notes |
| --- | --- | --- |
| `PORT` | No (default `3007`) | |
| `DATABASE_URL` | Yes | Dedicated `flowcommerce_customers` database |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | Yes / No | Shared secret with the monolith (stateless validation) |
| `RABBITMQ_URL` | No | Domain event publishing; skipped when unset |
| `SUBSCRIPTION_SERVICE_URL` | No (recommended) | Preferred base URL for the delete guard |
| `MONOLITH_API_URL` | No | Fallback base URL for the delete guard (see caveat below) |
| `INTERNAL_API_KEY` | Yes | Shared key for `x-internal-api-key`, both inbound (guarding `/internal/**`) and outbound (calling subscription-service) |

## Delete guard (`SubscriptionClient`)

Before soft-deleting a customer, `CustomerValidationService.assertCanSoftDelete`
calls `SubscriptionClient.hasLive(tenantId, customerId)`:

1. If `SUBSCRIPTION_SERVICE_URL` is set, it calls subscription-service directly:
   `POST {SUBSCRIPTION_SERVICE_URL}/api/v1/internal/subscriptions/has-live`
   with header `x-internal-api-key` and body `{ tenantId, customerId }`. This
   is the real, already-implemented contract
   (`apps/subscription-service/src/subscriptions/controllers/subscriptions-internal.controller.ts`).
2. If `SUBSCRIPTION_SERVICE_URL` is unset, it falls back to the same path on
   `MONOLITH_API_URL`. **Caveat:** as of this writing the monolith does not
   expose `/api/v1/internal/subscriptions/has-live` on itself — its own
   `CustomerValidationService.assertCanSoftDelete` checks its local
   `Subscription` table in-process instead of over HTTP. This fallback is
   forward-compatible (it will start working automatically if that route is
   ever added to the monolith) but **should not be relied on today**.
3. If neither variable is set, the check is skipped (fail-open, with a logged
   warning) so the service remains usable in isolation/dev. Configure
   `SUBSCRIPTION_SERVICE_URL` in every real environment to enforce the guard.

On successful lookup, a `true` result raises the same error code the monolith
uses: `CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS` (400).

## REST API

Same surface and RBAC as the monolith's `customers` module:

| Method | Path | Roles |
| --- | --- | --- |
| GET | `/api/v1/customers` | OWNER, ADMIN, STAFF |
| GET | `/api/v1/customers/:id` | OWNER, ADMIN, STAFF |
| POST | `/api/v1/customers` | OWNER, ADMIN, STAFF |
| PATCH | `/api/v1/customers/:id` | OWNER, ADMIN, STAFF |
| DELETE | `/api/v1/customers/:id` | OWNER, ADMIN |

## Internal API

Guarded by `InternalApiKeyGuard` (`x-internal-api-key` header), excluded from
Swagger, never exposed to end users:

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/internal/customers/snapshot` | `{ tenantId, customerId }` → `{ data: { id, status, firstName, lastName, email } }`. 404 if missing/deleted. Matches the `CustomerSnapshot` contract already consumed by `apps/subscription-service/src/customer/customer.client.ts`. |
| POST | `/api/v1/internal/customers/assert-active` | `{ tenantId, customerId }` → `{ data: { id, active: true } }`, or 404/400 if missing or not `ACTIVE`. |

## Domain events published

| Event | Payload | Trigger |
| --- | --- | --- |
| `customer.created` | `{ customerId, status, createdAt }` | On create |
| `customer.status_changed` | `{ customerId, previousStatus, status }` | On update when `status` changes |

These match `DOMAIN_EVENTS.CUSTOMER_CREATED` / `CUSTOMER_STATUS_CHANGED` and
the payloads published by
`apps/api/src/modules/customers/services/customers.service.ts`.

## Database

Prisma model `Customer` mirrors the monolith's model exactly, minus the
`Tenant` foreign key (kept as an opaque `tenantId` UUID per the
[database-strategy](../../docs/microservices/database-strategy.md) — every
microservice owns its own PostgreSQL database and cross-service references
are UUIDs, not foreign keys).

## Local development

```bash
cp .env.example .env
npm install
npx prisma migrate deploy
npm run start:dev
```

## Tests

```bash
npm run lint
npm test
npm run build
```
