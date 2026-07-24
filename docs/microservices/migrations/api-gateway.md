# API Gateway (Priority 3)

Version: 1.0  
Status: Implemented (`apps/api-gateway`)  
Related: [api-gateway.md](./api-gateway.md), [ops-track.md](./ops-track.md)

## What shipped

NestJS edge gateway on **port 3080** using shared platform packages.

| Concern | Behavior |
|---|---|
| Routing | Path prefix → upstream (see route table). Unmatched → monolith |
| JWT | Stateless validation (`JWT_SECRET`); public: `POST /auth/login`, `POST /auth/register` |
| RBAC | Coarse MEMBER allowlist at edge; services remain authoritative |
| Rate limit | Global throttler + stricter in-memory limit on auth endpoints |
| Correlation | `x-request-id` / `x-correlation-id`; injects `x-user-*` / `x-tenant-id` from JWT |
| Swagger | HTML portal at `/docs` linking upstream OpenAPI UIs |
| Health | `/health`, `/ready` (pings configured upstreams), `/metrics` |

## Route table

| Prefix | Upstream |
|---|---|
| `/api/v1/auth`, `/users`, `/tenants` | monolith (`MONOLITH_API_URL`) |
| `/api/v1/customers` | customer-service (fallback monolith) |
| `/api/v1/membership-plans`, `/subscriptions` | subscription-service |
| `/api/v1/payments`, `/invoices` | payment-service |
| `/api/v1/attendance` | attendance-service |
| `/api/v1/dashboard` | dashboard-service |

## Local / Compose

```bash
# Gateway after stack is up
curl -s http://localhost:3080/health
open http://localhost:3080/docs
```

Compose service: `api-gateway`. Web still defaults to `http://localhost:3000/api/v1`; cut over with:

```bash
NEXT_PUBLIC_API_URL=http://localhost:3080/api/v1
```

## Next (Priority 4)

Extract `auth-service` (auth/users/tenants). Gateway then points those prefixes at auth-service and can move to JWKS validation.
