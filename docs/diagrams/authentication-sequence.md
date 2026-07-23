# Authentication Sequence

```mermaid
sequenceDiagram

participant User

participant Frontend

participant API

participant Database

User->>Frontend: Submit Login

Frontend->>API: POST /auth/login

API->>Database: Find User

Database-->>API: User

API->>API: Compare Password

API->>API: Generate JWT

API-->>Frontend: JWT

Frontend-->>User: Redirect Dashboard
```
