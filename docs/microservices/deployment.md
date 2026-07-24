# Microservices Deployment, CI/CD & Observability

Version: 1.0  
Related: [architecture.md](./architecture.md), root [docs/07-DEPLOYMENT.md](../07-DEPLOYMENT.md)

---

## 1. Target repository / folder structure

Canonical tree (do not diverge without updating [target-structure.md](./target-structure.md)):

```text
flow-commerce/
├── apps/
│   ├── web/
│   ├── api/                      # strangler monolith (shrinks)
│   ├── api-gateway/
│   ├── auth-service/
│   ├── customer-service/
│   ├── subscription-service/
│   ├── payment-service/
│   ├── attendance-service/
│   ├── dashboard-service/
│   └── notification-service/
├── packages/
│   ├── shared-types/
│   ├── shared-events/
│   ├── shared-auth/
│   ├── shared-utils/
│   └── shared-config/
├── infrastructure/
│   ├── docker/
│   ├── kubernetes/
│   ├── terraform/
│   └── monitoring/
├── docs/
│   └── microservices/
└── .github/workflows/
```

### Per-service layout

```text
apps/payment-service/
├── Dockerfile
├── package.json
├── prisma/                    # owns payment DB only
├── src/
│   ├── main.ts
│   ├── modules/
│   ├── outbox/
│   ├── messaging/
│   └── health/
├── test/
└── openapi.yaml
```

---

## 2. Docker architecture

### 2.1 Images

| Image | Base | Notes |
| --- | --- | --- |
| `flowcommerce/web` | Node multi-stage → Next standalone | `NEXT_PUBLIC_API_URL` at build/runtime |
| `flowcommerce/api` | Nest monolith (strangler) | Exists until extraction complete |
| `flowcommerce/<service>` | Nest (or Go later) multi-stage | Non-root user; distroless optional |
| `postgres:16` | Official | Prefer one instance with multiple DBs locally |
| `redis:7` | Official | Cache / rate-limit |
| `rabbitmq:3-management` | Official | Event bus |
| Gateway | Kong/Traefik image | Declarative routes |

### 2.2 Local compose (micro)

```text
services:
  api-gateway
  web
  api                    # monolith until retired
  auth-service
  customer-service
  subscription-service
  payment-service
  attendance-service
  dashboard-service
  notification-service
  postgres               # DBs: auth, customer, subscription, payment, attendance, dashboard, notification
  redis
  rabbitmq
```

Networks: `frontend`, `backend` (DB/broker not published publicly in prod-like profiles).

Volumes: `pgdata`, `redisdata`.

Healthchecks: Postgres, Redis, RabbitMQ, each service `/health`.

### 2.3 Dockerfile principles

- Multi-stage build (deps → build → runtime)
- `npm ci` with lockfiles
- Run as non-root
- `dumb-init` or proper PID 1
- Migrations as **init job / Helm hook**, not sneaked into app boot in prod (boot can run migrate in dev only)

---

## 3. Kubernetes deployment

### 3.1 Cluster layout

```text
Namespaces:
  flow-commerce-prod
  flow-commerce-staging
  flow-commerce-system     # ingress, cert-manager, observability
```

### 3.2 Per service workload

| Resource | Purpose |
| --- | --- |
| Deployment | Stateless app pods (HPA later) |
| Service | ClusterIP |
| ConfigMap | Non-secret config |
| Secret / ExternalSecrets | DB URLs, JWT keys, broker creds |
| HorizontalPodAutoscaler | CPU/RPS for access + gateway |
| PodDisruptionBudget | ≥1 available for billing/identity |
| NetworkPolicy | Only gateway → services; services → their DB |

### 3.3 Ingress

```text
Internet → CloudFront → ALB / NGINX Ingress → Gateway Service
                                      └─ path /api/v1/* 
```

TLS via ACM or cert-manager.

### 3.4 Data plane

| Component | K8s / Managed |
| --- | --- |
| PostgreSQL | AWS RDS (one cluster, multiple DBs) or separate RDS for billing later |
| Redis | ElastiCache |
| RabbitMQ | Amazon MQ or self-hosted operator |
| Kafka | MSK — only if adopted |

### 3.5 Probes

```yaml
livenessProbe:  GET /health
readinessProbe: GET /ready   # DB + critical deps
startupProbe:   optional for slow migrations
```

### 3.6 Jobs / CronJobs

| Job | Schedule | Owner |
| --- | --- | --- |
| subscription-expiry | hourly | subscription-service |
| outbox-relay | Deployment (always on) | each producer |
| dashboard-reconcile | nightly | dashboard-service |
| payment-activation-reconcile | hourly | payment / subscription ops |


---

## 4. CI/CD design

### 4.1 Pipeline stages (GitHub Actions)

```text
PR opened
  → detect changed paths (service matrix)
  → lint (eslint)
  → unit tests
  → contract tests (OpenAPI / Pact / buf breaking)
  → prisma migrate diff (no drift)
  → build Docker image (PR tag)
  → e2e (compose or kind)

main merge
  → build & push images (sha + semver)
  → publish contracts package
  → deploy staging (Helm/Kustomize)
  → smoke tests
  → manual approval → production canary
  → full rollout
```

### 4.2 Workflow matrix example

```yaml
strategy:
  matrix:
    service:
      - auth-service
      - payment-service
      - attendance-service
      - dashboard-service
      # ...
```

Only run matrix entries when `apps/<service>/**` or `packages/shared-*/**` change.

### 4.3 Required checks

- Lint + unit + coverage threshold (start 60% lines on new services; raise over time)
- `prisma migrate diff --exit-code` against empty/shadow DB
- OpenAPI dump committed or generated artifact compared
- No secrets in git (gitleaks)
- SAST (CodeQL) on PRs

### 4.4 CD principles

- **Build once**, promote image digest across envs
- DB migrations run as pre-sync Job with expand/contract pattern
- Feature flags for strangler routes
- Automated rollback on spike in 5xx / activation lag SLO burn

---

## 5. Monitoring (metrics)

### 5.1 Stack

- **Prometheus** scrape `/metrics` (or OpenTelemetry → Prometheus/Mimir)
- **Grafana** dashboards
- Alerts → PagerDuty/Slack

### 5.2 RED / USE metrics

| Layer | Metrics |
| --- | --- |
| Gateway | request rate, error rate, latency p50/p95/p99 by route |
| Services | HTTP/gRPC server latency, saturation |
| Billing | payments_succeeded_total, refunds_total, invoice_seq_errors |
| Subscriptions | activation_lag_seconds (PaymentSucceeded → Activated) |
| Access | checkins_total, denials_total{reason}, currently_inside |
| Outbox | outbox_pending_age_seconds |
| Consumers | consumer_lag, dlq_depth |
| Infra | DB connections, Redis hit ratio, RabbitMQ queue depth |

### 5.3 SLOs (initial)

| SLO | Target |
| --- | --- |
| Gateway availability | 99.9% |
| Check-in API p95 | < 300ms |
| Payment → activation p99 | < 5s |
| Dashboard overview p95 (cached) | < 200ms |

---

## 6. Logging

### 6.1 Format

Structured JSON to stdout:

```json
{
  "level": "info",
  "time": "2026-07-23T12:00:00.000Z",
  "service": "payment-service",
  "version": "1.4.2",
  "requestId": "…",
  "correlationId": "…",
  "tenantId": "…",
  "userId": "…",
  "msg": "payment recorded",
  "paymentId": "…",
  "durationMs": 42
}
```

### 6.2 Rules

- Never log passwords, full card data, or raw JWTs
- Mask emails/phones in lower environments if required
- One line per request at Gateway; domain logs include correlationId
- Ship via Fluent Bit / Vector → OpenSearch or CloudWatch / Loki

### 6.3 Log levels

| Level | Use |
| --- | --- |
| error | Failed business txn, consumer poison |
| warn | Retries, degraded cache |
| info | State transitions (payment paid, check-in) |
| debug | Staging only |

---

## 7. Tracing

### 7.1 Standard

**OpenTelemetry** SDKs in Gateway + all services.

- Propagate W3C `traceparent` / `tracestate`
- Also map `X-Request-Id` ↔ span attributes
- Export to **Jaeger**, Grafana Tempo, or AWS X-Ray

### 7.2 Critical traces to instrument

1. `POST /payments` → DB → outbox
2. Outbox relay → RabbitMQ publish
3. Consumer → subscription activate → grant event
4. `POST /attendance/check-in` → cache/gRPC → DB
5. `GET /dashboard/overview` → Redis → projections

### 7.3 Sampling

- Production: head-based 5–10% + always sample errors / slow traces (>1s)
- Staging: 100%

---

## 8. Security ops

- mTLS between services (mesh: Linkerd/Istio) or private NetworkPolicies + JWT
- Secrets in AWS Secrets Manager / External Secrets Operator
- Image scanning (Trivy) in CI
- Least-privilege IAM per service account
- Regular key rotation for JWT signing (JWKS)

---

## 9. Environment configuration

Each service:

```text
NODE_ENV
PORT
DATABASE_URL
REDIS_URL
RABBITMQ_URL
JWT_ISSUER
JWT_AUDIENCE
JWKS_URL
OTEL_EXPORTER_OTLP_ENDPOINT
LOG_LEVEL
```

No secrets in ConfigMaps. `.env.example` documented; real `.env` gitignored.

---

## 10. Alignment with monolith Ops Track

Before extraction, complete:

1. Docker + compose for current api/web
2. CI lint/test/build
3. Health/readiness on monolith
4. Structured logging + request IDs
5. Redis + RabbitMQ available in compose

Microservices deployment **builds on** that foundation rather than replacing it overnight.
