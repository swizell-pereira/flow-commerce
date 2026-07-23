# System Context Diagram

```mermaid
flowchart LR

User["Customer / Admin"]

Browser["Next.js Web App"]

API["NestJS API"]

DB[(PostgreSQL)]

User --> Browser

Browser --> API

API --> DB
```

## Description

Users access FlowCommerce through the Next.js application.

The frontend communicates only with the NestJS API.

The API owns all business logic and persists data in PostgreSQL.
