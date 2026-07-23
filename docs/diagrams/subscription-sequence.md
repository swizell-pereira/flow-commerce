# Subscription Purchase

```mermaid
sequenceDiagram

participant Admin

participant Frontend

participant API

participant Database

Admin->>Frontend: Purchase Membership

Frontend->>API: POST /subscriptions

API->>Database: Create Subscription

Database-->>API: Success

API-->>Frontend: Subscription Created
```
