# Migration notes — auth-service extraction

Date: 2026-07-24  
Status: Complete (seventh microservice / identity BC)

## What was extracted

`apps/auth-service/` — authentication, users, tenants.

## Responsibilities

- Own `Tenant` + `User` in `flowcommerce_auth`
- REST `/api/v1/auth/*`, `/api/v1/users/*`, `/api/v1/tenants/*`
- JWT issuance (login/register) with DB-backed `tokenVersion` validation
- Publish `tenant.updated`
- Internal:
  - `POST /api/v1/internal/tenants/snapshot`
  - `POST /api/v1/internal/users/validate`

## Database ownership

- Logical database: `flowcommerce_auth`
- No FKs to other domain tables (UUID `tenantId` elsewhere)

## Strangler / monolith

- Clients may still call API `:3000` for auth/users/tenants
- When `AUTH_SERVICE_URL` is set → HTTP proxy + JWT validate via internal API
- When unset → local Prisma (e2e/unit)
- Gateway (`:3080`) routes `/auth`, `/users`, `/tenants` → auth-service when `AUTH_SERVICE_URL` set

## Compose / ops

- Port `3008`
- CI + Docker monorepo build
- Init DB: `flowcommerce_auth`

## Rollback

Unset `AUTH_SERVICE_URL` on API and api-gateway.

## Data note

Fresh compose volumes start with an empty auth DB. Migrate/seed identity data before production cutover (register creates new tenant+owner).

## Next (Priority 6)

Kubernetes. Single `apps/web` role-based UI is done — see [web-app.md](./web-app.md).
