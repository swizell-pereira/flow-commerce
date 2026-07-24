# API Gateway Design

Version: 1.0  
Related: [architecture.md](./architecture.md), [service-boundaries.md](./service-boundaries.md)

---

## 1. Role of the gateway

**Implementation:** `apps/api-gateway` (NestJS, port **3080**). See [migrations/api-gateway.md](./migrations/api-gateway.md).

The API Gateway is the **only public HTTP entry** for browsers and mobile clients. It owns:

- TLS termination (or sits behind CloudFront / ALB)
- JWT authentication (validate signature via Identity JWKS)
- Coarse rate limiting & WAF integration
- Request ID generation / propagation
- Path-based routing to services
- Protocol translation (external REST → internal REST or gRPC)
- Response envelope compatibility with today’s `{ success, data, meta }` (during migration)

It does **not** own business rules (pricing, access eligibility, refunds).

---

## 2. Recommended technology

| Phase | Choice | Why |
| --- | --- | --- |
| Near-term | **Kong**, **Traefik**, or **NGINX** + small BFF | Fast to ship with Docker Compose |
| Kubernetes | **Kong Gateway** or **AWS API Gateway + ALB Ingress** | Native K8s plugins, rate limit, JWT |
| Optional BFF | NestJS `gateway-bff` | Aggregate dashboard if Analytics isn’t ready; avoid long-term logic dump |

Prefer a purpose-built gateway over stuffing orchestration into Next.js.

---

## 3. Routing table (preserve `/api/v1`)

| Public path prefix | Upstream service | Protocol in |
| --- | --- | --- |
| `/api/v1/auth/**` | auth-service | REST |
| `/api/v1/users/**` | auth-service | REST |
| `/api/v1/tenants/**` | auth-service | REST |
| `/api/v1/customers/**` | customer-service | REST |
| `/api/v1/membership-plans/**` | subscription-service | REST |
| `/api/v1/subscriptions/**` | subscription-service | REST |
| `/api/v1/payments/**` | payment-service | REST |
| `/api/v1/invoices/**` | payment-service | REST |
| `/api/v1/attendance/**` | attendance-service | REST |
| `/api/v1/customers/*/attendance` | attendance-service | REST |
| `/api/v1/dashboard/**` | dashboard-service | REST |
| `/health` | gateway local | — |
| `/ready` | gateway aggregates upstream readiness | — |

During strangler migration, unmatched routes proxy to the **monolith**.

---

## 4. Authentication at the edge

```text
Client
  Authorization: Bearer <JWT>
       │
       ▼
API Gateway
  1. Extract Bearer token
  2. Validate JWT (JWKS from auth-service)
  3. Check exp, iss, aud
  4. Inject trusted headers to upstream:
       X-User-Id
       X-Tenant-Id
       X-User-Role
       X-Token-Version
       X-Request-Id
       X-Correlation-Id
  5. Strip client-supplied X-Tenant-Id (never trust client)
       │
       ▼
Downstream service
  Re-validates JWT **or** trusts mTLS mesh + signed gateway headers
```

### Trust model options

| Mode | When | Notes |
| --- | --- | --- |
| **A. Re-validate JWT in every service** | Default | Simplest; Identity JWKS cached |
| **B. Gateway-only validation + mTLS** | Service mesh | Faster; services trust mesh identity |
| **C. Hybrid** | Recommended | Gateway validates; services verify `tenantId` still matches resource and optionally JWT |

**Public routes:** `/auth/register`, `/auth/login`, `/health` only.

---

## 5. Authorization across services

RBAC remains **role-based** as today (OWNER, ADMIN, STAFF).

| Layer | Responsibility |
| --- | --- |
| Gateway | Optional coarse filters (e.g. block STAFF from `/dashboard/revenue`) — **defense in depth** |
| Service | Authoritative `@Roles` / policy checks (must not rely on Gateway alone) |
| Data | Every query filters `tenantId = principal.tenantId` |

Future: OPA / Cedar for fine-grained ABAC; not required for v1 extraction.

Cross-service calls use **service accounts** (mTLS or JWT client-credentials) with scopes like `subscriptions.grants.read`, never end-user impersonation without propagating user JWT for audit.

---

## 6. Protocol selection (REST vs gRPC vs messaging)

### External (Client → Gateway → Service)

**REST + JSON + OpenAPI**

- Matches existing Nest controllers and Next.js clients
- Cacheable GETs, easy debugging
- Human-readable for interview demos

### Internal sync (Service → Service)

**gRPC + Protobuf**

Use for:

- `GetActiveGrant`, `HasLiveMembership`
- `GetPlanAccessRules`, `GetCustomer`
- `GetTenant` (timezone)

Why gRPC:

- Low latency check-in path
- Strong contracts / codegen
- Not exposed publicly

Fallback: internal REST if team velocity requires — but define `.proto` early.

### Internal async (Service → many consumers)

**RabbitMQ** (primary)

Use for:

- Domain integration events (`PaymentSucceeded`, `CustomerCheckedIn`, …)
- Notification fan-out
- Analytics projectors

Why RabbitMQ first:

- Throughput fits gym SaaS
- Easy ACK/NACK + DLQ
- Already on roadmap / compose

**Kafka** (selective later)

Use when:

- Analytics needs long retention / replay
- Multiple independent consumer groups at high volume
- Event sourcing style audit streams

Do **not** put request/response over Kafka.

### What never to do

- Client talking directly to gRPC services
- Browser publishing to RabbitMQ
- Cross-service SQL
- Synchronous chains deeper than Gateway → A → B (prefer events if C needed)

---

## 7. Request / response conventions

### Headers

| Header | Set by | Purpose |
| --- | --- | --- |
| `Authorization` | Client | JWT |
| `X-Request-Id` | Gateway (or honor client) | Per-hop log correlation |
| `X-Correlation-Id` | Gateway | Saga / end-to-end |
| `X-Tenant-Id` | Gateway (from JWT) | Explicit tenant context |
| `Idempotency-Key` | Client | Payments create/refund |

### Errors

Preserve monolith error envelope:

```json
{
  "success": false,
  "message": "Forbidden",
  "errorCode": "AUTH_FORBIDDEN",
  "meta": { "requestId": "..." }
}
```

Map upstream 5xx to gateway 502/503 with safe messages.

---

## 8. Rate limiting & abuse protection

| Scope | Limit idea |
| --- | --- |
| IP + `/auth/login` | Strict (credential stuffing) |
| Tenant + `/attendance/check-in` | High but bounded |
| Tenant + `/dashboard/**` | Moderate (expensive aggregates) |
| Global | WAF / bot management at CDN |

---

## 9. Strangler Fig pattern

```text
                    ┌── auth-service
Client → api-gateway ───┼── api (monolith remaining routes)
                    └── dashboard-service
```

Feature flag per route group (`EXTRACT_BILLING=true`).  
Rollback = flip flag back to monolith upstream.

---

## 10. OpenAPI

- Each service publishes `openapi.yaml`
- Gateway aggregates via swagger-ui or Redoc portal
- CI fails if Gateway route table drifts from service specs (contract test)

---

## 11. Health endpoints

| Path | Meaning |
| --- | --- |
| `GET /health` | Gateway process up |
| `GET /ready` | Gateway config loaded + can reach Identity JWKS |
| Per-service `/health` `/ready` | K8s probes; `/ready` includes DB (+ Redis/Rabbit if required) |
