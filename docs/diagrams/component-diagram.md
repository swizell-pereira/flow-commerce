# Component Diagram

```mermaid
flowchart LR

Controller

Service

Prisma

Database[(PostgreSQL)]

Controller --> Service

Service --> Prisma

Prisma --> Database
```

## Rules

Controllers

- Receive requests
- Validate DTOs
- Return responses

Services

- Business logic

Prisma

- Database access

Database

- Persistence
