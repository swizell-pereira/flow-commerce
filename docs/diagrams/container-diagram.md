# Container Diagram

```mermaid
flowchart TD

Web["Next.js"]

API["NestJS"]

Redis["Redis"]

Rabbit["RabbitMQ"]

Postgres[(PostgreSQL)]

Web --> API

API --> Postgres

API --> Redis

API --> Rabbit
```

## Description

Current architecture only uses:

- Next.js
- NestJS
- PostgreSQL

Redis and RabbitMQ are introduced in later sprints.
