# FlowCommerce Ops Track — Phase Alignment

Version: 1.1

```text
Sprints 1–8 (Business Domain) ✅
        ↓
Phase 1  Production Infrastructure   ✅
         Docker, Compose, Health, .env
        ↓
Phase 2  CI/CD                       ✅
        ↓
Phase 3  Observability               ✅
        ↓
Phase 4  Redis                       ✅
        ↓
Phase 5  RabbitMQ + Domain Events    ✅
         (+ PaymentSucceeded seam)
        ↓
Notification → Dashboard → Attendance → Payment →
Subscription → Customer → Auth extractions
        ↓
Kubernetes
```

## Phase status

| Phase | Status | Key artifacts |
| --- | --- | --- |
| 1 | Done | `apps/*/Dockerfile`, `infrastructure/docker/docker-compose.yml`, `/health` `/ready`, `.env.example` |
| 2 | Done | `.github/workflows/ci.yml`, OpenAPI script, Prisma drift check, coverage artifact |
| 3 | Done | Request IDs, JSON logger, `/metrics`, error meta with requestId |
| 4 | Done | `RedisModule`, dashboard overview cache |
| 5 | Done | `DomainEventBus`, RabbitMQ publisher, PaymentSucceeded listener |
| **notification-service** | **Extracted** | `apps/notification-service` — see [migrations/notification-service.md](./migrations/notification-service.md) |
| **dashboard-service** | **Extracted** | `apps/dashboard-service` — see [migrations/dashboard-service.md](./migrations/dashboard-service.md) |
| **attendance-service** | **Extracted** | `apps/attendance-service` — see [migrations/attendance-service.md](./migrations/attendance-service.md) |
| **payment-service** | **Extracted** | `apps/payment-service` — see [migrations/payment-service.md](./migrations/payment-service.md) |
| **subscription-service** | **Extracted** | `apps/subscription-service` — see [migrations/subscription-service.md](./migrations/subscription-service.md) |
| **customer-service** | **Extracted** | `apps/customer-service` — see [migrations/customer-service.md](./migrations/customer-service.md) |
| **Phase 1A shared platform** | **Done** | `packages/shared-{types,config,events,auth,utils}` — readiness 503, structured logs, correlation IDs, metrics, exception filter, Rabbit reconnect, standard bootstrap/Docker |
| **api-gateway** | **Done** | `apps/api-gateway` (:3080) — JWT, rate limit, routing, correlation, docs portal — see [migrations/api-gateway.md](./migrations/api-gateway.md) |
| **auth-service** | **Done** | `apps/auth-service` (:3008) — auth/users/tenants — see [migrations/auth-service.md](./migrations/auth-service.md) |
| **web (Priority 5)** | **Done** | `apps/web` — single role-based Next.js app → gateway — see [migrations/web-app.md](./migrations/web-app.md) |

## Phase 1A — service platform parity

All extracted Nest services now share:

1. `/ready` → HTTP **503** on dependency failure (`assertReadyOrThrow`)
2. `enableShutdownHooks()` via `bootstrapService`
3. Structured JSON logging (`StructuredLogger`)
4. `x-request-id` / `x-correlation-id` middleware
5. Global `HttpExceptionFilter` + success envelope interceptor
6. `/metrics` (Prometheus)
7. Standard OpenAPI `/docs` bootstrap
8. Migrate-on-start Docker CMD + monorepo build context
9. Resilient RabbitMQ publisher/consumer reconnect

**Out of scope for 1A:** Kubernetes (later).

## Why infrastructure before Notification extraction

A microservice needs deployment, health, observability, configuration, networking, CI/CD, and containerization — not only a second Nest process.

## Pre-extraction seam (done in Phase 5)

```text
PaymentSucceeded → SubscriptionActivated → InvoiceGenerated → …
                                              └→ NotificationRequested (future)
```

See [migrations/payment-succeeded-seam.md](./migrations/payment-succeeded-seam.md).

## Next

**Priority 5 — single web app (`apps/web`)** ✅ — role-based UI (OWNER/ADMIN/STAFF vs MEMBER).  
See [migrations/web-app.md](./migrations/web-app.md). Do **not** split into `admin-web` / `customer-web`.

**Next:** Priority 6 — Kubernetes.
