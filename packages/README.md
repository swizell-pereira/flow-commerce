# Shared packages for FlowCommerce microservices

| Package | Responsibility |
|---|---|
| `@flowcommerce/shared-types` | Error codes, API response shapes |
| `@flowcommerce/shared-config` | PORT transform, JWT strength helpers |
| `@flowcommerce/shared-events` | Domain event names + envelopes |
| `@flowcommerce/shared-auth` | Stateless JWT, RBAC decorators/guards |
| `@flowcommerce/shared-utils` | Logger, correlation IDs, filters, metrics, health helpers, RabbitMQ reconnect, bootstrap |

## Build

From repo root:

```bash
npm run install:packages
npm run build:packages
```

Services depend via `file:../../packages/<name>`.
