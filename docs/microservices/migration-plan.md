# Microservices Migration Roadmap

Version: 1.1  
Status: Target structure & extraction order locked  
Related: [target-structure.md](./target-structure.md), [extraction-playbook.md](./extraction-playbook.md)

This plan moves FlowCommerce from the **modular NestJS monolith** (`apps/api`) to the canonical layout in [target-structure.md](./target-structure.md) **without a big-bang rewrite**.

---

## 0. Preconditions (Ops Track — do first)

See [ops-track.md](./ops-track.md).

| Phase | Work | Exit criteria |
| --- | --- | --- |
| **1** | Dockerfiles, compose, `/health` `/ready`, `.env.example` | `docker compose up` + probes green |
| **2** | GitHub Actions lint/test/build/coverage/migrate check | CI green on main |
| **3** | Structured logging, request IDs, metrics hooks | Traceable requests |
| **4** | Redis (dashboard + settings cache) | Cache hit metrics |
| **5** | RabbitMQ + workers + **in-monolith domain events** (PaymentSucceeded seam) | Events publish; payment no longer activates sub in-txn |
| Then | Extract services in documented order | One service per change set |

**Do not extract Notification (or any service) until Phases 1–5 are complete.**

---

## 1. Migration principles

1. **Strangler Fig** via `api-gateway`
2. **One service per extraction** — stop and review ([extraction-playbook.md](./extraction-playbook.md))
3. **Preserve** business logic, tests, docs, validation, RBAC, tenant isolation
4. **Database per service** — no cross-DB access
5. **REST** for sync; **RabbitMQ** for integration events
6. Feature-flagged rollback to monolith routes

---

## 2. Canonical extraction order

```text
Phase 0   Ops Phases 1–5 (infra → CI → obs → Redis → RabbitMQ + domain events)
Phase 1   notification-service
Phase 2   dashboard-service
Phase 3   attendance-service
Phase 4   payment-service
Phase 5   subscription-service
Phase 6   customer-service
Phase 7   auth-service
Phase 8   Retire / shrink apps/api
Phase 9   Kubernetes hardening
```

```text
Notification Service
        ↓
Dashboard Service
        ↓
Attendance Service
        ↓
Payments Service
        ↓
Subscriptions Service
        ↓
Customers Service
        ↓
Identity Service (auth-service)
```

---

## 3. Phase details

### Phase 0 — Foundation

- `infrastructure/docker`, CI, health, logging
- `packages/shared-types|events|auth|utils|config`
- `apps/api-gateway` routes 100% to `apps/api`

### Phase 1 — notification-service

- Greenfield consumer; delivery log DB
- Consumes events as they become available
- Proves broker + worker patterns

### Phase 2 — dashboard-service

- Move dashboard read APIs
- Project from events (and/or initial batch import)
- Redis cache; RBAC parity (STAFF vs finance)

### Phase 3 — attendance-service

- Move attendance write/read models
- Publish `CustomerCheckedIn`, `CustomerCheckedOut`, `AccessDenied`
- Eligibility: HTTP to monolith subscriptions until Phase 5

### Phase 4 — payment-service

**Prerequisite:** Payment no longer mutates subscriptions in-process (outbox → `PaymentSucceeded` consumer in monolith or subscription-service).

- Move payments, invoices, sequences, financial events
- Publish `PaymentSucceeded`, `PaymentRefunded`, `InvoiceGenerated`
- Own PostgreSQL; Gateway routes `/payments/**`, `/invoices/**`
- Migration notes: `docs/microservices/migrations/payment-service.md`

### Phase 5 — subscription-service

- Move subscriptions + membership plans + lifecycle events
- Consume `PaymentSucceeded` for activate/renew
- Publish grant/lifecycle events for attendance + dashboard

### Phase 6 — customer-service

- Move customers
- Delete guard via HTTP to subscription-service

### Phase 7 — auth-service

- Move auth, users, tenants
- JWKS; Gateway switches validation
- Registration saga stays local to auth-service (tenant+owner)

### Phase 8 — Retire monolith

- Remove leftover domain modules from `apps/api` or keep as empty shell
- All `/api/v1` served by microservices behind gateway

---

## 4. AuthN / AuthZ / tenancy (steady state)

| Concern | Approach |
| --- | --- |
| Authentication | JWT from `auth-service`; Gateway validates JWKS |
| Authorization | RBAC in each service; Gateway optional coarse deny |
| Tenant isolation | `tenantId` on every row + event; never trust client tenant headers |

---

## 5. Distributed transactions

- **No 2PC**
- Local ACID + outbox + saga
- Refunds local to `payment-service`; subscriptions unchanged unless explicit cancel
- Renewals: `PaymentSucceeded(purpose=RENEWAL)` → subscription consumer extends dates
- Attendance: local eligibility cache + HTTP fallback

---

## 6. Rollback

```text
EXTRACT_<SERVICE>=monolith|service
```

Flip Gateway upstream back to `apps/api` for that path prefix.

---

## 7. Immediate next actions

1. **Phase 1 (Production Infrastructure)** — in progress / complete when compose + probes documented
2. Phase 2 CI/CD
3. Phase 3 Observability
4. Phase 4 Redis
5. Phase 5 RabbitMQ + in-monolith `PaymentSucceeded` seam
6. Then extract `notification-service` first

---

## 8. Document index

| File | Purpose |
| --- | --- |
| [target-structure.md](./target-structure.md) | Final repo tree |
| [extraction-playbook.md](./extraction-playbook.md) | Per-service prompts + checklist |
| [architecture.md](./architecture.md) | Vision + decisions |
| [service-boundaries.md](./service-boundaries.md) | DDD responsibilities |
| [events.md](./events.md) | Event contracts |
| [api-gateway.md](./api-gateway.md) | Edge + protocols |
| [database-strategy.md](./database-strategy.md) | DB ownership |
| [deployment.md](./deployment.md) | Docker / K8s / CI / observability |
| [migration-plan.md](./migration-plan.md) | This roadmap |
