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
- isActive
- createdAt
- updatedAt

Relationships

Tenant

↓

Many Users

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

ADMIN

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
- isActive
- createdAt
- updatedAt

Indexes

email

tenantId

role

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
- gender
- dateOfBirth
- emergencyContact
- joinedAt
- status
- createdAt
- updatedAt

Relationships

Customer

↓

Many Subscriptions

Indexes

tenantId

email

phone

status

---

# MembershipPlan

Purpose

Represents plans sold by a tenant.

Fields

- id
- tenantId
- name
- description
- durationDays
- price
- isActive
- createdAt
- updatedAt

Relationships

MembershipPlan

↓

Many Subscriptions

Indexes

tenantId

isActive

---

# Subscription

Purpose

Connects a customer to a membership plan.

Fields

- id
- tenantId
- customerId
- membershipPlanId
- startDate
- endDate
- status
- autoRenew
- createdAt
- updatedAt

Relationships

Customer

↓

Many Subscriptions

MembershipPlan

↓

Many Subscriptions

Subscription

↓

Many Payments

Indexes

tenantId

customerId

status

endDate

---

# Payment

Purpose

Represents a financial transaction.

Fields

- id
- tenantId
- subscriptionId
- amount
- currency
- paymentMethod
- paymentStatus
- paymentDate
- transactionReference
- createdAt
- updatedAt

Relationships

Subscription

↓

Many Payments

Payment

↓

One Invoice

Indexes

tenantId

subscriptionId

paymentDate

paymentStatus

---

# Invoice

Purpose

Represents proof of payment.

Fields

- id
- tenantId
- paymentId
- invoiceNumber
- totalAmount
- issueDate
- dueDate
- status
- pdfUrl
- createdAt
- updatedAt

Indexes

tenantId

invoiceNumber

paymentId

Unique

invoiceNumber

---

# Enums

UserRole

- SUPER_ADMIN
- ADMIN
- CUSTOMER

SubscriptionStatus

- ACTIVE
- EXPIRED
- CANCELLED
- PAUSED

PaymentStatus

- PENDING
- SUCCESS
- FAILED
- REFUNDED

PaymentMethod

- CASH
- CARD
- UPI
- BANK_TRANSFER

InvoiceStatus

- DRAFT
- PAID
- CANCELLED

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

Create Payment

↓

Create Invoice

---

Refund Payment

↓

Update Payment

↓

Update Invoice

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