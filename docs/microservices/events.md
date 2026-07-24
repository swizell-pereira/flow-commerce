# Domain Event Contracts

Version: 1.0  
Transport (phase 1): RabbitMQ topic exchange `flowcommerce.events`  
Transport (phase 2+): optional Kafka topic per bounded context for analytics replay  
Related: [service-boundaries.md](./service-boundaries.md)

---

## 1. Design rules

1. Events represent **facts that already happened**, past tense.
2. Every event includes **tenantId**.
3. Events are **immutable**; corrections are new events.
4. Producers write to an **outbox table in the same DB transaction** as the business write, then a relay publishes to the broker.
5. Consumers are **idempotent** using `eventId` (UUID) dedupe store.
6. Payloads carry identifiers + essential attributes; consumers fetch details via API only when necessary.
7. Version events with `specVersion` (CloudEvents 1.0 compatible).

---

## 2. Envelope (CloudEvents-aligned)

```json
{
  "specVersion": "1.0",
  "id": "9f3c0c2e-6a1b-4c2d-9e11-0a1b2c3d4e5f",
  "type": "com.flowcommerce.billing.PaymentSucceeded.v1",
  "source": "payment-service",
  "time": "2026-07-23T12:00:00.000Z",
  "tenantid": "11111111-1111-1111-1111-111111111111",
  "correlationid": "req-abc-123",
  "causationid": "evt-previous-id",
  "datacontenttype": "application/json",
  "data": {}
}
```

| Field | Required | Description |
| --- | --- | --- |
| `id` | Yes | Globally unique event id (UUID) |
| `type` | Yes | `com.flowcommerce.{context}.{EventName}.v{n}` |
| `source` | Yes | Producing service name |
| `time` | Yes | UTC ISO-8601 |
| `tenantid` | Yes | Tenant scope |
| `correlationid` | Yes | Request / saga id from Gateway |
| `causationid` | No | Parent event id |
| `data` | Yes | Payload |

Routing key (RabbitMQ): `tenant.{tenantId}.{context}.{eventName}.v1`  
(or `broadcast.{context}.{eventName}.v1` when tenant-specific routing is unnecessary)

---

## 3. Event catalog

### Current monolith / microservice routing keys (Phase 5+)

Implemented today on exchange `flowcommerce.events` (routing key = event type string):

| Routing key | Primary consumers |
| --- | --- |
| `payment.succeeded` | subscriptions (in-process), notification-service, dashboard-service |
| `payment.refunded` | notification-service, dashboard-service |
| `invoice.generated` | notification-service, dashboard-service |
| `subscription.activated` | notification-service, dashboard-service |
| `subscription.status_changed` | dashboard-service |
| `customer.created` / `customer.status_changed` | dashboard-service |
| `membership_plan.upserted` | dashboard-service |
| `tenant.updated` | dashboard-service |
| `attendance.checked_in` / `checked_out` / `denied` | dashboard-service |

Target CloudEvents catalog below remains the long-term contract shape.

### 3.1 Identity

#### UserCreated

```json
{
  "userId": "uuid",
  "email": "owner@gym.com",
  "role": "OWNER",
  "firstName": "Ada",
  "lastName": "Lovelace"
}
```

#### UserUpdated / UserDeactivated / UserPasswordReset

```json
{
  "userId": "uuid",
  "role": "STAFF",
  "isActive": false,
  "tokenVersion": 3
}
```

---

### 3.2 Tenant

#### TenantCreated

```json
{
  "tenantId": "uuid",
  "name": "FitZone",
  "email": "ops@fitzone.com",
  "timezone": "Asia/Kolkata",
  "currency": "INR"
}
```

#### TenantSettingsChanged

```json
{
  "tenantId": "uuid",
  "timezone": "Asia/Kolkata",
  "currency": "INR",
  "changedFields": ["timezone"]
}
```

---

### 3.3 Customer

#### CustomerCreated

```json
{
  "customerId": "uuid",
  "firstName": "Alex",
  "lastName": "Athlete",
  "email": "alex@example.com",
  "phone": "+9198...",
  "status": "ACTIVE",
  "joinedAt": "2026-07-23T00:00:00.000Z"
}
```

#### CustomerUpdated / CustomerDeactivated / CustomerDeleted

```json
{
  "customerId": "uuid",
  "status": "INACTIVE",
  "email": "alex@example.com"
}
```

---

### 3.4 Catalog

#### MembershipPlanCreated / MembershipPlanUpdated / MembershipPlanArchived

```json
{
  "membershipPlanId": "uuid",
  "name": "Gold Monthly",
  "status": "ACTIVE",
  "duration": 1,
  "durationUnit": "MONTH",
  "price": "1000.00",
  "currency": "INR",
  "maxVisitsPerDay": 2,
  "maxActiveMembers": 120,
  "freezeAllowed": true,
  "freezeDaysPerYear": 14,
  "taxPercentage": "0.00"
}
```

Money fields are **strings** (decimal), never floats.

---

### 3.5 Subscription

#### SubscriptionCreated

```json
{
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "membershipPlanId": "uuid",
  "status": "PENDING",
  "startDate": "2026-07-23",
  "endDate": "2026-08-23",
  "planPrice": "1000.00",
  "joiningFee": "0.00",
  "taxPercentage": "0.00",
  "amountPaid": "0.00",
  "currency": "INR",
  "autoRenew": false
}
```

#### SubscriptionActivated

```json
{
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "membershipPlanId": "uuid",
  "status": "ACTIVE",
  "startDate": "2026-07-23",
  "endDate": "2026-08-23",
  "activatedAt": "2026-07-23T12:05:00.000Z",
  "paymentId": "uuid",
  "reason": "PAYMENT_PURCHASE"
}
```

#### SubscriptionRenewed

```json
{
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "previousEndDate": "2026-08-23",
  "newEndDate": "2026-09-23",
  "paymentId": "uuid",
  "renewedAt": "2026-08-23T10:00:00.000Z"
}
```

#### SubscriptionExpired / SubscriptionCancelled / SubscriptionFrozen / SubscriptionUnfrozen

```json
{
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "status": "EXPIRED",
  "endDate": "2026-08-23",
  "occurredAt": "2026-08-23T18:30:00.000Z",
  "reason": "END_DATE_REACHED"
}
```

#### CustomerAccessGrantChanged

Projection-friendly grant for Access + Analytics:

```json
{
  "customerId": "uuid",
  "subscriptionId": "uuid",
  "membershipPlanId": "uuid",
  "accessAllowed": true,
  "status": "ACTIVE",
  "startDate": "2026-07-23",
  "endDate": "2026-08-23",
  "maxVisitsPerDay": 2,
  "maxActiveMembers": 120
}
```

---

### 3.6 Billing

#### PaymentSucceeded

```json
{
  "paymentId": "uuid",
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "purpose": "PURCHASE",
  "status": "PAID",
  "amount": "1000.00",
  "taxAmount": "0.00",
  "totalAmount": "1000.00",
  "currency": "INR",
  "paymentMethod": "CASH",
  "paidAt": "2026-07-23T12:00:00.000Z",
  "transactionReference": "optional"
}
```

`purpose`: `PURCHASE | RENEWAL | UPGRADE | ADJUSTMENT | REFUND`

#### PaymentRefunded

```json
{
  "paymentId": "uuid",
  "parentPaymentId": "uuid",
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "totalAmount": "-200.00",
  "currency": "INR",
  "refundedAt": "2026-07-24T09:00:00.000Z",
  "reason": "CUSTOMER_REQUEST"
}
```

#### InvoiceGenerated

```json
{
  "invoiceId": "uuid",
  "invoiceNumber": "INV-2026-000123",
  "paymentId": "uuid",
  "subscriptionId": "uuid",
  "customerId": "uuid",
  "status": "PAID",
  "subtotal": "1000.00",
  "taxAmount": "0.00",
  "totalAmount": "1000.00",
  "currency": "INR",
  "issueDate": "2026-07-23",
  "dueDate": "2026-07-23"
}
```

Also: `PaymentCreated`, `PaymentFailed`, `PaymentVoided` (same core money shape).

---

### 3.7 Access

#### CustomerCheckedIn

```json
{
  "attendanceId": "uuid",
  "customerId": "uuid",
  "subscriptionId": "uuid",
  "checkInTime": "2026-07-23T07:15:00.000Z",
  "accessStatus": "ALLOWED",
  "attendedBy": "uuid"
}
```

#### CustomerCheckedOut

```json
{
  "attendanceId": "uuid",
  "customerId": "uuid",
  "checkOutTime": "2026-07-23T08:40:00.000Z",
  "durationMinutes": 85
}
```

#### AccessDenied

```json
{
  "attendanceId": "uuid",
  "customerId": "uuid",
  "subscriptionId": null,
  "checkInTime": "2026-07-23T07:15:00.000Z",
  "accessStatus": "DENIED",
  "denialReason": "NO_ACTIVE_SUBSCRIPTION",
  "attendedBy": "uuid"
}
```

`denialReason` aligns with current enum: `NO_ACTIVE_SUBSCRIPTION | SUBSCRIPTION_FROZEN | SUBSCRIPTION_EXPIRED | SUBSCRIPTION_CANCELLED | VISIT_LIMIT_EXCEEDED | CAPACITY_REACHED | CUSTOMER_INACTIVE | ...`

---

## 4. Consumer matrix

| Event | Subscriptions | Access | Analytics | Notification | Catalog | Customer |
| --- | --- | --- | --- | --- | --- | --- |
| CustomerCreated | — | warm cache | ✓ | welcome | — | — |
| MembershipPlan* | — | refresh rules | ✓ | — | — | — |
| PaymentSucceeded | **activate/renew** | — | ✓ | receipt | — | — |
| PaymentRefunded | no-op (by design) | — | ✓ | receipt | — | — |
| InvoiceGenerated | — | — | ✓ | email PDF later | — | — |
| SubscriptionActivated | — | grant update | ✓ | — | — | optional flag |
| SubscriptionExpired | — | revoke grant | ✓ | remind | — | — |
| SubscriptionCancelled | — | revoke | ✓ | — | — | — |
| CustomerCheckedIn | — | — | ✓ | — | — | — |
| AccessDenied | — | — | ✓ | optional ops | — | — |
| TenantSettingsChanged | — | — | timezone | — | — | — |

---

## 5. Saga: Payment → Activation (no 2PC)

```text
Billing                          Outbox                    Broker                 Subscriptions
──────                          ──────                    ──────                 ─────────────
BEGIN
 insert Payment PAID
 insert Invoice + seq++
 insert FinancialEvent
 insert Outbox(PaymentSucceeded)
COMMIT ─────────────────────────► relay publish ─────────► PaymentSucceeded ───► handler:
                                                            (idempotent)         BEGIN
                                                                                 activate/renew
                                                                                 lifecycle event
                                                                                 Outbox(SubscriptionActivated)
                                                                                 Outbox(CustomerAccessGrantChanged)
                                                                                 COMMIT
```

**Failure modes**

| Failure | Mitigation |
| --- | --- |
| Consumer down | Broker retries; DLQ after N attempts; alert |
| Handler crashes mid-txn | No publish; retry safe (idempotent on paymentId) |
| Activate fails (sub missing) | DLQ + ops replay; Billing stays correct (money truth) |
| Duplicate delivery | Dedupe table `(consumer, eventId)` or `(consumer, paymentId, action)` |

**Compensation:** If activation must be undone (rare), emit `SubscriptionActivationFailed` and ops tooling — do **not** auto-refund unless product says so.

---

## 6. Saga: Register (Identity + Tenant)

**Option A — Orchestration (recommended initially)**

1. Gateway/BFF calls Identity `BeginRegistration`
2. Identity creates User in PENDING_TENANT state **or** holds credentials ephemeral
3. Identity calls Tenant `CreateTenant`
4. Tenant emits `TenantCreated`
5. Identity finalizes OWNER user + emits `UserCreated`
6. On Tenant failure → compensating delete/mark registration failed

**Option B — Choreography**

Identity emits `TenantRegistrationRequested` → Tenant creates → `TenantCreated` → Identity creates OWNER.

Prefer **Option A** for clearer error UX on register.

---

## 7. Versioning & compatibility

- Additive fields are backwards compatible within `v1`.
- Breaking changes → `v2` type string; dual-publish during migration window.
- Consumers must ignore unknown fields.
- AsyncAPI specs live in `packages/shared-events/asyncapi/`.

---

## 8. Outbox schema (per service)

```sql
CREATE TABLE outbox (
  id            UUID PRIMARY KEY,
  aggregate_type TEXT NOT NULL,
  aggregate_id   UUID NOT NULL,
  event_type     TEXT NOT NULL,
  tenant_id      UUID NOT NULL,
  payload        JSONB NOT NULL,
  headers        JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at   TIMESTAMPTZ
);
CREATE INDEX outbox_unpublished_idx ON outbox (created_at) WHERE published_at IS NULL;
```

Relay: poll or CDC (Debezium) — start with poller; move to CDC when volume grows.
