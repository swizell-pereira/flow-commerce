# FlowCommerce Database Design

Version: 1.0

---

# Purpose

This document defines the database architecture for FlowCommerce.

It is the single source of truth for:

- Database design
- Relationships
- Naming conventions
- Constraints
- Indexes
- Prisma modeling
- Future migrations

---

# Database Technology

Database

- PostgreSQL

ORM

- Prisma

Reasons

- Strong relational integrity
- ACID transactions
- Excellent indexing
- Mature ecosystem
- First-class Prisma support

---

# Design Principles

The database should be:

- Normalized
- Consistent
- Predictable
- Tenant-aware
- Easy to extend

Every table should represent one business concept.

Avoid duplicate data.

Prefer foreign keys over duplicated values.

---

# Naming Conventions

Tables

Singular

Good

User

Customer

Tenant

Subscription

MembershipPlan

Bad

Users

Customers

Columns

camelCase

Examples

firstName

lastName

createdAt

updatedAt

passwordHash

Foreign Keys

entityId

Examples

tenantId

customerId

subscriptionId

paymentId

---

# Common Columns

Every business table should contain

id

createdAt

updatedAt

Future

deletedAt (Soft Delete)

---

# UUID Strategy

Every entity uses UUID.

Example

id String @id @default(uuid())

Reason

- Safer public identifiers
- Easier distributed systems
- Better API design

---

# Entity Relationship Diagram

```text
Tenant
│
├──────────────┐
│              │
▼              ▼
User        Customer
                │
                ▼
        Subscription
          ▲        │
          │        ▼
MembershipPlan   Payment
                     │
                     ▼
                  Invoice
```

---

# Tenant

Purpose

Represents a business using FlowCommerce.

Fields

- id
- name
- email
- phone
- address
- timezone
- currency
- logo (URL)
- isActive
- createdAt
- updatedAt
- createdBy
- updatedBy
- deletedAt (Soft Delete)

Many Customers

Many Membership Plans

Many Subscriptions

Many Payments

Many Invoices

---

# User

Purpose

Represents anyone who can log in.

Roles

SUPER_ADMIN

OWNER

ADMIN

STAFF

CUSTOMER

Fields

- id
- tenantId
- firstName
- lastName
- email
- passwordHash
- role
- emailVerified
- lastLoginAt
- tokenVersion
- createdBy
- updatedBy
- deletedAt
- createdAt
- updatedAt

Unique

tenantId + email

Reason

Different tenants may use the same email address if the business model allows it. If global uniqueness is desired later, this can be revisited.

---

# Customer

Purpose

Represents a customer of a tenant.

Fields

- id
- tenantId
- firstName
- lastName
- email
- phone
- dateOfBirth
- gender
- address
- emergencyContactName
- emergencyContactPhone
- medicalNotes
- notes
- profilePhotoUrl
- status (ACTIVE, INACTIVE)
- joinedAt
- createdBy
- updatedBy
- deletedAt
- createdAt
- updatedAt

Relationships

Customer

↓

Many Subscriptions

Indexes

tenantId

email (unique with tenantId)

phone

status

deletedAt

tenantId + phone

tenantId + createdAt (dashboard new-member analytics)

Unique

tenantId + email

Soft delete renames `email` so the address can be reused after archive.

---

# MembershipPlan

Purpose

Represents plans sold by a tenant.

Fields

- id
- tenantId
- name
- description
- duration
- durationUnit (DAY, WEEK, MONTH, YEAR)
- price
- joiningFee
- currency
- status (ACTIVE, INACTIVE)
- maxVisitsPerDay
- maxActiveMembers
- freezeAllowed
- freezeDaysPerYear
- cancellationNoticeDays
- taxPercentage
- displayOrder
- createdBy
- updatedBy
- deletedAt
- createdAt
- updatedAt

Relationships

MembershipPlan

↓

Many Subscriptions

Indexes

tenantId

status

durationUnit

deletedAt

displayOrder

tenantId + displayOrder

tenantId + price

Unique

tenantId + name

Soft delete renames `name` so the plan name can be reused after archive.

---

# Subscription

Purpose

Connects a customer to a membership plan and owns the billing term lifecycle.

Fields

- id
- tenantId
- customerId
- membershipPlanId
- status (PENDING | ACTIVE | FROZEN | EXPIRED | CANCELLED)
- startDate
- endDate
- nextBillingDate
- planPrice (snapshotted)
- joiningFee (snapshotted; applied on initial purchase only)
- taxPercentage (snapshotted)
- amountPaid (price + joiningFee + tax for the current term)
- currency
- autoRenew
- freezeStartDate
- freezeEndDate
- freezeDaysUsedYear
- freezeUsageYear
- cancelledAt
- cancellationReason
- createdBy
- updatedBy
- deletedAt
- createdAt
- updatedAt

Business rules

- One PENDING / ACTIVE / FROZEN subscription per customer at a time.
- Plan pricing is copied onto the subscription so later plan edits do not rewrite history.
- Freeze pauses the membership clock: unfreeze extends `endDate` by days frozen.
- Upgrade / downgrade use immediate switch (new term from today + target plan duration; no proration in Sprint 5).
- Joining fee is charged only on create, not on renew / upgrade / downgrade.

Relationships

Customer

↓

Many Subscriptions

MembershipPlan

↓

Many Subscriptions

Subscription

↓

Many SubscriptionLifecycleEvents

Subscription

↓

Many Payments

Indexes

tenantId

customerId

membershipPlanId

status

endDate

deletedAt

tenantId + status

tenantId + customerId + status

tenantId + membershipPlanId + status

tenantId + startDate + endDate

tenantId + status + endDate (dashboard expiries / renewals)

---

# SubscriptionLifecycleEvent

Purpose

Append-only audit trail for renewals, freezes, cancellations, and plan changes.

Fields

- id
- tenantId
- subscriptionId
- eventType (CREATED | UPDATED | ACTIVATED | FROZEN | UNFROZEN | CANCELLED | RENEWED | UPGRADED | DOWNGRADED | EXPIRED)
- fromStatus
- toStatus
- fromPlanId
- toPlanId
- metadata (JSON)
- createdBy
- createdAt

Indexes

tenantId

subscriptionId

eventType

createdAt

tenantId + subscriptionId

---

# Payment

Purpose

Immutable financial record of money collected (or refunded) against a subscription.

Fields

- id
- tenantId
- subscriptionId
- customerId
- parentPaymentId (refunds only)
- amount
- taxAmount
- totalAmount
- currency
- paymentMethod (CASH | CARD | UPI | BANK_TRANSFER | OTHER)
- purpose (PURCHASE | RENEWAL | MANUAL | REFUND)
- transactionReference (unique per tenant when set)
- paymentGateway
- gatewayReference
- status (PENDING | PAID | FAILED | REFUNDED | VOIDED)
- discountAmount
- discountReason
- paidAt
- notes
- createdBy
- updatedBy
- createdAt
- updatedAt

Business rules

- Amounts are snapshotted from the subscription pricing snapshot (`amountPaid`), never from live plan prices.
- Successful PAID payment generates exactly one Invoice.
- Refunds create a compensating Payment (negative totals) and mark the original REFUNDED; subscription dates/status are unchanged.
- VOID only from PENDING (pre-settlement).
- Financial rows are not soft-deleted.

Relationships

Subscription → Many Payments  
Customer → Many Payments  
Payment → One Invoice (when PAID)  
Payment → Many refund Payments (parentPaymentId)

Indexes

tenantId, customerId, subscriptionId, status, paidAt, paymentMethod  
tenantId + status, tenantId + customerId, tenantId + paidAt, **tenantId + status + paidAt** (dashboard revenue)  
unique(tenantId, transactionReference)

---

# Invoice

Purpose

Proof of a successful payment. Generated automatically; not manually edited.

Fields

- id
- tenantId
- subscriptionId
- customerId
- paymentId (unique)
- invoiceNumber (unique per tenant; format INV-YYYY-######)
- issueDate
- dueDate
- subtotal
- taxAmount
- totalAmount
- currency
- status (DRAFT | PAID | CANCELLED | REFUNDED)
- createdBy
- updatedBy
- createdAt
- updatedAt

---

# InvoiceSequence

Per-tenant counter for invoice numbers (`tenantId`, `lastValue`).

---

# FinancialEvent

Append-only audit: PAYMENT_CREATED | PAYMENT_SUCCEEDED | PAYMENT_FAILED | PAYMENT_REFUNDED | PAYMENT_VOIDED | INVOICE_GENERATED.

---

# Attendance

Purpose

Records gym check-in / check-out visits and denied access attempts.

Fields

- id
- tenantId
- customerId
- subscriptionId (nullable on some denials)
- checkInTime
- checkOutTime
- accessStatus (ALLOWED | DENIED)
- denialReason
- attendedBy (staff user id)
- notes
- createdBy
- updatedBy
- createdAt
- updatedAt

Rules

- Open visit = ALLOWED + checkOutTime null (at most one per customer)
- DENIED rows are audit-only
- Visit limits counted from ALLOWED check-ins for the UTC calendar day

Indexes

tenantId, customerId, subscriptionId, accessStatus, checkInTime  
tenantId + customerId, tenantId + checkInTime, tenantId + accessStatus  
tenantId + accessStatus + checkInTime (dashboard attendance)  
tenantId + customerId + checkOutTime

---

# AttendanceEvent

Append-only: CUSTOMER_CHECKED_IN | CUSTOMER_CHECKED_OUT | ACCESS_DENIED

---

# Enums

UserRole

- SUPER_ADMIN
- OWNER
- ADMIN
- STAFF
- CUSTOMER

DurationUnit

- DAY
- WEEK
- MONTH
- YEAR

MembershipPlanStatus

- ACTIVE
- INACTIVE

SubscriptionStatus

- PENDING
- ACTIVE
- FROZEN
- EXPIRED
- CANCELLED

SubscriptionLifecycleEventType

- CREATED
- UPDATED
- ACTIVATED
- FROZEN
- UNFROZEN
- CANCELLED
- RENEWED
- UPGRADED
- DOWNGRADED
- EXPIRED

PaymentStatus

- PENDING
- PAID
- FAILED
- REFUNDED
- VOIDED

PaymentMethod

- CASH
- CARD
- UPI
- BANK_TRANSFER
- OTHER

PaymentPurpose

- PURCHASE
- RENEWAL
- MANUAL
- REFUND

InvoiceStatus

- DRAFT
- PAID
- CANCELLED
- REFUNDED

FinancialEventType

- PAYMENT_CREATED
- PAYMENT_SUCCEEDED
- PAYMENT_FAILED
- PAYMENT_REFUNDED
- PAYMENT_VOIDED
- INVOICE_GENERATED

AccessStatus

- ALLOWED
- DENIED

AccessDenialReason

- NO_ACTIVE_SUBSCRIPTION
- SUBSCRIPTION_EXPIRED
- SUBSCRIPTION_FROZEN
- SUBSCRIPTION_CANCELLED
- CUSTOMER_INACTIVE
- PLAN_INACTIVE
- ALREADY_CHECKED_IN
- VISIT_LIMIT_REACHED
- PLAN_CAPACITY_REACHED
- NOT_CHECKED_IN
- ALREADY_CHECKED_OUT

AttendanceEventType

- CUSTOMER_CHECKED_IN
- CUSTOMER_CHECKED_OUT
- ACCESS_DENIED

CustomerStatus

- ACTIVE
- INACTIVE

---

# Transactions

Transactions are mandatory when:

Create Tenant

↓

Create User

↓

Generate JWT

---

Create Subscription

↓

Create Payment (PAID)

↓

Create Invoice

↓

FinancialEvents + optional Subscription activate/renew

---

Refund Payment

↓

Compensating Payment + mark original/invoice REFUNDED

↓

FinancialEvent (subscription unchanged)

---

# Database Constraints

Use foreign keys.

Use unique constraints.

Use NOT NULL wherever possible.

Avoid nullable columns unless the field is genuinely optional.

---

# Indexing Strategy

Index

tenantId

On every tenant-owned table.

Index

email

For login.

Index

status

For filtering.

Index

createdAt

For reports.

Index

paymentDate

For finance reports.

Measure performance before adding additional indexes.

---

# Soft Delete Strategy

Phase 1

Hard delete where appropriate.

Future

Introduce

deletedAt

for

Customer

MembershipPlan

Subscription

This preserves historical records.

---

# Migration Strategy

Rules

- One migration per feature
- Never edit existing migrations
- Review generated SQL before applying
- Keep migrations reversible where practical

Migration Naming

init

add_customer_table

add_subscription_status

add_invoice_pdf

---

# Prisma Standards

One Prisma schema.

One Prisma Client.

Never instantiate PrismaClient directly.

Always use PrismaService.

Never execute raw SQL unless absolutely necessary.

Use transactions for related writes.

Prefer Prisma relations over manual joins.

---

# Future Database Evolution

Phase 1

PostgreSQL

↓

Phase 2

Redis Cache

↓

Phase 3

Read Replicas

↓

Phase 4

Partition Large Tables

↓

Phase 5

Database Sharding (only if justified)

---

# Database Review Checklist

Before merging:

- Relationships correct
- Indexes added where needed
- Constraints defined
- Tenant isolation preserved
- Migration reviewed
- Naming consistent
- Transactions used appropriately
- No duplicated data
- Prisma schema updated
- Documentation updated

---

# Guiding Principle

> The database is the foundation of the platform. Design it for correctness first, optimize it with evidence, and evolve it carefully.