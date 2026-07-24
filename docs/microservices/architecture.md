# FlowCommerce Microservices Architecture

Version: 1.1  
Status: Target structure & extraction order locked (docs only)  
Audience: Principal / Staff engineers, platform owners  
Prerequisite: Current system is a **modular NestJS monolith** with a single PostgreSQL database (Prisma). Domain modules through Sprint 8 (Dashboard) are production-shaped seams, not yet independently deployable.

Canonical layout: [target-structure.md](./target-structure.md)  
Extraction order & prompts: [extraction-playbook.md](./extraction-playbook.md)

---

## 1. Executive summary

FlowCommerce should migrate from a modular monolith to microservices **only after** operational foundations exist (Docker, CI, health, observability, Redis, messaging). Extraction must preserve:

- Multi-tenant isolation (`tenantId` on every business record)
- JWT + RBAC security model
- Strong consistency for money and invoice numbering
- Eventual consistency for cross-domain workflows (activation after payment, analytics, notifications)

**Recommended end-state:** `api-gateway` + `auth-service`, `customer-service`, `subscription-service`, `payment-service`, `attendance-service`, `dashboard-service`, `notification-service` (see [target-structure.md](./target-structure.md)).

**Do not** extract services prematurely. Keep the monolith as the source of truth until each candidate boundary has:

1. Clear ownership of data
2. An outbox for domain events
3. Contract tests for its public API
4. Independent deployability without shared Prisma schema access

---

## 2. Current state (as-is)

```text
Browser → Next.js (web)
            │ REST /api/v1
            ▼
       NestJS AppModule
  ┌─────┬─────┬─────┬─────┬─────┐
  Auth  Tenants Users Customers Plans
  Subs  Payments/Invoices Attendance Dashboard
            │
         Prisma
            │
      Single PostgreSQL
```

| Characteristic | Today |
| --- | --- |
| Coupling | Shared Prisma schema; Nest modules mostly isolated in DI, tightly coupled via DB FKs |
| Sync workflows | Payment PAID → activate/renew subscription **inside one DB transaction** |
| “Events” | Append-only tables (`SubscriptionLifecycleEvent`, `FinancialEvent`, `AttendanceEvent`) — not a message bus |
| Cache / queue | Not implemented (dashboard cache keys prepared only) |
| Tenancy | Application-enforced `tenantId` filters; no PostgreSQL RLS |

### Module inventory (monolith)

| Module | Responsibility | Write models | Critical coupling |
| --- | --- | --- | --- |
| Auth | Register, login, JWT, `/me` | Tenant + User (register txn) | Tenants + Users |
| Tenants | Tenant profile / settings | Tenant | Timezone used by Dashboard, Attendance |
| Users | Staff CRUD, password reset, soft-delete | User (`tokenVersion`) | Auth revocation |
| Customers | CRM CRUD | Customer | Blocks delete if live Subscription |
| Membership Plans | Catalog CRUD / pricing rules | MembershipPlan | Blocks delete if live Subscription; read by Attendance |
| Subscriptions | Lifecycle (create, freeze, cancel, renew, upgrade) | Subscription + lifecycle events | Customer + Plan; **also mutated by Payments** |
| Payments | Collect / refund / void | Payment + FinancialEvent | Writes Subscription on PAID |
| Invoices | Proof of payment (auto) | Invoice + InvoiceSequence | Same service as Payments today |
| Attendance | Check-in/out, denial audit | Attendance + events | Reads Customer, Subscription, Plan |
| Dashboard | Read-only KPIs | None (aggregates all) | Fan-out read across all domains |

---

## 3. Target state (to-be)

```text
                         Internet
                            │
                     CloudFront / TLS
                            │
                      api-gateway
                 (authn, routing, rate limit)
                            │
     ┌──────────┬───────────┼───────────┬──────────┐
     │          │           │           │          │
 auth-service  customer  subscription payment  attendance
 (users+      -service   -service    -service  -service
  tenants)         │           │           │          │
                   └───────────┴─────┬─────┴──────────┘
                                     │
                      ┌──────────────┼──────────────┐
                      │              │              │
               dashboard-service  notification   packages/shared-*
               (read models)       -service
                      │
           PostgreSQL* per service · Redis · RabbitMQ
```

\* See [database-strategy.md](./database-strategy.md).

### Extraction order (first → last)

Notification → Dashboard → Attendance → Payments → Subscriptions → Customers → Auth  
Details: [migration-plan.md](./migration-plan.md).

---

## 4. Guiding principles

1. **Database per service** for write models; no cross-service joins.
2. **Publish events after commit** via transactional outbox.
3. **API Gateway is the only public edge** for browsers/mobile.
4. **Sync REST/gRPC for commands that need immediate answers**; async messaging for side effects and projections.
5. **TenantId is a mandatory envelope field** on every event and RPC.
6. **Money never leaves Billing’s write path** without an immutable Payment row.
7. Prefer **extracting Billing and Access last among the hot path** — they are the highest risk — but extract **Analytics first** as a non-critical read side.

---

## 5. Communication defaults (summary)

| Concern | Protocol | Why |
| --- | --- | --- |
| Client ↔ Gateway ↔ services (CRUD, queries) | REST (OpenAPI) | Matches current Nest APIs; easy for web |
| Service ↔ service request/response (eligibility, user lookup) | gRPC (internal) | Low latency, typed contracts, no public exposure |
| Domain facts that many consumers need | RabbitMQ (topic exchanges) | Fits gym SaaS throughput; simpler ops than Kafka initially |
| High-volume analytics / audit stream / multi-consumer replay | Kafka (later) | When event volume or retention needs exceed RabbitMQ |
| Cache | Redis | Dashboard + reference data |

Full rationale: [api-gateway.md](./api-gateway.md), [events.md](./events.md).

---

## 6. Consistency model

| Workflow | Consistency | Pattern |
| --- | --- | --- |
| Create payment + invoice number | Strong (single service txn) | Billing local ACID |
| Payment succeeded → subscription ACTIVE / renewed | Eventual | Outbox → `PaymentSucceeded` → Subscriptions consumer (saga) |
| Refund | Strong in Billing; Subscription unchanged | Compensating Payment (already true in monolith) |
| Check-in eligibility | Strong enough via local cache + sync validation | Access reads projection or gRPC to Subscriptions |
| Dashboard KPIs | Eventual | Projectors from domain events |
| Soft-delete customer with live sub | Strong at Customer via sync check | gRPC/REST to Subscriptions `HasLiveMembership` |

**Never use 2PC / XA across services.**

---

## 7. Non-goals (this design)

- Multi-region active-active (phase later)
- Per-tenant physical databases (optional enterprise tier later)
- Replacing JWT with opaque sessions on day one (refresh tokens can land in Identity without changing service auth pattern)
- Breaking public `/api/v1` URL shapes for the web app during early extraction (Gateway rewrites)

---

## 8. Document map

| Document | Contents |
| --- | --- |
| [ops-track.md](./ops-track.md) | Ops Phases 1–5 before any extraction |
| [target-structure.md](./target-structure.md) | Final monorepo tree |
| [extraction-playbook.md](./extraction-playbook.md) | Per-service prompts + checklist |
| [service-boundaries.md](./service-boundaries.md) | DDD boundaries, per-service APIs/events/DBs |
| [events.md](./events.md) | Event contracts, envelopes, versioning |
| [api-gateway.md](./api-gateway.md) | Gateway routing, auth, protocols |
| [database-strategy.md](./database-strategy.md) | DB-per-service, ownership, tenancy |
| [deployment.md](./deployment.md) | Docker, Kubernetes, CI/CD, observability |
| [migration-plan.md](./migration-plan.md) | Phased extraction roadmap |

---

## 9. Decision log (initial)

| ID | Decision | Rationale |
| --- | --- | --- |
| D1 | Keep modular monolith until Ops Track Phases 1–3 land | Extraction without health/CI/obs is reckless |
| D2 | Auth + Users + Tenants live in **auth-service** | Matches target tree; register stays one BC |
| D3 | Invoices stay inside **payment-service** | Invoice is a projection of Payment; sequence must be local |
| D4 | Subscription activation moves **out** of payments into subscriptions (event-driven) | Fixes the worst monolith glue; payment-service owns money only |
| D5 | Attendance becomes **attendance-service** | Operational hot path; eligibility via HTTP/events |
| D6 | Dashboard becomes **dashboard-service** (CQRS) | Read-heavy; Redis + event projectors |
| D7 | Membership plans fold into **subscription-service** | Keeps catalog with lifecycle; simpler tree |
| D8 | RabbitMQ first; Kafka optional later | Volume does not justify Kafka ops yet |
| D9 | REST at edge; HTTP/gRPC internal; events for side effects | Clear trust boundary |
| D10 | Extract Notification → Dashboard → Attendance → Payments → Subscriptions → Customers → Auth | Stakeholder-approved order |

---

## 10. Success criteria for “microservices-ready”

- [ ] Each service deploys independently with its own pipeline
- [ ] No service connects to another service’s database
- [ ] Every write emits an outbox event or explicitly documents “local-only”
- [ ] Tenant isolation proven by cross-tenant contract tests per service
- [ ] Payment → activation lag SLO defined and alerted (e.g. p99 < 5s)
- [ ] Distributed tracing shows Gateway → service → broker → consumer
- [ ] Rollback plan: feature flags route traffic back to monolith endpoints
