# Payment Flow

```mermaid
sequenceDiagram

participant Admin

participant API

participant Payment

participant Invoice

participant Database

Admin->>API: Create Payment

API->>Payment: Validate

Payment->>Database: Save Payment

Payment->>Invoice: Generate Invoice

Invoice->>Database: Save Invoice

API-->>Admin: Success
```
