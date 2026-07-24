# Docker (Phase 1)

Canonical compose file:

`infrastructure/docker/docker-compose.yml`

From repository root:

```bash
cp .env.example .env
# edit JWT_SECRET for anything beyond local play

docker compose up --build
```

Services

| Service | Port | Notes |
| --- | --- | --- |
| api | 3000 | `/health`, `/ready`, `/api/v1`, `/docs` |
| web | 3001 | Next.js standalone |
| notification-service | 3002 | RabbitMQ consumer; DB `flowcommerce_notifications` |
| postgres | 5432 | Volume `postgres_data` (+ init creates notifications DB) |
| redis | 6379 | Phase 4 wiring |
| rabbitmq | 5672 / 15672 | Phase 5 wiring |

Apply migrations after Postgres is healthy:

```bash
docker compose run --rm api npx prisma migrate deploy
```

Legacy placeholder: `docker/README.md` → use `infrastructure/docker/`.
