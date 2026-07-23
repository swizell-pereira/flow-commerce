# ADR-0001: Start with a Modular Monolith

Status: Accepted

Date: 2026-07-23

---

# Context

FlowCommerce is intended to become a production-grade multi-tenant SaaS platform.

Future versions will include:

- Redis
- RabbitMQ
- Docker
- AWS
- Kubernetes
- Microservices

Although the final architecture will likely become distributed, introducing distributed systems at the beginning would significantly increase complexity.

The project currently has:

- One development team
- One deployment unit
- Shared database
- Shared codebase

---

# Problem

Should FlowCommerce start as a Microservices Architecture or as a Modular Monolith?

---

# Decision

FlowCommerce will start as a Modular Monolith.

Every business capability will be implemented as an independent module inside one NestJS application.

Modules include:

- Auth
- Tenant
- User
- Customer
- Membership
- Subscription
- Payment
- Invoice
- Notification

Each module owns:

- Controllers
- Services
- DTOs
- Validation
- Business Rules

---

# Why

Benefits

- Easier development
- Easier debugging
- Easier deployment
- Strong module boundaries
- Faster feature delivery
- Lower infrastructure cost

The modular design also prepares the project for future extraction into microservices.

---

# Alternatives Considered

## Microservices

Pros

- Independent deployment
- Independent scaling
- Technology flexibility

Cons

- Service discovery
- API Gateway
- Network failures
- Distributed transactions
- Eventual consistency
- Higher operational complexity

Rejected for the initial version.

---

## Traditional Layered Monolith

Pros

- Simple

Cons

- Tight coupling
- Difficult to scale
- Difficult to separate later

Rejected.

---

# Consequences

Positive

- Faster development
- Easier onboarding
- Lower operational overhead
- Better learning experience

Negative

- Entire application deployed together
- Shared database
- Shared release cycle

These limitations are acceptable during early development.

---

# Migration Strategy

Future migration path:

Modular Monolith

↓

Redis

↓

RabbitMQ

↓

Docker

↓

AWS

↓

Kubernetes

↓

Microservices

The migration should happen only after clear operational needs arise.

---

# Status

Accepted
