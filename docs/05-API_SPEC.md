# FlowCommerce API Specification

Version: 1.0

---

# Purpose

This document defines the REST API contract for FlowCommerce.

Every endpoint must have:

- Clear URL
- HTTP Method
- Authentication Requirement
- Request Schema
- Response Schema
- Error Responses
- Validation Rules

API changes require documentation updates before implementation.

---

# API Standards

## Base URL

```
/api/v1
```

Examples

```
/api/v1/auth/login

/api/v1/customers

/api/v1/subscriptions
```

---

## Content Type

Request

```
application/json
```

Response

```
application/json
```

---

## Authentication

Protected endpoints require

```
Authorization: Bearer <JWT>
```

---

## Success Response

```json
{
  "success": true,
  "data": {}
}
```

---

## Error Response

```json
{
  "success": false,
  "message": "Customer not found"
}
```

---

## Pagination Response

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 154,
    "totalPages": 8
  }
}
```

---

# Authentication APIs

---

## Register Tenant

POST

```
/api/v1/auth/register
```

Authentication

None

Request

```json
{
  "businessName": "FitZone Gym",
  "firstName": "John",
  "lastName": "Doe",
  "email": "john@example.com",
  "password": "Password123!"
}
```

Response

```json
{
  "success": true,
  "data": {
    "accessToken": "...",
    "user": {}
  }
}
```

Errors

- Email already exists
- Invalid password
- Validation failed

---

## Login

POST

```
/api/v1/auth/login
```

Request

```json
{
  "email": "john@example.com",
  "password": "Password123!"
}
```

Response

```json
{
  "success": true,
  "data": {
    "accessToken": "...",
    "user": {}
  }
}
```

Errors

- Invalid credentials

---

## Current User

GET

```
/api/v1/auth/me
```

Authentication

Required

Response

```json
{
  "success": true,
  "data": {
    "id": "...",
    "email": "...",
    "role": "ADMIN"
  }
}
```

---

# Customer APIs

**Ownership:** Prefer `customer-service` (port `3007`, DB `flowcommerce_customers`). The monolith proxies to `CUSTOMER_SERVICE_URL` when set; otherwise it uses the local customers module (dual-mode for local/e2e). Soft-delete rejects live subscriptions via subscription-service `has-live`. Internal snapshot: `POST /api/v1/internal/customers/snapshot` (`x-internal-api-key`).

Direct service health: `GET http://localhost:3007/health`, `GET http://localhost:3007/ready`.

---

## Get Customers

GET

```
/api/v1/customers
```

Query Parameters

```
page

pageSize

search

status

sortBy

sortOrder
```

Response

Paginated list.

---

## Get Customer

GET

```
/api/v1/customers/{id}
```

Authentication

Required

Errors

404

403

---

## Create Customer

POST

```
/api/v1/customers
```

Request

```json
{
  "firstName": "Jane",
  "lastName": "Smith",
  "email": "jane@example.com",
  "phone": "+919999999999",
  "dateOfBirth": "1995-04-12",
  "gender": "FEMALE",
  "address": "123 Main St",
  "emergencyContactName": "John Smith",
  "emergencyContactPhone": "+919888888888",
  "medicalNotes": null,
  "notes": "VIP",
  "profilePhotoUrl": "https://cdn.example.com/photo.jpg",
  "status": "ACTIVE"
}
```

Validation

- Email format
- Required fields
- Phone format (E.164-friendly)
- Email unique per tenant

Error codes

- CUSTOMER_ALREADY_EXISTS
- CUSTOMER_VALIDATION_FAILED

---

## Update Customer

PATCH

```
/api/v1/customers/{id}
```

---

## Archive Customer

DELETE

```
/api/v1/customers/{id}
```

Soft delete only.

Error codes

- CUSTOMER_NOT_FOUND
- CUSTOMER_HAS_ACTIVE_SUBSCRIPTIONS

Future

Soft Delete

---

# Membership Plan APIs

**Ownership:** Prefer `subscription-service` (port `3006`, DB `flowcommerce_subscriptions`). The monolith proxies to `SUBSCRIPTION_SERVICE_URL` when set; otherwise it uses the local membership-plans module (dual-mode for local/e2e).

GET

```
/api/v1/membership-plans
```

Query

```
page, pageSize, search, status, durationUnit, minPrice, maxPrice, sortBy, sortOrder
```

GET

```
/api/v1/membership-plans/{id}
```

POST

```
/api/v1/membership-plans
```

Request

```json
{
  "name": "Gold Monthly",
  "description": "Full gym access",
  "duration": 1,
  "durationUnit": "MONTH",
  "price": 999,
  "joiningFee": 100,
  "currency": "INR",
  "status": "ACTIVE",
  "maxVisitsPerDay": null,
  "maxActiveMembers": null,
  "freezeAllowed": true,
  "freezeDaysPerYear": 14,
  "cancellationNoticeDays": 7,
  "taxPercentage": 18,
  "displayOrder": 1
}
```

Error codes

- MEMBERSHIP_PLAN_ALREADY_EXISTS
- MEMBERSHIP_PLAN_INVALID_PRICE

PATCH

```
/api/v1/membership-plans/{id}
```

DELETE

```
/api/v1/membership-plans/{id}
```

Soft delete. Blocked when active subscriptions exist (`MEMBERSHIP_PLAN_IN_USE`).

RBAC

- OWNER / ADMIN: full access
- STAFF: read-only

---

# Subscription APIs

Base path: `/api/v1/subscriptions`

**Ownership:** Prefer `subscription-service` (port `3006`, DB `flowcommerce_subscriptions`). The monolith proxies to `SUBSCRIPTION_SERVICE_URL` when set; otherwise it uses the local subscriptions module. Activation/renewal from `payment.succeeded` is owned by subscription-service when the strangler is on (monolith listeners no-op). Customer validation uses `POST /api/v1/internal/subscriptions/customer-snapshot` (`x-internal-api-key`).

Direct service health: `GET http://localhost:3006/health`, `GET http://localhost:3006/ready`.

All endpoints require JWT. Every query is tenant-scoped.

## Status transitions

| From \ To | PENDING | ACTIVE | FROZEN | EXPIRED | CANCELLED |
|-----------|---------|--------|--------|---------|-----------|
| PENDING   |         | ✓      |        |         | ✓         |
| ACTIVE    |         |        | ✓      | ✓*      | ✓         |
| FROZEN    |         | ✓      |        |         | ✓         |
| EXPIRED   |         | ✓**    |        |         |           |
| CANCELLED |         |        |        |         |           |

\* Typically set by a future expiry job  
\*\* Via renew only

## List

GET `/api/v1/subscriptions`

Query: `page`, `pageSize`, `search`, `customerId`, `membershipPlanId`, `status`, `startDateFrom`, `startDateTo`, `endDateFrom`, `endDateTo`, `sortBy`, `sortOrder`

Sort whitelist: `createdAt`, `startDate`, `endDate`, `status`, `amountPaid`

## Get

GET `/api/v1/subscriptions/{id}`

## Create (purchase)

POST `/api/v1/subscriptions`

```json
{
  "customerId": "uuid",
  "membershipPlanId": "uuid",
  "startDate": "2026-07-01",
  "autoRenew": false
}
```

Rules

- Customer must be ACTIVE and tenant-scoped
- Plan must be ACTIVE
- Customer may not already have PENDING / ACTIVE / FROZEN subscription
- `endDate` = startDate + plan duration
- Pricing snapshotted (`planPrice`, `joiningFee`, `taxPercentage`, `amountPaid`, `currency`)
- Created as ACTIVE (PENDING reserved for future payment-gated flow)

Error codes

- CUSTOMER_NOT_FOUND
- CUSTOMER_INACTIVE
- MEMBERSHIP_PLAN_NOT_FOUND
- MEMBERSHIP_PLAN_INACTIVE
- MEMBERSHIP_PLAN_AT_CAPACITY
- SUBSCRIPTION_ALREADY_ACTIVE

## Update (safe fields)

PATCH `/api/v1/subscriptions/{id}`

```json
{
  "autoRenew": true,
  "nextBillingDate": "2026-08-01"
}
```

Status / plan changes are not allowed here — use workflow endpoints.

## Freeze

POST `/api/v1/subscriptions/{id}/freeze`

```json
{ "days": 7 }
```

`days` optional (open-ended until unfreeze). Requires plan `freezeAllowed` and remaining `freezeDaysPerYear`.

## Unfreeze

POST `/api/v1/subscriptions/{id}/unfreeze`

Extends `endDate` by calendar days frozen (membership clock paused).

## Cancel

POST `/api/v1/subscriptions/{id}/cancel`

```json
{ "reason": "Moving cities" }
```

Sets `cancelledAt`, clears auto-renew. Terminal until a future reactivation feature.

## Renew

POST `/api/v1/subscriptions/{id}/renew`

ACTIVE: extends from current `endDate`. EXPIRED: extends from today. Snapshots current plan price without joining fee. Writes `RENEWED` lifecycle event.

## Upgrade / Downgrade

POST `/api/v1/subscriptions/{id}/upgrade`  
POST `/api/v1/subscriptions/{id}/downgrade`

```json
{ "membershipPlanId": "uuid" }
```

Immediate switch: new term starts today with target plan duration. Upgrade requires higher plan price; downgrade requires lower. No proration in Sprint 5. Joining fee not recharged.

## RBAC

- OWNER / ADMIN: full access
- STAFF: read, create, freeze, unfreeze, renew
- STAFF cannot: cancel, upgrade, downgrade, PATCH

## Error codes

- SUBSCRIPTION_NOT_FOUND
- SUBSCRIPTION_INVALID_TRANSITION
- SUBSCRIPTION_ALREADY_ACTIVE
- SUBSCRIPTION_FREEZE_NOT_ALLOWED
- SUBSCRIPTION_FREEZE_LIMIT_EXCEEDED
- SUBSCRIPTION_INVALID_PLAN_CHANGE
- SUBSCRIPTION_CANCELLED

---

# Payment APIs

Base path: `/api/v1/payments`

**Ownership:** Prefer `payment-service` (port `3005`, DB `flowcommerce_payments`). The monolith proxies to `PAYMENT_SERVICE_URL` when set; otherwise it uses the local payments module (dual-mode for local/e2e). Subscription money snapshots are resolved via `POST /api/v1/internal/payments/subscription-snapshot` (`x-internal-api-key`). Subscription activation/renewal remains on the monolith via `payment.succeeded` until subscription-service is extracted.

Direct service health: `GET http://localhost:3005/health`, `GET http://localhost:3005/ready`.

## Create (record payment)

POST `/api/v1/payments`

```json
{
  "subscriptionId": "uuid",
  "paymentMethod": "CASH",
  "purpose": "PURCHASE",
  "status": "PAID",
  "transactionReference": "txn-001",
  "discountAmount": 0,
  "discountReason": null,
  "notes": null
}
```

Rules

- `totalAmount` defaults to `subscription.amountPaid - discountAmount` (snapshot; never live plan price)
- `status=PAID` → create Invoice + financial events; PENDING subscription → ACTIVE; `purpose=RENEWAL` extends endDate
- `status=FAILED` → no invoice, subscription unchanged
- `status=PENDING` → no invoice until future settlement/gateway webhook (voidable)
- `transactionReference` unique per tenant

## List / Get

GET `/api/v1/payments` — filters: customerId, subscriptionId, status, paymentMethod, paidFrom/To, min/maxAmount, search, pagination  
GET `/api/v1/payments/{id}`

## Refund

POST `/api/v1/payments/{id}/refund`

Creates compensating Payment (negative totals, purpose=REFUND). Original → REFUNDED. Invoice → REFUNDED. **Subscription unchanged.**

## Void

POST `/api/v1/payments/{id}/void`

Only PENDING → VOIDED.

## RBAC

- OWNER / ADMIN: create, refund, void
- STAFF: read-only

## Error codes

- PAYMENT_NOT_FOUND
- PAYMENT_INVALID_TRANSITION
- PAYMENT_AMOUNT_MISMATCH
- PAYMENT_DUPLICATE_REFERENCE
- PAYMENT_ALREADY_REFUNDED
- PAYMENT_NOT_REFUNDABLE
- PAYMENT_NOT_VOIDABLE
- PAYMENT_DISCOUNT_INVALID

---

# Invoice APIs

Base path: `/api/v1/invoices`

GET `/api/v1/invoices` — filters: customerId, subscriptionId, status, invoiceNumber, issueFrom/To, search, pagination  
GET `/api/v1/invoices/{id}`

Invoices are generated by successful payments (no manual create/update/delete).

RBAC: OWNER / ADMIN / STAFF read.

Error: `INVOICE_NOT_FOUND`

---

# Attendance APIs

Base path: `/api/v1/attendance`

**Ownership:** Prefer `attendance-service` (port `3004`, DB `flowcommerce_attendance`). The monolith proxies to `ATTENDANCE_SERVICE_URL` when set; otherwise it uses the local attendance module (dual-mode for local/e2e). Eligibility for customer/subscription/plan is resolved via `POST /api/v1/internal/attendance/eligibility` (`x-internal-api-key`).

Direct service health: `GET http://localhost:3004/health`, `GET http://localhost:3004/ready`.

## Check-in

POST `/api/v1/attendance/check-in`

```json
{ "customerId": "uuid", "notes": null }
```

Validates customer + exactly one ACTIVE subscription (not expired/frozen), ACTIVE plan, visit limits, and no open visit.

- Success `201` → `accessStatus=ALLOWED`
- Denial `400` → audit row with `accessStatus=DENIED`; `meta.denialReason` and `meta.attendance` included

Denial reasons: `NO_ACTIVE_SUBSCRIPTION`, `SUBSCRIPTION_EXPIRED`, `SUBSCRIPTION_FROZEN`, `SUBSCRIPTION_CANCELLED`, `CUSTOMER_INACTIVE`, `PLAN_INACTIVE`, `ALREADY_CHECKED_IN`, `VISIT_LIMIT_REACHED`, `PLAN_CAPACITY_REACHED`

## Check-out

POST `/api/v1/attendance/check-out`

```json
{ "customerId": "uuid" }
```

Only open ALLOWED visits. Errors: `ATTENDANCE_NOT_CHECKED_IN`, `ATTENDANCE_ALREADY_CHECKED_OUT`.

## Today snapshot

GET `/api/v1/attendance/today`

Returns `{ currentlyInside, todaysVisits, todaysDenials }`.

## List / Get

GET `/api/v1/attendance` — filters: customerId, accessStatus, from/to, today, currentlyInside, deniedOnly, search, pagination  
GET `/api/v1/attendance/{id}`

## Customer history

GET `/api/v1/customers/{id}/attendance`

## RBAC

OWNER / ADMIN / STAFF — check-in, check-out, read.

## Error codes

- ATTENDANCE_NOT_FOUND
- ATTENDANCE_ALREADY_CHECKED_IN
- ATTENDANCE_NOT_CHECKED_IN
- ATTENDANCE_ALREADY_CHECKED_OUT
- ATTENDANCE_ACCESS_DENIED

---

# Health & Readiness

Public probes (no JWT; not under `/api/v1`):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness — process is up |
| GET | `/ready` | Readiness — PostgreSQL `SELECT 1` (Redis/RabbitMQ placeholders until Phases 4–5) |
| GET | `/metrics` | Prometheus text exposition (Phase 3) |

Responses and errors include `x-request-id` / `x-correlation-id` headers. Error `meta` includes the same ids.

---

# Dashboard & Analytics APIs

Base path: `/api/v1/dashboard`

Read-only aggregations. All calculations use the tenant `timezone`. Date filters accept `preset` (`today` | `last_7_days` | `last_30_days` | `this_month` | `this_year`) or custom inclusive `from`/`to` (`YYYY-MM-DD` in tenant TZ).

**Ownership:** Prefer `dashboard-service` (port `3003`, DB `flowcommerce_dashboard`) via event projections. The monolith proxies to `DASHBOARD_SERVICE_URL` when set; otherwise it computes from the domain DB (dual-mode for local/e2e).

Direct service health: `GET http://localhost:3003/health`, `GET http://localhost:3003/ready`.

## Overview

GET `/api/v1/dashboard/overview`

Returns KPIs: customers, plans, subscription status counts, monthly/yearly net revenue (PAID payments including refunds as negative rows), outstanding DRAFT invoices, today’s check-ins, members currently inside, average daily attendance (last 30 days).

## Revenue

GET `/api/v1/dashboard/revenue` — query: preset | from + to

Returns: totalRevenue, paymentCount, refundCount, refundAmount, averagePayment, paymentMethodBreakdown, daily timeline.

## Members

GET `/api/v1/dashboard/members` — query: preset | from + to

Returns: newCustomers, churnedCustomers, active/inactive members, expiringIn7/30Days, renewalsDueIn7/30Days, topMembershipPlans.

## Attendance

GET `/api/v1/dashboard/attendance` — query: preset | from + to

Returns: today/week/month/range volumes, denied entries, busiestDay, busiestHour, averageVisitDurationMinutes, dailyBreakdown.

## Subscriptions

GET `/api/v1/dashboard/subscriptions` — query: preset | from + to

Returns: status counts, planDistribution, renewalRate, cancellationRate (lifecycle events in range).

## RBAC

| Endpoint | OWNER / ADMIN | STAFF |
| --- | --- | --- |
| overview | ✓ | ✓ |
| members | ✓ | ✓ |
| attendance | ✓ | ✓ |
| revenue | ✓ | ✗ |
| subscriptions | ✓ | ✗ |

## Performance notes

Composite indexes support dashboard scans: `Payment(tenantId, status, paidAt)`, `Attendance(tenantId, accessStatus, checkInTime)`, `Subscription(tenantId, status, endDate)`, `Customer(tenantId, createdAt)`. Service APIs are cache-key ready for Sprint 10 Redis.

---

# Notification Service

Base path (service): `http://localhost:3002`

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/health` | public |
| GET | `/ready` | public |
| GET | `/api/v1/notifications?tenantId=` | `x-internal-api-key` |

Consumes RabbitMQ `flowcommerce.events`: `payment.succeeded`, `payment.refunded`, `invoice.generated`, `subscription.activated`.

Owns database `flowcommerce_notifications` exclusively.

---

# Tenant APIs

GET

```
/api/v1/tenants/me
```

PATCH

```
/api/v1/tenants/me
```

---

# User APIs

GET

```
/api/v1/users
```

GET

```
/api/v1/users/{id}
```

POST

```
/api/v1/users
```

PATCH

```
/api/v1/users/{id}
```

DELETE

```
/api/v1/users/{id}
```

POST

```
/api/v1/users/{id}/reset-password
```

---

# Validation Rules

Every request must be validated.

Examples

Email

```
Valid email address
```

Password

```
Minimum 8 characters

Uppercase

Lowercase

Number

Special character
```

UUID

```
Must be valid UUID
```

---

# HTTP Status Codes

200

OK

201

Created

204

No Content

400

Bad Request

401

Unauthorized

403

Forbidden

404

Not Found

409

Conflict

422

Validation Failed

500

Internal Server Error

---

# API Versioning

Current

```
v1
```

Future

```
v2
```

Breaking changes require a new version.

---

# Security Requirements

Every protected endpoint:

- JWT required
- Tenant verified
- RBAC verified
- DTO validated

---

# Rate Limiting

Future

Authentication

5 requests/minute

Public APIs

100 requests/minute

Admin APIs

Higher limits

---

# Idempotency

Future

Financial endpoints should support Idempotency-Key headers to prevent duplicate payment processing.

---

# OpenAPI

Every endpoint should be documented using Swagger decorators.

Required

- Summary
- Description
- Request DTO
- Response DTO
- Status Codes
- Authentication

---

# API Design Principles

1. RESTful URLs
2. Consistent naming
3. Predictable responses
4. Strong validation
5. Secure by default
6. Versioned APIs
7. Backward compatibility where possible
8. Comprehensive documentation

---

# API Review Checklist

Before merging:

- Endpoint documented
- DTO created
- Validation added
- Authentication enforced
- Authorization enforced
- Tenant isolation verified
- Swagger updated
- Tests added
- Error responses documented

---

# Guiding Principle

> APIs are contracts. Once published, they should evolve carefully to avoid breaking clients while maintaining clarity and consistency.