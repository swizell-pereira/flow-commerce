# Database Strategy

Version: 1.1  
Related: [architecture.md](./architecture.md), [service-boundaries.md](./service-boundaries.md), [events.md](./events.md), [target-structure.md](./target-structure.md)

---

## 1. Recommendation

**Yes — every microservice should own its own PostgreSQL database** (logical database at minimum; dedicated instance when scale/compliance requires).

| Approach | Verdict |
| --- | --- |
| Shared DB, separate schemas | Acceptable **transitional** step only |
| Shared DB, shared tables | **Forbidden** in target state |
| Database per service | **Target** |
| Database per tenant | Optional enterprise tier later — not default |

Reason: independent deployability, blast-radius control, clear ownership, and freedom to evolve indexes/models (payment-service vs Access have different access patterns).

---

## 2. Data ownership (write models)

| Service | Owns (write) | May cache / project (read) |
| --- | --- | --- |
| auth-service | users, tenants | tenant settings in Redis |
| customer-service | customers | `hasActiveMembership` flag (from events) |
| subscription-service | membership_plans, subscriptions, subscription_lifecycle_events | customer/plan display names (denormalized) |
| payment-service | payments, invoices, invoice_sequences, financial_events | customer/plan snapshots on payment rows |
| attendance-service | attendances, attendance_events | eligibility_cache |
| dashboard-service | kpi_snapshots, timeseries_* | everything via events |
| notification-service | notifications, preferences, delivery_attempts | — |

**Golden rule:** Only the owning service may `INSERT/UPDATE/DELETE` its tables. Others use APIs or events.

---

## 3. Mapping from monolith Prisma models

| Current model | Target owner |
| --- | --- |
| Tenant | auth-service |
| User | auth-service |
| Customer | customer-service |
| MembershipPlan | subscription-service |
| Subscription | subscription-service |
| SubscriptionLifecycleEvent | subscription-service |
| Payment | payment-service |
| Invoice | payment-service |
| InvoiceSequence | payment-service |
| FinancialEvent | payment-service |
| Attendance | attendance-service |
| AttendanceEvent | attendance-service |

Foreign keys **across services disappear**. Replace with:

- UUID references stored as opaque IDs
- Validation via gRPC at write time
- Integrity via events + periodic reconciliation jobs

---

## 4. Tenant isolation across databases

### Application layer (required everywhere)

Every table that holds tenant business data includes:

```text
tenant_id UUID NOT NULL
```

Every query:

```text
WHERE tenant_id = :jwtTenantId AND ...
```

Gateway injects `X-Tenant-Id` from JWT; services **must** ignore client-supplied tenant headers unless equal to JWT claim.

### Defense in depth (recommended)

| Control | Purpose |
| --- | --- |
| Row-Level Security (RLS) | Optional Postgres policies using `SET app.tenant_id` |
| Separate DB users per service | Limit blast radius |
| Automated tests | Cross-tenant e2e on every service |
| PII minimization in events | Email only when needed |

### What we do **not** do by default

- Schema-per-tenant (ops nightmare at SaaS scale)
- Separate Postgres instance per tenant (cost) — offer only for regulated enterprise

---

## 5. Authentication & data

- Password hashes live **only** in identity DB.
- JWTs are self-contained; services do not need Identity DB to authorize requests (JWKS + local role checks).
- `tokenVersion` checks: Identity validates on login/refresh; for immediate revoke, services can check version via short-TTL Redis or re-validate against Identity on sensitive ops.

---

## 6. Distributed data integrity (no 2PC)

### Patterns in use

| Pattern | Use case |
| --- | --- |
| **Local ACID** | Payment + invoice + sequence; subscription + lifecycle row |
| **Transactional outbox** | Publish events safely |
| **Saga / choreography** | PaymentSucceeded → Activate subscription |
| **Idempotent consumers** | At-least-once delivery |
| **Compensating transactions** | Refund payment (new row); registration rollback |
| **Reconciliation** | Nightly job: PAID payments without ACTIVATED subscription |

### Explicit non-goals

- XA / two-phase commit across payment-service and Subscriptions
- Shared distributed locks spanning databases (except short Redis locks inside one service)

---

## 7. Consistency of refunds, renewals, attendance

### Refunds

1. payment-service writes compensating `Payment` (`purpose=REFUND`, negative totals) + marks original `REFUNDED` + invoice `REFUNDED` in **one local transaction**.
2. Emits `PaymentRefunded`.
3. Subscriptions **does not** change status (product rule preserved).
4. dashboard reduces net revenue.
5. If a refund should cancel access, that is a **separate explicit** cancel command — never implied.

### Renewals

1. payment-service records RENEWAL payment as PAID (local ACID + invoice).
2. Emits `PaymentSucceeded` with `purpose=RENEWAL`.
3. Subscriptions extends `endDate`, writes lifecycle `RENEWED`, emits `SubscriptionRenewed` + `CustomerAccessGrantChanged`.
4. Access updates eligibility cache.
5. If step 3 fails, money remains correct; reconciliation alerts ops; retry consumer.

Alternative API: Subscriptions `renew` endpoint calls payment-service synchronously to collect payment, then waits for its own event (still eventual between money and dates unless payment-service returns success and Subscriptions updates in one process — **avoid** that god-orchestration long term).

### Attendance

1. Access loads eligibility from **local cache** (from `CustomerAccessGrantChanged`).
2. Enforces visit limits using **local attendance counts** (owns the data).
3. On miss/stale: gRPC `GetActiveGrant` from Subscriptions.
4. Writes attendance + `CustomerCheckedIn` / `AccessDenied` locally; emits events.
5. Capacity (`maxActiveMembers`) counted from local open visits — consistent within Access DB.

**Race:** Grant revoked while member inside → allow checkout; block new check-in. Optional grace period is a product decision.

---

## 8. Reference data & caching

| Data | Source of truth | Cache |
| --- | --- | --- |
| Tenant timezone/currency | auth-service | Redis `tenant:{id}:settings` |
| Plan rules | subscription-service | Redis + Access eligibility snapshot |
| Dashboard overview | analytics projections | Redis TTL 30–60s |
| JWKS | auth-service | Gateway + services in-memory |

Caches are **never** sources of truth.

---

## 9. Migration of data (monolith → split)

1. **Expand:** Add outbox + dual-write flags while still on shared DB.
2. **Migrate:** Copy tables to service DBs with verified row counts + checksums.
3. **Contract:** Cut FKs; switch service connection strings.
4. **Contract test:** Cross-service flows in staging.
5. **Decommission:** Remove tables from monolith schema.

Detailed steps: [migration-plan.md](./migration-plan.md).

---

## 10. Backup & durability tiers

| Service | RPO / RTO focus | Notes |
| --- | --- | --- |
| billing | Strictest | PITR, frequent backups |
| identity | Strict | Credential safety |
| subscription | High | Membership truth |
| access | Medium | Can rebuild visits from events if needed |
| analytics | Relaxed | Rebuild from events |

---

## 11. Reporting / cross-domain queries

Forbidden: `JOIN payments p JOIN subscriptions s` across DBs.

Allowed:

- dashboard projections
- Scheduled ETL to warehouse
- Gateway BFF calling multiple services (careful N+1)

Dashboard endpoints move fully to dashboard-service so the web app never fans out.
