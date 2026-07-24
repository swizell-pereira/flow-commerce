# FlowCommerce Feature Roadmap

Version: 1.0

---

# Vision

FlowCommerce will be built incrementally over 16 engineering sprints.

Each sprint delivers a complete, deployable feature while introducing new engineering concepts.

Every sprint should end with:

- Production-ready code
- Passing tests
- Updated documentation
- Working UI
- Git commit
- Code review

---

# Sprint Workflow

Every sprint follows the same structure.

Business Requirements

↓

Database Design

↓

API Design

↓

Backend Development

↓

Frontend Development

↓

Testing

↓

Documentation

↓

Code Review

↓

Deployment Ready

---

# Sprint 1

## Authentication & Tenant Registration

### Goal

Build secure authentication and tenant onboarding.

### Features

- Register Tenant
- Register Admin
- Login
- JWT Authentication
- Password Hashing
- Current User Endpoint
- Logout (Client Side)

### Backend

- Auth Module
- JWT Strategy
- Password Hashing
- Guards
- DTO Validation

### Frontend

- Login Page
- Register Page
- Dashboard Redirect
- Protected Routes

### Database

Tenant

User

### APIs

POST /auth/register

POST /auth/login

GET /auth/me

### Learning

- JWT
- Guards
- Authentication
- Password Security
- DTO Validation

Definition of Done

Authentication works end-to-end.

---

# Sprint 2

## Organization & User Management

### Features

- Tenant Profile
- Invite User
- Update User
- Disable User
- User Roles

### Database

User

Tenant

### APIs

GET /users

POST /users

PATCH /users/:id

DELETE /users/:id

### Learning

- RBAC
- Authorization
- Tenant Isolation

---

# Sprint 3

## Customer Management

### Features

- Create Customer
- Update Customer
- Search
- Pagination
- Archive Customer

### Database

Customer

### APIs

GET /customers

POST /customers

PATCH /customers/:id

DELETE /customers/:id

### Learning

- Pagination
- Filtering
- Search
- Soft Delete
- Focused domain services (validation / search / access policy)

Status: Implemented

---

# Sprint 4

## Membership Plans

### Features

- Create / update / archive plans
- Duration units (DAY, WEEK, MONTH, YEAR)
- Pricing (price, joining fee, tax)
- Freeze / cancellation policy fields
- Search, filter, pagination

### Database

MembershipPlan (complete)

### APIs

CRUD `/api/v1/membership-plans`

### Learning

- Domain Modeling
- Validation
- Business Rules
- Focused domain services

Status: Implemented

---

# Sprint 5

## Subscriptions (lifecycle)

### Features

- Purchase membership
- Renew
- Freeze / unfreeze
- Cancel
- Upgrade / downgrade
- Pricing snapshots + lifecycle event history
- Expiry status support (job in a later sprint)

### Database

Subscription (complete)

SubscriptionLifecycleEvent

### APIs

Lifecycle endpoints under `/api/v1/subscriptions`

### Learning

- Transactions
- Date Calculations
- State machines
- Business Logic

Status: Implemented

---

# Sprint 6

## Payments & Invoicing

### Features

- Record payment (PENDING / PAID / FAILED)
- Automatic invoice generation on PAID
- Refund (compensating payments)
- Void pending payments
- Financial event audit trail
- Subscription activation / renewal via payment

### Database

Payment

Invoice

InvoiceSequence

FinancialEvent

### APIs

`/api/v1/payments` workflows + `/api/v1/invoices` read

### Learning

- Financial Data
- Transactions
- Immutable audit trails

Status: Implemented

---

# Sprint 7

## Attendance & Check-ins

### Features

- Member check-in / check-out
- Access validation against active subscription
- Plan visit limits (`maxVisitsPerDay`) and in-gym capacity (`maxActiveMembers`)
- Denied-entry audit trail + attendance events

### Database

Attendance

AttendanceEvent

### APIs

`/api/v1/attendance` workflows + `/api/v1/customers/:id/attendance`

### Learning

- Real-time constraints
- Plan limit enforcement
- Access control state machines

Status: Implemented

---

# Sprint 8

## Reporting & Dashboard

### Features

- KPIs (active members, revenue, expiring subscriptions)
- Operational dashboards
- Revenue / member / attendance / subscription analytics endpoints
- Timezone-aware ranges (`today`, rolling windows, month/year, custom)
- STAFF: overview + members + attendance; OWNER/ADMIN: full including revenue & subscriptions

### Learning

- Aggregations
- Read models

### Status

Implemented (`GET /api/v1/dashboard/*`). Redis caching deferred to Sprint 10.

---

# Sprint 9

## Notifications

### Features

- Email Notifications
- Membership Expiry
- Payment Confirmation
- Welcome Email

### Status

**Extracted as `apps/notification-service`:** RabbitMQ consumer for payment/invoice/subscription events; delivery log DB `flowcommerce_notifications`; SMTP provider still stubbed (marks SENT).

**Also extracted:** `apps/dashboard-service` (analytics projections + `/api/v1/dashboard/*`, DB `flowcommerce_dashboard`). See `docs/microservices/migrations/dashboard-service.md`.

**Also extracted:** `apps/attendance-service` (check-in/out + access audit, DB `flowcommerce_attendance`). See `docs/microservices/migrations/attendance-service.md`.

**Also extracted:** `apps/payment-service` (payments + invoices, DB `flowcommerce_payments`). See `docs/microservices/migrations/payment-service.md`.

**Also extracted:** `apps/subscription-service` (plans + subscriptions + payment activation, DB `flowcommerce_subscriptions`). See `docs/microservices/migrations/subscription-service.md`.

**Also extracted:** `apps/customer-service` (CRM customers, DB `flowcommerce_customers`). See `docs/microservices/migrations/customer-service.md`.

### Learning

- Email Services
- Background Jobs
- Notification Design

---

# Sprint 10

## Redis

### Features

- Dashboard Cache
- Tenant Settings Cache
- Frequently Used Data

### Status

**Phase 4 (Ops Track):** `RedisModule` + `RedisService` (`ioredis`). Dashboard overview + tenant timezone cached (30s / 300s). Compose ships Redis; `/ready` reports redis status when `REDIS_URL` is set.

### Learning

- Redis
- Cache Invalidation
- Performance

---

# Sprint 11

## RabbitMQ

### Features

- Event Publishing
- Event Consumers
- Async Notifications
- Async Invoice Generation

### Events

CustomerRegistered

SubscriptionCreated

PaymentCompleted

InvoiceGenerated

### Status

**Phase 5 (Ops Track):** In-monolith domain event bus (`EventEmitter2`) + RabbitMQ topic exchange `flowcommerce.events`. **Payment no longer activates subscriptions in the same DB transaction** — publishes `PaymentSucceeded`; `PaymentSucceededListener` activates/renews. Also publishes `InvoiceGenerated`, `PaymentRefunded`, `SubscriptionActivated`.

### Learning

- Event Driven Architecture
- Pub/Sub
- Message Queues

---

# Sprint 12

## Docker

### Features

Dockerize

- API
- Web
- PostgreSQL
- Redis
- RabbitMQ

Create

docker-compose.yml

### Status

**Phase 1 (Ops Track) started:** multi-stage Dockerfiles, `infrastructure/docker/docker-compose.yml`, `/health` + `/ready`, `.env.example` templates. Redis/RabbitMQ containers are up in compose; application wiring is Phases 4–5.

### Learning

- Containers
- Networking
- Environment Variables

---

# Sprint 13

## CI/CD

### Features

GitHub Actions

Lint

Tests

Docker Build

Deployment Pipeline

### Status

**Phase 2 (Ops Track):** `.github/workflows/ci.yml` — lint, unit+coverage, e2e, Prisma migrate + drift check, OpenAPI generation, Nest/Next build, Docker image builds.

### Learning

- DevOps
- Automation
- Continuous Integration

---

# Sprint 14

## AWS Deployment

### Services

- EC2
- RDS
- S3
- CloudFront
- Route53

### Learning

- Cloud Deployment
- Infrastructure
- Scaling

---

# Sprint 15

## Kubernetes

### Features

- Pods
- Deployments
- Services
- Ingress
- ConfigMaps
- Secrets

### Learning

- Orchestration
- Scaling
- High Availability

---

# Sprint 16

## Microservices Migration

Extract

- Auth
- Customers
- Payments
- Notifications

Introduce

- API Gateway
- Service Discovery
- Independent Deployment
- Distributed Logging

### Learning

- Distributed Systems
- Service Communication
- Scalability

---

# Stretch Goals

These are optional enhancements after Sprint 16.

## Mobile App

React Native

---

## Audit Logs

Track every important business action.

---

## File Uploads

Profile Photos

Documents

Invoices

---

## Search

Full-text search using PostgreSQL.

---

## Feature Flags

Enable or disable features per tenant.

---

## Subscription Billing

Recurring billing engine.

---

## Public API

REST API

API Keys

Rate Limiting

---

## Webhooks

Notify external systems when important events occur.

---

## Multi-language Support

Internationalization (i18n).

---

## Advanced Analytics

Revenue trends

Churn

Customer Lifetime Value

Forecasting

---

# Definition of Done

Every sprint is complete only when:

- Business requirements are implemented.
- Database migrations are complete.
- APIs are documented.
- Frontend is functional.
- Validation is implemented.
- Authorization is enforced.
- Tenant isolation is verified.
- Tests pass.
- Documentation is updated.
- Code review is approved.
- Feature is deployable.

---

# Success Criteria

By the end of Sprint 16, FlowCommerce should demonstrate:

- Production-grade NestJS architecture
- Production-grade Next.js architecture
- Multi-tenant SaaS design
- Secure authentication and authorization
- Clean REST APIs
- Prisma best practices
- PostgreSQL data modeling
- Dockerized deployment
- CI/CD automation
- Redis caching
- RabbitMQ event-driven communication
- AWS deployment
- Kubernetes orchestration
- Microservices migration strategy

The project should be suitable for demonstrating senior-level full-stack engineering skills in interviews and as a portfolio project.