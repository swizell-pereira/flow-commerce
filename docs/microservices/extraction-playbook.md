# Extraction Playbook

Version: 1.1  
Related: [target-structure.md](./target-structure.md), [migration-plan.md](./migration-plan.md)

Use this playbook for **every** module extraction. Extract **one** service per change set. Stop and wait for approval before starting the next.

---

## Canonical extraction order

1. `notification-service`
2. `dashboard-service`
3. `attendance-service`
4. `payment-service`
5. `subscription-service`
6. `customer-service`
7. `auth-service`

`api-gateway` is a prerequisite (Phase 0/1), not a domain extraction.

---

## Standard extraction prompt (template)

Copy and fill `{Service}` / `{module}` / `{events}`:

```text
Extract the {Module} module into an independent NestJS microservice.

Requirements:

- Preserve all business logic.
- Preserve all tests.
- Preserve all documentation.
- Preserve all validation.
- Preserve RBAC.
- Preserve tenant isolation.

Create:

apps/{service-name}/

Move only {module}-related code.

Create a REST API for synchronous operations.

Publish events through RabbitMQ.

{EventName1}
{EventName2}
{EventName3}

Replace direct service calls from the monolith with HTTP or event communication.

{Service} owns its own PostgreSQL database.

No other service may directly access that database.

Update Docker Compose.

Update documentation.

Update architecture diagrams.

Generate migration notes.

Do not extract any other modules.

Stop after {Service} is complete.
```

---

## Prompt: payment-service (next money extraction)

```text
Extract the Payments module into an independent NestJS microservice.

Requirements:

- Preserve all business logic.
- Preserve all tests.
- Preserve all documentation.
- Preserve all validation.
- Preserve RBAC.
- Preserve tenant isolation.

Create:

apps/payment-service/

Move only payment-related code (payments + invoices + invoice sequences + financial events).

Create a REST API for synchronous operations.

Publish events through RabbitMQ.

PaymentSucceeded
PaymentRefunded
InvoiceGenerated

Replace direct service calls from the monolith with HTTP or event communication.

Before cutover: decouple subscription activation/renewal from the payment transaction
(payment commits money + outbox; subscription-service/monolith consumes PaymentSucceeded).

Payments owns its own PostgreSQL database.

No other service may directly access that database.

Update Docker Compose (infrastructure/docker).

Update documentation (docs/microservices + API_SPEC + DATABASE).

Update architecture diagrams.

Generate migration notes (docs/microservices/migrations/payment-service.md).

Do not extract any other modules.

Stop after Payments is complete.
```

---

## Prompt: notification-service (first extraction)

```text
Create apps/notification-service as an independent NestJS microservice.

Requirements:

- Consume RabbitMQ domain events (start with stubs / PaymentSucceeded, CustomerCreated when available).
- Preserve RBAC only for admin preference APIs if any; consumers are service-authenticated.
- Tenant isolation on all stored notifications.
- Own PostgreSQL database for delivery logs / preferences.
- No other service may access that database.

Publish: none required initially (or NotificationDispatched for analytics later).

Wire infrastructure/docker compose (service + DB + rabbitmq).

Update documentation and generate migration notes.

Do not extract any other modules.

Stop after Notification is complete.
```

---

## Prompt: dashboard-service

```text
Extract the Dashboard module into apps/dashboard-service.

Preserve metrics, RBAC (STAFF vs OWNER/ADMIN), timezone behavior, and tests.

Read models only — own analytics PostgreSQL + Redis cache.

Consume domain events; do not write to domain databases.

REST: /api/v1/dashboard/*.

Stop after Dashboard is complete.
```

---

## Next extraction (after Customer)

`auth-service` — do not start until approved.

## Prompt: attendance-service

```text
Extract Attendance into apps/attendance-service.

Preserve access control rules, denial audit, tests, RBAC, tenant isolation.

REST check-in/out APIs.

Publish: CustomerCheckedIn, CustomerCheckedOut, AccessDenied.

Eligibility via HTTP/gRPC to monolith subscriptions (until subscription-service exists) or events.

Own attendance PostgreSQL database.

Stop after Attendance is complete.
```

---

## Checklist (every extraction)

### Code

- [ ] New app boots independently
- [ ] Prisma schema contains **only** owned models
- [ ] Outbox table + publisher relay
- [ ] Events match `packages/shared-events`
- [ ] Monolith module removed or turned into HTTP anti-corruption facade
- [ ] Gateway route points to new service (feature-flagged)

### Quality

- [ ] Unit tests moved/adapted and green
- [ ] E2E tests green through gateway (or direct service in compose)
- [ ] Cross-tenant isolation tests
- [ ] RBAC tests

### Ops

- [ ] Dockerfile
- [ ] `infrastructure/docker` compose service + dedicated DB
- [ ] `/health` + `/ready`
- [ ] Migration notes file under `docs/microservices/migrations/`

### Docs

- [ ] `docs/05-API_SPEC.md` upstream note
- [ ] `docs/04-DATABASE.md` ownership note
- [ ] `docs/microservices/*` status updated
- [ ] Architecture diagram updated

### Stop

- [ ] No other module extracted in the same PR/change set
- [ ] Await explicit approval before next service

---

## Hard rule for payment-service

Do **not** keep “activate subscription inside payment DB transaction” after extraction.

Required sequence:

1. Decouple in monolith (async activation via events) **or** same PR as payment extraction with consumer still in monolith.
2. Then move payment code to `apps/payment-service`.
3. Monolith/subscription consumer handles `PaymentSucceeded`.
