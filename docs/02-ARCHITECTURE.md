# FlowCommerce Architecture

Version: 1.0

---

# Purpose

This document describes the overall architecture of FlowCommerce.

It explains:

- System design
- Module boundaries
- Request lifecycle
- Authentication
- Authorization
- Multi-tenancy
- Database architecture
- Scaling strategy
- Deployment evolution

This document is the source of truth for architectural decisions.

---

# Architecture Goals

The platform must be:

- Maintainable
- Scalable
- Secure
- Modular
- Testable
- Easy to understand

The architecture should allow new business domains to be added without modifying the platform core.

---

# High-Level Architecture

```text
                   Browser

                      │

                      ▼

              Next.js Web App

                      │

          HTTPS / REST API

                      │

                      ▼

               NestJS Backend

                      │

          Business Modules

      ┌────────┬────────┬────────┐
      │        │        │        │
    Auth    Customer   Billing  Payment
      │        │        │        │
      └────────┴────────┴────────┘

                      │

                    Prisma

                      │

                 PostgreSQL
```

---

# Architectural Style

Current architecture:

Modular Monolith

Future architecture:

Microservices

Reason:

The project does not yet require distributed systems.

Starting with a modular monolith reduces complexity while preserving clear module boundaries.

Modules can later be extracted into independent services.

---

# Core Business Domains

Core Platform

- Authentication
- Tenant Management
- User Management
- Customers
- Membership Plans
- Subscriptions
- Payments
- Invoices
- Notifications
- Analytics

Future Modules

- Check-in
- Trainer Management
- Attendance
- CRM
- Loyalty Program
- Mobile App APIs

---

# Repository Layout

```text
flow-commerce/

apps/

    api/

    web/

docs/

.cursor/
```

Backend

```text
src/

common/

config/

database/

modules/

    auth/

    tenants/

    users/

    customers/

    membership-plans/

    subscriptions/

    payments/

    invoices/

    notifications/
```

Frontend

```text
app/

components/

features/

hooks/

providers/

services/

types/

utils/
```

---

# Module Independence

Every module owns:

- Controller
- Service
- DTOs
- Validation
- Business Rules

Modules should communicate only through exported services.

Never access another module's Prisma queries directly.

Good

CustomerService

↓

SubscriptionService

Bad

SubscriptionController

↓

CustomerRepository

---

# Architecture Quality Conventions

These conventions apply to every domain module (customers, membership-plans, subscriptions, and future payments).

## Module layout (domain-oriented)

```text
module/
  controllers/
  dto/
  mappers/
  policies/
  services/
  constants/
  types/
  *.module.ts
```

Keep the facade service thin. Put workflows, validation, search, and pricing in focused collaborators.

## Shared utilities (`src/common/`)

| Utility | Purpose |
|---------|---------|
| `role-access.util` | `assertStaffOrAbove` / `assertOwnerOrAdmin` |
| `prisma-query.util` | `notDeleted`, `tenantNotDeletedWhere`, `buildOrderBy`, `buildSearchFilter` |
| `tenant-write.util` | Tenant-scoped `updateMany` + refetch |
| `prisma-errors.util` | Map Prisma `P2002` → ConflictException |
| `soft-delete.util` | Rename unique fields on soft delete |
| `decimal.util` / `money.util` | Response decimals + payable amount |
| `live-subscription.constants` | PENDING/ACTIVE/FROZEN status set |

## Mappers

- Use `Omit<Entity, 'createdBy' \| 'updatedBy' \| 'deletedAt'>` (or stricter `Pick`) for safe response shapes.
- Money fields always serialize via `decimalToString`.

## Prisma writes

- Reads: always `tenantId` + `notDeleted()`.
- Updates/soft-deletes: use `updateTenantScoped` (or equivalent `updateMany` with `id + tenantId + deletedAt: null`).
- Soft-delete unique fields with `uniqueSafeDeletedValue` so values can be reused.
- Catch `P2002` with `throwIfUniqueConstraint`.

## Transactions

- Multi-step writes (entity + lifecycle event) must use `$transaction`.
- Eligibility / capacity checks that gate creates must run **inside** the same transaction.

## Tests

- Unit specs colocated under `services/*.spec.ts`.
- E2E suites under `test/` bootstrap via `test/helpers/create-e2e-app.ts` and `seedOwnerStaffAndPeerTenant`.

---

# Request Lifecycle

```text
Client

↓

Next.js

↓

Axios

↓

NestJS Controller

↓

ValidationPipe

↓

Guard

↓

Service

↓

Prisma

↓

PostgreSQL

↓

Service

↓

Controller

↓

Client
```

Each layer has one responsibility.

---

# Authentication Flow

```text
Register

↓

Validate DTO

↓

Hash Password

↓

Create Tenant

↓

Create User

↓

Generate JWT

↓

Return Access Token
```

Login

```text
Email

↓

Find User

↓

Compare Password

↓

Generate JWT

↓

Return Token
```

---

# Authorization Flow

```text
Incoming Request

↓

JWT Guard

↓

Extract User

↓

Roles Guard

↓

Controller

↓

Service

↓

Database
```

Only authenticated users reach business logic.

---

# Multi-Tenancy

Every request belongs to a Tenant.

```text
Tenant

│

├── Users

├── Customers

├── Membership Plans

├── Subscriptions

├── Payments

└── Invoices
```

Every query must filter using:

tenantId

Never expose data across tenants.

This rule is mandatory.

---

# Database Architecture

Current Database

PostgreSQL

ORM

Prisma

Entity Flow

```text
Tenant

↓

Users

↓

Customers

↓

Membership Plans

↓

Subscriptions

↓

Payments

↓

Invoices
```

Every entity stores:

- id
- tenantId (where applicable)
- createdAt
- updatedAt

---

# Primary Relationships

Tenant

1

↓

Many Users

Tenant

1

↓

Many Customers

Customer

1

↓

Many Subscriptions

Membership Plan

1

↓

Many Subscriptions

Subscription

1

↓

Many Payments

Payment

1

↓

One Invoice

---

# Dependency Flow

```text
Controller

↓

Service

↓

Repository (Prisma)

↓

Database
```

Controllers never communicate directly with the database.

---

# Error Flow

```text
Database Error

↓

Service

↓

Domain Exception

↓

Exception Filter

↓

HTTP Response
```

Internal errors should never be exposed.

---

# Validation Flow

```text
HTTP Request

↓

DTO

↓

ValidationPipe

↓

Controller

↓

Service
```

Invalid requests never reach business logic.

---

# Security Layers

Layer 1

HTTPS

↓

Layer 2

JWT Authentication

↓

Layer 3

RBAC

↓

Layer 4

Tenant Isolation

↓

Layer 5

DTO Validation

↓

Layer 6

Database Constraints

Defense in depth.

---

# Caching Strategy

Current

No caching.

Future

Redis.

Cache candidates

- Membership plans
- Dashboard metrics
- Tenant settings
- Frequently accessed reference data

Never cache sensitive user information without a clear invalidation strategy.

---

# Asynchronous Processing

Current

Synchronous requests.

Future

RabbitMQ.

Events

Customer Registered

↓

Subscription Created

↓

Payment Received

↓

Invoice Generated

↓

Notification Sent

Each event becomes independently processable.

---

# Notification Architecture

Future

```text
Payment Success

↓

RabbitMQ

↓

Notification Worker

↓

Email

SMS

Push Notification
```

Notification delivery should not block API responses.

---

# Deployment Architecture

Development

```text
Next.js

↓

NestJS

↓

PostgreSQL
```

Production Phase 1

```text
Load Balancer

↓

Next.js

↓

NestJS

↓

PostgreSQL
```

Production Phase 2

```text
Load Balancer

↓

Next.js

↓

API

↓

Redis

↓

RabbitMQ

↓

PostgreSQL
```

Production Phase 3

```text
Load Balancer

↓

Kubernetes

↓

Microservices

↓

Redis

↓

RabbitMQ

↓

Managed PostgreSQL
```

---

# Logging Architecture

Application Logs

↓

Structured Logger

↓

Cloud Logging

↓

Monitoring Dashboard

Future

- Pino
- OpenTelemetry
- Grafana
- Prometheus

---

# Monitoring

Track

- Response time
- Error rate
- Database latency
- Queue depth
- Memory
- CPU
- Request throughput

---

# CI/CD Pipeline

```text
Developer

↓

GitHub

↓

Pull Request

↓

Tests

↓

Lint

↓

Build

↓

Docker Image

↓

Deploy

↓

Smoke Tests
```

No deployment without passing automated checks.

---

# Evolution Strategy

Phase 1

Modular Monolith

↓

Phase 2

Redis

↓

Phase 3

RabbitMQ

↓

Phase 4

Docker

↓

Phase 5

AWS

↓

Phase 6

Kubernetes

↓

Phase 7

Microservices

Each phase solves a real scaling or operational problem before introducing additional complexity.

---

# Architectural Principles

1. Simplicity over complexity.
2. Clear module boundaries.
3. Business logic belongs in services.
4. Controllers remain thin.
5. Every request is validated.
6. Every request is authenticated unless explicitly public.
7. Every database query is tenant-aware.
8. Prefer composition over inheritance.
9. Optimize after measuring.
10. Document architectural decisions.

---

# Architecture Decision Record (ADR) Policy

Any significant architectural change must be documented as an ADR.

Examples:

- Switching authentication strategy
- Introducing Redis
- Moving to event-driven architecture
- Splitting a module into a microservice
- Changing ORM or database

Each ADR should include:

- Context
- Decision
- Alternatives considered
- Consequences
- Date
- Status

This creates a clear historical record of why architectural choices were made.

---

# Guiding Principle

> Build today's solution so that tomorrow's growth requires extension, not rewrites.