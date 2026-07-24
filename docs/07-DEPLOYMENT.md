# FlowCommerce Deployment Guide

Version: 1.0

---

# Purpose

This document defines how FlowCommerce is built, deployed, monitored, and operated across different environments.

The deployment strategy should be:

- Repeatable
- Automated
- Secure
- Scalable
- Observable

Deployment should never depend on manual server configuration.

---

# Deployment Philosophy

Build once.

Deploy anywhere.

The application should behave consistently across:

- Local Development
- QA
- Staging
- Production

Every environment should differ only by configuration.

---

# Deployment Stages

Development

↓

Testing

↓

Staging

↓

Production

Every release must successfully pass through each stage.

---

# Environment Architecture

Development

```
Next.js

↓

NestJS

↓

PostgreSQL
```

Staging

```
Load Balancer

↓

Next.js

↓

NestJS

↓

PostgreSQL
```

Production

```
Load Balancer

↓

Next.js

↓

NestJS

↓

Redis

↓

RabbitMQ

↓

PostgreSQL
```

Future

```
Internet

↓

CloudFront

↓

Load Balancer

↓

Kubernetes

↓

Microservices

↓

Managed PostgreSQL
```

---

# Docker

Every service must have its own Dockerfile.

Containers

- web (`apps/web/Dockerfile`)
- api (`apps/api/Dockerfile`)
- postgres
- redis
- rabbitmq

Containers must be stateless.

Never store uploads inside containers.

## Phase 1 — local compose

Canonical file: `infrastructure/docker/docker-compose.yml`  
Convenience: root `docker-compose.yml` includes that file.

```bash
cp .env.example .env
docker compose up --build
docker compose run --rm api npx prisma migrate deploy
```

| URL | Purpose |
| --- | --- |
| http://localhost:3000/health | API liveness |
| http://localhost:3000/ready | API readiness |
| http://localhost:3000/api/v1 | API |
| http://localhost:3000/docs | Swagger |
| http://localhost:3001 | Web |
| http://localhost:3002/health | Notification service |
| http://localhost:3003/health | Dashboard service |
| http://localhost:3004/health | Attendance service |
| http://localhost:3005/health | Payment service |
| http://localhost:3006/health | Subscription service |
| http://localhost:3007/health | Customer service |
| http://localhost:15672 | RabbitMQ management (flow/flow) |

---

# Docker Compose

Development should run with one command.

```
docker compose up
```

Services

- Web
- API
- PostgreSQL
- Redis
- RabbitMQ

Volumes should persist database data.

---

# Environment Variables

Each application owns its own environment configuration.

Templates (committed):

- `.env.example` (compose / root)
- `apps/api/.env.example`
- `apps/web/.env.example`
- `apps/payment-service/.env.example` (and other extracted services)

Backend

```
DATABASE_URL
JWT_SECRET
JWT_EXPIRES_IN
PORT
CORS_ORIGIN
REDIS_URL          # optional until Phase 4
RABBITMQ_URL       # optional until Phase 5
NODE_ENV
```

Frontend

```
NEXT_PUBLIC_API_URL
```

Never commit secrets. Production rejects weak `JWT_SECRET` values.

---

# Build Pipeline

```
Developer

↓

Git Push

↓

GitHub

↓

CI Pipeline

↓

Install

↓

Lint

↓

Tests

↓

Build

↓

Docker Image

↓

Deploy
```

No deployment occurs if any stage fails.

---

# GitHub Actions

Workflow: `.github/workflows/ci.yml`

Every pull request and push runs:

| Job | Checks |
| --- | --- |
| **API** | `npm ci`, Prisma migrate deploy, schema drift (`migrate diff --exit-code`), ESLint, unit + coverage artifact, e2e, OpenAPI artifact, `nest build` |
| **Web** | `npm ci`, ESLint, `next build` |
| **Docker** | Multi-stage image builds for api + web (no push) |

No deployment occurs if any stage fails.

OpenAPI artifact path: `apps/api/openapi/openapi.json`  
Coverage artifact: `apps/api/coverage/lcov.info`

Main branch should additionally:

- Build Docker Images
- Push Images
- Deploy

---

# Docker Image Strategy

Images should be tagged.

Examples

```
latest

v1.0.0

commit-sha
```

Never deploy untagged production images.

---

# AWS Architecture

Phase 1

EC2

↓

Docker Compose

↓

RDS PostgreSQL

↓

S3

↓

CloudFront

---

Phase 2

Application Load Balancer

↓

ECS or Kubernetes

↓

Redis

↓

RabbitMQ

↓

RDS

---

AWS Services

Compute

- EC2
- ECS
- EKS

Storage

- S3

Database

- RDS PostgreSQL

Networking

- Route53
- CloudFront
- ALB

Secrets

- Secrets Manager

Monitoring

- CloudWatch

---

# Kubernetes

Future deployment target.

Resources

- Deployment
- Service
- Ingress
- ConfigMap
- Secret
- HorizontalPodAutoscaler

Pods must remain stateless.

Persistent data belongs in managed services.

---

# Scaling Strategy

Current

Single API

↓

Multiple API Instances

↓

Load Balancer

↓

Redis

↓

RabbitMQ

↓

Microservices

Scale only after measuring bottlenecks.

---

# Database Deployment

Production database

Managed PostgreSQL

Rules

- Daily backups
- Point-in-time recovery
- SSL required
- Automatic failover

Never expose database publicly.

---

# Redis

Used for

- Cache
- Session data (future)
- Rate limiting
- Frequently accessed settings

Redis is not the source of truth.

---

# RabbitMQ

Handles asynchronous workloads.

Examples

- Email
- Invoice generation
- Notifications
- Reports

Workers should be independently scalable.

---

# Logging

Phase 3: Nest `StructuredLogger` emits **one JSON line per log** with:

- `level`, `time`, `service`, `context`
- `requestId`, `correlationId` (from AsyncLocalStorage)

Middleware sets / echoes:

- `X-Request-Id`
- `X-Correlation-Id`

Error responses include the same ids in `meta`.

Future: ship stdout → Fluent Bit / Vector → Loki / CloudWatch (Phase K8s).

Application Logs

↓

Structured Logger (JSON)

↓

Centralized Log Storage (planned)

---

# Metrics & Tracing

Phase 3 exposes Prometheus at `GET /metrics` (`prom-client`).

Counters / histograms:

- `http_requests_total`
- `http_request_duration_seconds`
- default Node process metrics

OpenTelemetry SDK export is a follow-up (same interceptor seams).

---

CloudWatch

↓

Grafana

Future

OpenTelemetry

---

# Monitoring

Monitor

- CPU
- Memory
- Response Time
- Error Rate
- Queue Size
- Database Connections
- Cache Hit Ratio

Alerts should notify engineers before customers notice issues.

---

# Health Checks

Every service exposes probes **outside** the `/api/v1` prefix:

```
GET /health   → liveness (process up)
GET /ready    → readiness (database reachable; Redis/RabbitMQ reported when wired)
```

Kubernetes and load balancers use these endpoints.

Phase 1 status: implemented on `apps/api`. Redis / RabbitMQ checks become real in Phases 4–5.

---

# Backups

Database

Daily

Retention

30 days

S3

Versioning enabled

Configuration

Stored in Git

Never manually edit production databases.

---

# Rollback Strategy

Deployment

↓

Health Check

↓

Success

OR

↓

Automatic Rollback

Rollback should be fast and automated.

---

# Security During Deployment

Use HTTPS.

Rotate secrets regularly.

Use IAM roles.

Encrypt backups.

Restrict production access.

Enable audit logs.

---

# Release Strategy

Small releases.

Frequent deployments.

Feature flags for incomplete work.

Avoid long-lived branches.

---

# Disaster Recovery

Plan for

- Region outage
- Database failure
- Accidental deletion
- Credential compromise

Document recovery procedures.

Test restores regularly.

---

# Production Checklist

Before deployment

- Tests pass
- Build succeeds
- Docker image built
- Environment variables configured
- Database migrations reviewed
- Health checks implemented
- Logging enabled
- Monitoring configured
- Secrets verified
- Documentation updated

---

# Future Enhancements

- Blue-Green Deployment
- Canary Releases
- Auto Scaling
- Multi-Region Deployment
- CDN Optimization
- Infrastructure as Code (Terraform)
- Service Mesh (Istio)
- Distributed Tracing

---

# Definition of Production Ready

A release is production ready when:

- All automated tests pass.
- Security review is complete.
- Documentation is updated.
- Health checks pass.
- Monitoring is active.
- Rollback plan is verified.
- Deployment is automated.
- No manual production steps are required.

---

# Guiding Principle

> Reliable deployments are the result of automation, observability, and repeatable processes—not heroics.