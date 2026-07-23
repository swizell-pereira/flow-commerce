# Deployment Diagram

```mermaid
flowchart TD

Internet

CloudFront

LoadBalancer

NextJS

NestJS

Redis

RabbitMQ

PostgreSQL

Internet --> CloudFront

CloudFront --> LoadBalancer

LoadBalancer --> NextJS

NextJS --> NestJS

NestJS --> Redis

NestJS --> RabbitMQ

NestJS --> PostgreSQL
```
