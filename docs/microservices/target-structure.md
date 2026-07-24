# Target Repository Structure

Version: 1.1  
Status: Approved target layout (documentation)  
Related: [architecture.md](./architecture.md), [migration-plan.md](./migration-plan.md)

This is the **canonical end-state** monorepo layout for FlowCommerce microservices.

---

## Final structure

```text
flow-commerce/

apps/
│
├── web/                         # Next.js (unchanged product UI)
├── api/                         # Modular monolith (strangler host; shrinks over time)
│
├── api-gateway/
│
├── auth-service/                # Auth + Users + Tenants (identity BC)
│
├── customer-service/
│
├── subscription-service/        # Subscriptions + Membership Plans (catalog)
│
├── payment-service/             # Payments + Invoices + Financial events
│
├── attendance-service/
│
├── dashboard-service/           # Analytics / read models
│
└── notification-service/

packages/
│
├── shared-types/                # DTOs, enums, API types
├── shared-events/               # Event envelopes + payload types + AsyncAPI
├── shared-auth/                 # JWT claims, JWKS client, RBAC helpers
├── shared-utils/                # money, timezone, pagination, prisma helpers
└── shared-config/               # Env schema, defaults

infrastructure/
│
├── docker/                      # compose files, Dockerfiles refs
├── kubernetes/                  # manifests / Helm / Kustomize
├── terraform/                   # cloud IaC (later)
└── monitoring/                  # Grafana dashboards, Prometheus rules, alerts

docs/
│
├── 01-AI_CONTEXT.md
├── …
└── microservices/
    ├── architecture.md
    ├── service-boundaries.md
    ├── events.md
    ├── api-gateway.md
    ├── database-strategy.md
    ├── deployment.md
    ├── migration-plan.md
    ├── target-structure.md      # this file
    └── extraction-playbook.md
```

---

## Service naming map (docs v1.0 → v1.1)

| Previous name | Canonical name | Owns |
| --- | --- | --- |
| gateway / gateway-bff | **api-gateway** | Edge routing, JWT validation |
| identity-service + tenant-service | **auth-service** | Auth, users, tenants, JWKS |
| customer-service | **customer-service** | Customers |
| catalog-service + subscription-service | **subscription-service** | Plans + subscriptions |
| billing-service | **payment-service** | Payments, invoices, sequences, financial events |
| access-service | **attendance-service** | Check-in / denial |
| analytics-service | **dashboard-service** | Dashboard read models |
| notification-service | **notification-service** | Email / async fan-out |

---

## Package responsibilities

| Package | Contents | Consumers | Status |
| --- | --- | --- | --- |
| `shared-types` | Error codes, API response shapes | All Nest services | **Implemented** |
| `shared-config` | PORT transform, JWT strength helpers | All Nest services | **Implemented** |
| `shared-events` | Event names + envelopes | Producers + consumers | **Implemented** |
| `shared-auth` | Stateless JWT, RBAC guards/decorators | Domain services (not notification) | **Implemented** |
| `shared-utils` | Logger, correlation IDs, filters, metrics, health, Rabbit reconnect, bootstrap | All Nest services | **Implemented** |

**Forbidden in packages:** Prisma schemas, service business logic, direct DB clients.

---

## Extraction order (canonical)

Top → bottom = extract **first → last**:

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

Rationale:

1. **Notification** — greenfield consumer; proves RabbitMQ + outbox patterns with minimal blast radius.
2. **Dashboard** — read-only; safe strangler of aggregations.
3. **Attendance** — operational hot path; forces eligibility contracts early.
4. **Payments** — money boundary; publishes `PaymentSucceeded` / `PaymentRefunded` / `InvoiceGenerated`.
5. **Subscriptions** — consumes payment events; owns activation/renewal after decoupling.
6. **Customers** — CRM; delete guards call subscriptions over HTTP.
7. **Auth** — last so JWT issuance stays stable in the monolith until the edge is mature; then JWKS cutover.

`api-gateway` is introduced **before** the first domain extraction (strangler in front of `apps/api`).

---

## Per-service skeleton

```text
apps/payment-service/
├── Dockerfile
├── package.json
├── nest-cli.json
├── prisma/
│   ├── schema.prisma          # payments DB only
│   └── migrations/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── modules/
│   ├── outbox/
│   ├── messaging/
│   └── health/
├── test/
├── openapi.yaml
└── README.md
```

---

## Non-negotiables

- Each service owns **one** PostgreSQL database (logical DB minimum).
- No service may query another service’s database.
- Synchronous ops: **REST** (public via gateway).
- Integration side effects: **RabbitMQ** events via transactional outbox.
- One extraction at a time; stop and review after each service.
