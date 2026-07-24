# Phase 1A — Shared packages

Version: 1.0  
Status: Done

## Packages

| Package | npm name | Role |
|---|---|---|
| `packages/shared-types` | `@flowcommerce/shared-types` | Error codes, API envelopes |
| `packages/shared-config` | `@flowcommerce/shared-config` | PORT transform, JWT strength |
| `packages/shared-events` | `@flowcommerce/shared-events` | Domain event names + envelopes |
| `packages/shared-auth` | `@flowcommerce/shared-auth` | Stateless JWT + RBAC |
| `packages/shared-utils` | `@flowcommerce/shared-utils` | Logger, correlation IDs, filters, metrics, health, Rabbit reconnect, bootstrap |

## Service parity checklist (all six extracted services)

- [x] `/ready` → 503 on failure
- [x] `enableShutdownHooks()`
- [x] Structured JSON logging
- [x] Request/correlation ID middleware
- [x] Global `HttpExceptionFilter`
- [x] Shared error / success response format
- [x] `/metrics`
- [x] Standard `bootstrapService`
- [x] Standard health helpers
- [x] Docker migrate-on-start + monorepo context
- [x] Env validation via shared-config helpers
- [x] RabbitMQ reconnect
- [x] Consistent OpenAPI `/docs`

## Build

```bash
npm run install:packages
npm run build:packages
# then per service:
cd apps/<service> && npm install && npm run build
```

Compose builds from repo root:

```yaml
build:
  context: ../..
  dockerfile: apps/<service>/Dockerfile
```
