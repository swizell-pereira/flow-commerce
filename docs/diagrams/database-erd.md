# Database ER Diagram

```mermaid
erDiagram

Tenant ||--o{ User : owns

Tenant ||--o{ Customer : owns

Tenant ||--o{ MembershipPlan : owns

Customer ||--o{ Subscription : has

MembershipPlan ||--o{ Subscription : contains

Subscription ||--o{ Payment : generates

Payment ||--|| Invoice : creates
```
