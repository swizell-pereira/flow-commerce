# Service Boundaries (DDD)

Version: 1.1  
Related: [architecture.md](./architecture.md), [target-structure.md](./target-structure.md), [events.md](./events.md), [database-strategy.md](./database-strategy.md)

Canonical service names: `auth-service`, `customer-service`, `subscription-service`, `payment-service`, `attendance-service`, `dashboard-service`, `notification-service`, `api-gateway`.

---

## 1. Bounded context map

```text
┌──────────────── Identity Context ────────────────┐
│  Authentication, users, roles, token revocation  │
└───────────────────────┬──────────────────────────┘
                        │ TenantRegistered / UserCreated
┌──────────────── Tenant Context ──────────────────┐
│  Business profile, timezone, currency, branding  │
└───────────────────────┬──────────────────────────┘
                        │
┌──────────── Customer Context ────┐  ┌── Catalog Context ──┐
│  Member CRM profiles             │  │  Membership plans    │
└─────────────────┬────────────────┘  └──────────┬──────────┘
                  │                              │
                  └──────────┬───────────────────┘
                             ▼
              ┌── Subscription Context ──┐
              │  Membership lifecycle    │
              └────────────┬─────────────┘
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
    ┌─ payment-service ─┐   ┌─ Access ─┐   ┌─ dashboard ─┐
    │ Payments  │   │ Check-in │   │ Dashboards  │
    │ Invoices  │   │ Denial   │   │ Read models │
    └─────┬─────┘   └────┬─────┘   └──────▲──────┘
          │              │                │
          └────── events ┴────────────────┘
                             │
                    ┌─ Notification ─┐
                    │ Email / push   │
                    └────────────────┘
```

### Context relationships

| Upstream | Downstream | Integration style |
| --- | --- | --- |
| Identity | All | JWT validation (JWKS); UserCreated events |
| Tenant | All | TenantSettingsChanged events; timezone in cache |
| Customer | Subscriptions, payment-service, Access, dashboard | CustomerCreated/Updated/Deleted |
| Catalog | Subscriptions, Access, dashboard | PlanCreated/Updated/Archived |
| Subscriptions | payment-service, Access, dashboard, Notification | Status + eligibility facts |
| payment-service | Subscriptions, dashboard, Notification | PaymentSucceeded / Refunded / InvoiceGenerated |
| Access | dashboard, Notification | CheckedIn / AccessDenied |
| dashboard | — | Consumes only |
| Notification | — | Consumes only |

---

## 2. Module → service mapping

| Monolith module | Target service | Extract? | Notes |
| --- | --- | --- | --- |
| Auth + Users + Tenants | **auth-service** | Yes (last) | JWT + JWKS + register |
| Customers | **customer-service** | Yes | CRM |
| Membership Plans | **subscription-service** | Yes | Catalog folded into subscriptions BC |
| Subscriptions | **subscription-service** | Yes | Core lifecycle |
| Payments + Invoices | **payment-service** | Yes | Do **not** split invoices |
| Attendance | **attendance-service** | Yes | Check-in hot path |
| Dashboard | **dashboard-service** | Yes | CQRS read model |
| (future) Notifications | **notification-service** | Yes (first) | Async only |

**Recommendation:** Follow [migration-plan.md](./migration-plan.md) order. One extraction at a time ([extraction-playbook.md](./extraction-playbook.md)).

---

## 3. Proposed microservices

### 3.1 auth-service

**Responsibilities**

- User registration / login
- Password hashing & reset
- JWT access token issuance (and future refresh tokens) + JWKS
- `tokenVersion` revocation
- Staff user CRUD within a tenant
- Role assignment (OWNER, ADMIN, STAFF; future CUSTOMER portal)
- Tenant lifecycle (create, suspend, soft-delete)
- Business profile: name, phone, address, logo, timezone, currency
- Feature flags per tenant (future)

**Public API (via Gateway)**

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Creates tenant + OWNER in one local transaction (preferred) |
| POST | `/api/v1/auth/login` | |
| GET | `/api/v1/auth/me` | |
| GET/POST/PATCH/DELETE | `/api/v1/users...` | As today |
| GET/PATCH | `/api/v1/tenants/me` | Tenant settings |

**Internal API**

- JWKS HTTP endpoint for `api-gateway`
- gRPC/HTTP `GetUser`, `GetTenant` (timezone, currency, isActive)

**Events published**

- `UserCreated`, `UserUpdated`, `UserDeactivated`, `UserPasswordReset`
- `TenantCreated`, `TenantUpdated`, `TenantSuspended`, `TenantSettingsChanged`

**Events consumed**

- None required initially

**Database ownership**

- `users`, `tenants` (single auth DB)

**External dependencies**

- PostgreSQL (auth DB)
- Redis (optional login rate-limit / refresh session / tenant settings cache)
- Secrets Manager (JWT signing keys)
- Object storage (logos) later

---

### 3.2 customer-service

**Responsibilities**

- Customer CRM CRUD
- Soft-delete with uniqueness reclaim
- Search / pagination
- Emergency contacts, medical notes (sensitive)

**Public API**

| Method | Path |
| --- | --- |
| CRUD | `/api/v1/customers` |

**Internal API**

- gRPC `GetCustomer(tenantId, customerId)`
- gRPC `AssertCustomerActive`

**Events published**

- `CustomerCreated`, `CustomerUpdated`, `CustomerDeactivated`, `CustomerDeleted`

**Events consumed**

- `SubscriptionActivated` / `SubscriptionCancelled` (optional: denormalize “hasActiveMembership” flag for list UX)
- Before delete: **sync** call to Subscriptions `HasLiveMembership` (reject if true)

**Database ownership**

- `customers`

**External dependencies**

- PostgreSQL
- subscription-service (delete guard)
- Redis optional for hot customer profiles

---

### 3.3 subscription-service (plans + subscriptions)

**Responsibilities**

- Membership plan CRUD, pricing, freeze rules, visit limits, tax %, display order
- Soft-archive plans
- Create / update memberships
- Freeze / unfreeze / cancel / renew / upgrade / downgrade
- Own **activation** and **date extension** (moved from payments)
- Append-only lifecycle history
- Expiry job (marks EXPIRED, emits event)
- Eligibility projection for attendance (`CustomerAccessGrant`)

**Public API**

| Method | Path |
| --- | --- |
| CRUD | `/api/v1/membership-plans` |
| CRUD + actions | `/api/v1/subscriptions...` (same shapes as monolith) |

**Internal API**

- `GetPlan` / `GetPlanAccessRules`
- `GetActiveGrant(tenantId, customerId)`
- `HasLiveMembership` / `CountLiveByPlan`
- Handlers for `ActivateFromPayment` / `RenewFromPayment`

**Events published**

- `MembershipPlanCreated`, `MembershipPlanUpdated`, `MembershipPlanArchived`
- `SubscriptionCreated`, `SubscriptionActivated`, `SubscriptionFrozen`, `SubscriptionUnfrozen`
- `SubscriptionCancelled`, `SubscriptionRenewed`, `SubscriptionUpgraded`, `SubscriptionDowngraded`
- `SubscriptionExpired`, `CustomerAccessGrantChanged`

**Events consumed**

- `CustomerCreated` / `CustomerDeleted` (validate refs)
- `PaymentSucceeded` (PURCHASE → activate; RENEWAL → extend)
- `PaymentRefunded` — **no status change** (product rule)

**Database ownership**

- `membership_plans`, `subscriptions`, `subscription_lifecycle_events`
- Optional local `access_grants` projection

**External dependencies**

- PostgreSQL (subscription DB)
- customer-service (create-time validation)
- payment-service (optional quote API)
- RabbitMQ consumer for payments
- Scheduler (expiry worker)
- Redis (plan reference cache)

---

### 3.4 payment-service (payments + invoices)

**Responsibilities**

- Record payments (PAID / PENDING / FAILED / VOID)
- Refunds as compensating negative payments
- Invoice generation + per-tenant sequence
- Financial audit log
- **Does not** mutate subscription rows (breaking change vs monolith — intentional)

**Public API**

| Method | Path |
| --- | --- |
| GET/POST | `/api/v1/payments` |
| POST | `/api/v1/payments/{id}/refund` |
| POST | `/api/v1/payments/{id}/void` |
| GET | `/api/v1/invoices` |

**Internal API**

- gRPC `GetPayment(tenantId, paymentId)`
- Idempotency key store for gateway webhooks (future)

**Events published**

- `PaymentCreated`, `PaymentSucceeded`, `PaymentFailed`, `PaymentRefunded`, `PaymentVoided`
- `InvoiceGenerated`

**Events consumed**

- `SubscriptionCreated` (optional: create PENDING payment expectation)
- `CustomerUpdated` (denormalized name on invoice — optional)

**Database ownership**

- `payments`, `invoices`, `invoice_sequences`, `financial_events`

**External dependencies**

- PostgreSQL (billing DB — highest durability)
- subscription-service / customer-service for validation at payment create (gRPC)
- Payment gateway adapters (future)
- RabbitMQ outbox publisher

---

### 3.5 attendance-service (attendance)

**Responsibilities**

- Check-in / check-out
- Denied access audit
- Currently-inside set
- Visit counting against plan rules
- Capacity (`maxActiveMembers`) enforcement

**Public API**

| Method | Path |
| --- | --- |
| POST | `/api/v1/attendance/check-in` |
| POST | `/api/v1/attendance/check-out` |
| GET | `/api/v1/attendance`, `/today`, `/:id` |
| GET | `/api/v1/customers/{id}/attendance` |

**Internal API**

- None critical beyond health

**Events published**

- `CustomerCheckedIn`, `CustomerCheckedOut`, `AccessDenied`

**Events consumed**

- `CustomerAccessGrantChanged` / `SubscriptionActivated|Frozen|Cancelled|Expired` → update local eligibility cache
- `MembershipPlanUpdated` → refresh visit/capacity rules on grant
- `CustomerDeleted` → close open visits / block check-in

**Database ownership**

- `attendances`, `attendance_events`
- Local `eligibility_cache` (customerId → grant snapshot)

**External dependencies**

- PostgreSQL
- Redis (optional currently-inside set per tenant)
- subscription-service gRPC fallback if cache miss
- RabbitMQ

---

### 3.6 dashboard-service (dashboard)

**Responsibilities**

- Materialized KPIs and time-series for dashboard endpoints
- Timezone-aware aggregations (consume TenantSettingsChanged)
- Cache-friendly read APIs (Redis)

**Public API**

| Method | Path | RBAC |
| --- | --- | --- |
| GET | `/api/v1/dashboard/overview` | STAFF+ |
| GET | `/api/v1/dashboard/revenue` | OWNER/ADMIN |
| GET | `/api/v1/dashboard/members` | STAFF+ |
| GET | `/api/v1/dashboard/attendance` | STAFF+ |
| GET | `/api/v1/dashboard/subscriptions` | OWNER/ADMIN |

**Events published**

- None (read model)

**Events consumed**

- Nearly all domain events (see [events.md](./events.md))
- Rebuild/backfill from service export jobs when needed

**Database ownership**

- dashboard PostgreSQL **or** ClickHouse later; start with Postgres projections + Redis cache
- **No** ownership of source domain tables

**External dependencies**

- Event bus
- Redis
- Optional batch sync from services for repair

---

### 3.7 notification-service (future, Sprint 9+)

**Responsibilities**

- Email/SMS/push templates
- Preference management
- Delivery attempts / retries

**Events consumed**

- `CustomerCreated` (welcome)
- `PaymentSucceeded` / `InvoiceGenerated`
- `SubscriptionExpired` / expiring-soon scheduler events
- `AccessDenied` (optional ops alert)

**Database ownership**

- `notification_outbox`, `notification_preferences`, delivery logs

---

## 4. What should **not** become a microservice (yet)

| Idea | Verdict | Why |
| --- | --- | --- |
| Separate invoice-service | No | Same aggregate consistency boundary as Payment |
| Separate “lifecycle-event-service” | No | Events are owned by the writing context |
| Separate search-service | Later | Postgres + OpenSearch only when search load demands |
| Per-gym edge services | No | Multi-tenant SaaS shares services; isolate by `tenantId` |

---

## 5. Anti-corruption & shared kernels

**Allowed shared kernel (versioned packages):**

- `packages/shared-events` — OpenAPI + AsyncAPI + protobuf
- `packages/shared-auth` — JWT claim types, JWKS client
- `packages/shared-utils` — logging/tracing helpers
- `packages/shared-auth` — extract `tenantId` from headers/JWT

**Forbidden shared kernel:**

- Shared Prisma schema across services
- Shared “god” npm package of all DTOs that forces lockstep deploys
- Direct DB reads of another service’s tables

---

## 6. Consistency notes for key flows

### Refunds

Owned entirely by **payment-service**. Emit `PaymentRefunded`. Subscriptions **must not** auto-cancel (current product rule). dashboard subtracts revenue. Notifications may send receipt.

### Renewals

1. Client calls payment-service `POST /payments` with purpose RENEWAL **or** Subscriptions `POST /:id/renew` which creates a payment intent via payment-service.
2. Preferred target: **Subscriptions initiates renew command → payment-service collects → PaymentSucceeded → Subscriptions extends dates.**
3. Until UX changes, Gateway can keep today’s URLs and orchestrate internally.

### Attendance

Access-service uses **local eligibility cache** updated from subscription events. On cache miss / stale, gRPC `GetActiveGrant`. Denied attempts still persist `AccessDenied` for audit even when rules fail.
