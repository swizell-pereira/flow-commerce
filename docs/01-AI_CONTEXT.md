# FlowCommerce AI Context

Version: 1.0

---

# 1. Project Vision

FlowCommerce is a production-grade, multi-tenant SaaS platform built to demonstrate enterprise software engineering practices.

Although the first implementation targets gym management, the platform is intentionally designed so additional business domains (salons, yoga studios, swimming academies, coaching centers, etc.) can be added without changing the core architecture.

The project emphasizes:

- Clean Architecture
- Maintainability
- Scalability
- Security
- Testability
- Developer Experience

This repository is intended to resemble a real production application rather than a tutorial project.

---

# 2. Engineering Philosophy

Every engineering decision should prioritize:

1. Readability over cleverness.
2. Maintainability over speed.
3. Simplicity before abstraction.
4. Explicit code over implicit behavior.
5. Composition over inheritance.
6. Small focused modules.
7. Strong typing everywhere.
8. Secure defaults.
9. Automated validation.
10. Continuous refactoring.

If a solution is difficult to explain, it is probably too complex.

---

# 3. Product Goals

The platform allows organizations to manage customers, subscriptions, memberships, billing and payments.

Initial domain:

- Gym Management

Future domains:

- Yoga Studio
- Swimming Academy
- Salon
- Personal Coaching
- Fitness Franchise

Every organization is treated as a Tenant.

---

# 4. Core Principles

## Production First

Never implement temporary solutions.

Avoid hacks.

Every implementation should be capable of running in production.

---

## Clean Code

Functions should do one thing.

Classes should have one responsibility.

Modules should represent business capabilities.

---

## SOLID

Follow SOLID principles whenever practical.

Avoid tightly coupled modules.

---

## Security First

Never trust client input.

Validate every request.

Sanitize every payload.

Hash every password.

Never expose sensitive information.

---

## Performance

Avoid unnecessary database queries.

Avoid N+1 problems.

Prefer pagination.

Load only required data.

---

# 5. Technology Stack

Frontend

- Next.js
- TypeScript
- React
- React Query
- Tailwind CSS
- Shadcn UI
- React Hook Form
- Zod

Backend

- NestJS
- Prisma ORM
- PostgreSQL
- Passport
- JWT
- Bcrypt

Infrastructure

- Docker
- Redis
- RabbitMQ
- AWS
- Kubernetes

---

# 6. Repository Structure

flow-commerce/

apps/

- api
- web

docs/

.cursor/

Future packages may be introduced when shared code becomes necessary.

---

# 7. Coding Standards

Always use TypeScript strict mode.

Never use any.

Prefer interfaces for contracts.

Prefer enums for fixed values.

Prefer descriptive names.

Bad

user.ts

Good

user-profile.service.ts

Bad

data

Good

membershipPlan

Bad

temp

Good

subscriptionStartDate

Avoid abbreviations unless universally understood.

# 8. Backend Standards

## Architecture

The backend follows a Modular Monolith architecture.

Each business capability is implemented as an independent module.

Example:

src/

modules/

- auth
- tenants
- users
- customers
- membership-plans
- subscriptions
- payments
- invoices
- notifications

common/

config/

database/

No module should directly depend on another module's internal implementation.

Always communicate through exported services.

---

## Controllers

Controllers should only:

- Receive requests
- Validate input
- Call services
- Return responses

Controllers must never contain business logic.

Bad

Controller calculates subscription price.

Good

Controller calls SubscriptionService.

---

## Services

Services contain business logic.

Services should:

- Be small
- Be testable
- Have one responsibility

Avoid massive services.

If a service grows beyond approximately 400 lines, consider splitting responsibilities.

---

## Dependency Injection

Always inject dependencies.

Never instantiate classes manually.

Good

constructor(
private readonly prisma: PrismaService
){}

Bad

const prisma = new PrismaClient()

---

## Transactions

Whenever multiple database writes must succeed together, use Prisma transactions.

Example

Create Tenant

↓

Create Admin User

↓

Create Default Membership

↓

Commit

If any step fails, rollback everything.

---

# 9. Frontend Standards

## Architecture

Use feature-based organization.

Example

features/

auth/

customers/

dashboard/

subscriptions/

Each feature owns:

- components
- hooks
- services
- types
- validation

---

## Components

Prefer Server Components.

Use Client Components only when necessary.

Reasons for client components:

- Forms
- Browser APIs
- State management
- Event handlers

---

## State Management

Server State

Use React Query.

Client State

Use React Context only when necessary.

Avoid unnecessary global state.

---

## Forms

All forms use:

- React Hook Form
- Zod

Never manually validate forms.

---

## Styling

Use Tailwind CSS.

Never use inline styles.

Prefer reusable UI components.

---

## UI Components

Business logic should never exist inside reusable UI components.

Buttons should not know about APIs.

Dialogs should not call Prisma.

Components should receive data through props.

---

# 10. Folder Structure

Backend

src/

common/

config/

database/

modules/

auth/

users/

customers/

membership-plans/

subscriptions/

payments/

Frontend

app/

components/

features/

hooks/

lib/

providers/

services/

types/

utils/

Avoid deeply nested folders.

Keep structures predictable.

---

# 11. DTO Standards

Every endpoint must have DTOs.

Never accept raw request bodies.

Good

CreateUserDto

UpdateCustomerDto

LoginDto

RegisterTenantDto

Bad

@Post()

create(@Body() body: any)

Every DTO must use class-validator decorators.

Example

- IsEmail
- IsString
- MinLength
- MaxLength
- IsUUID
- IsOptional

---

# 12. Validation

ValidationPipe is mandatory.

Configuration

- whitelist = true
- transform = true
- forbidNonWhitelisted = true

Never trust frontend validation.

Always validate again on the backend.

---

# 13. Naming Conventions

Modules

Singular business names.

Examples

auth

user

customer

subscription

Files

customer.service.ts

customer.controller.ts

customer.module.ts

customer.repository.ts

DTOs

CreateCustomerDto

UpdateCustomerDto

RegisterDto

Response DTOs end with:

ResponseDto

Interfaces

Prefix with I only when defining external contracts.

Enums

PascalCase.

Enum members

UPPER_CASE.

Variables

camelCase

Classes

PascalCase

Constants

UPPER_SNAKE_CASE

---

# 14. Error Handling

Never expose internal errors.

Never expose stack traces.

Throw meaningful HTTP exceptions.

Examples

Bad Request

Unauthorized

Forbidden

Not Found

Conflict

Internal Server Error

Create reusable exception messages.

Example

Customer already exists.

Membership plan not found.

Subscription has expired.

Avoid generic messages like:

Something went wrong.

---

# 15. Logging

Use NestJS Logger.

Log:

- Application startup
- Authentication
- Payments
- Errors
- External API calls

Never log:

- Passwords
- JWTs
- Credit card numbers
- Sensitive personal information

Future enhancement:

Replace default logger with structured logging (e.g., Pino or Winston) and centralized log aggregation.

# 16. Authentication Standards

Authentication identifies **who** the user is.

FlowCommerce uses:

- JWT Access Tokens
- Bcrypt Password Hashing
- Passport JWT Strategy

Future enhancements:

- Refresh Tokens
- Email Verification
- Password Reset
- Multi-Factor Authentication (MFA)

Passwords must never be stored in plain text.

Always hash passwords before saving them.

Never return password hashes in API responses.

---

# 17. Authorization Standards

Authorization determines **what** a user is allowed to do.

Current Roles:

- SUPER_ADMIN
- OWNER
- ADMIN
- STAFF
- CUSTOMER

Authorization is implemented using Role-Based Access Control (RBAC).

Examples:

SUPER_ADMIN

- Manage all tenants
- View platform analytics
- Suspend tenants

OWNER

- Full tenant administration
- Manage users and roles
- Update organization profile

ADMIN

- Manage users
- Manage memberships
- Manage subscriptions
- Manage payments
- View reports

STAFF

- Day-to-day operations within assigned permissions
- View own profile

CUSTOMER

- View profile
- Manage own subscription
- View invoices

Never authorize actions on the frontend alone.

The backend is the source of truth.

---

# 18. Multi-Tenancy

FlowCommerce is a multi-tenant SaaS application.

Every organization is a Tenant.

Every business record belongs to a tenant.

Example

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

Every query must be tenant-aware.

Never return data belonging to another tenant.

Example

Bad

Find all customers.

Good

Find customers where tenantId equals current user's tenantId.

Tenant isolation is a critical security requirement.

---

# 19. Database Standards

Database: PostgreSQL

ORM: Prisma

Primary Keys

UUIDs for all business entities.

Every table should include:

- id
- createdAt
- updatedAt

Soft delete may be introduced later for selected entities.

Use foreign keys to maintain referential integrity.

Avoid duplicate data.

Normalize first.

Denormalize only after identifying performance bottlenecks.

---

# 20. API Standards

REST conventions:

GET

Retrieve resources.

POST

Create resources.

PUT

Replace resources.

PATCH

Partially update resources.

DELETE

Remove resources.

Resource examples:

/auth/login

/auth/register

/customers

/customers/:id

/subscriptions

/payments

/invoices

Use nouns instead of verbs.

Bad

/createCustomer

Good

POST /customers

API responses should be consistent.

Success

{
  "success": true,
  "data": {}
}

Error

{
  "success": false,
  "message": "Customer not found"
}

Future versions may adopt a standard response wrapper across all endpoints.

---

# 21. Security Guidelines

Always validate input.

Always hash passwords.

Always verify JWTs.

Never trust IDs received from clients.

Always verify tenant ownership.

Use HTTPS in production.

Enable CORS only for trusted origins.

Sanitize user input.

Use parameterized database queries through Prisma.

Never expose stack traces.

Never expose internal implementation details.

Secrets must never be committed to Git.

Use environment variables for:

- Database URL
- JWT Secret
- API Keys
- SMTP Credentials

---

# 22. Performance Guidelines

Avoid unnecessary database queries.

Select only required fields.

Use pagination for list endpoints.

Implement database indexes for frequently queried columns.

Avoid loading large collections into memory.

Cache frequently accessed data when Redis is introduced.

Optimize before scaling horizontally.

Measure performance before making assumptions.

---

# 23. Testing Strategy

Testing Pyramid

Unit Tests

- Services
- Utilities
- Guards

Integration Tests

- Database
- Prisma
- Authentication

End-to-End Tests

- Complete user flows
- Authentication
- Customer lifecycle
- Subscription lifecycle

Critical business logic should always have automated tests.

Avoid testing framework internals.

Test behavior, not implementation.

---

# 24. Git Workflow

Branch Naming

feature/authentication

feature/customers

bugfix/login

refactor/payment-service

Commit Messages

feat(auth): implement tenant registration

fix(customer): prevent duplicate email

refactor(subscription): simplify renewal logic

docs(ai): update engineering handbook

Keep commits focused.

One logical change per commit.

---

# 25. Code Review Checklist

Before merging, verify:

- Code follows architecture.
- Business logic is not in controllers.
- DTO validation exists.
- Errors are handled correctly.
- Authorization is enforced.
- Tenant isolation is maintained.
- Naming is clear.
- No duplicated logic.
- No hardcoded values.
- Tests pass.
- Documentation is updated.

---

# 26. AI Collaboration Guidelines

AI assistants (Cursor, ChatGPT, or others) must follow this document.

When implementing features:

1. Read all relevant documentation before writing code.
2. Explain architectural decisions before implementation.
3. Generate production-ready code only.
4. Do not introduce new libraries without justification.
5. Follow existing project patterns.
6. Prefer consistency over novelty.
7. If requirements conflict with architecture, stop and ask for clarification.
8. Update documentation when architecture changes.

AI should act as an experienced software engineer, not as a tutorial generator.

---

# 27. Future Architecture

Current Architecture

Next.js

↓

NestJS

↓

Prisma

↓

PostgreSQL

Future Evolution

Redis

↓

RabbitMQ

↓

Docker

↓

CI/CD

↓

AWS

↓

Kubernetes

↓

Microservices

The system should evolve incrementally.

Do not introduce distributed systems until the modular monolith reaches its natural scaling limits.

---

# Definition of Done

A feature is complete only when:

- Business requirements are satisfied.
- Code follows project standards.
- DTO validation is implemented.
- Authorization is enforced.
- Tenant isolation is verified.
- Error handling is complete.
- Tests pass.
- Documentation is updated.
- Code review is complete.
- The feature is deployable without additional changes.

---

# Guiding Principle

> Build software that your future self—and your teammates—will enjoy maintaining.

Every line of code should improve the long-term quality of the platform.