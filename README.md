# 🚀 FlowCommerce

> A production-grade, multi-tenant SaaS platform built with Next.js, NestJS, Prisma, and PostgreSQL.

---

## 📖 Overview

FlowCommerce is an enterprise-style SaaS application designed to demonstrate modern software engineering, scalable architecture, and production-ready development practices.

The first implementation focuses on **Gym Management**, but the platform is intentionally designed to support additional business domains such as:

- 🏋️ Gym Management
- 🧘 Yoga Studios
- 🏊 Swimming Academies
- 💇 Salons
- 🎾 Sports Clubs
- 🎓 Coaching Institutes

This project is built as if it were a real commercial SaaS product rather than a tutorial application.

---

# 🎯 Goals

The primary goals of FlowCommerce are:

- Learn enterprise software architecture
- Build production-quality code
- Follow industry engineering standards
- Demonstrate system design skills
- Practice scalable backend development
- Showcase senior full-stack engineering capabilities

---

# 🏗 Architecture

Current Architecture

```
Next.js

↓

NestJS

↓

Prisma

↓

PostgreSQL
```

Future Evolution

```
Redis

↓

RabbitMQ

↓

Docker

↓

CI/CD

↓

AWS

↓

Kubernetes

↓

Microservices
```

The project intentionally starts as a **Modular Monolith** and evolves into a **Microservices Architecture** as complexity grows.

---

# 🛠 Tech Stack

## Frontend

- Next.js
- TypeScript
- React
- React Query
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod

## Backend

- NestJS
- Prisma ORM
- PostgreSQL
- JWT
- Passport
- Bcrypt

## Infrastructure

- Docker
- Redis
- RabbitMQ
- GitHub Actions
- AWS
- Kubernetes

---

# 📂 Repository Structure

```text
flow-commerce/

apps/
├── api/
└── web/

docs/
├── 01-AI_CONTEXT.md
├── 02-ARCHITECTURE.md
├── 03-FEATURE_ROADMAP.md
├── 04-DATABASE.md
├── 05-API_SPEC.md
├── 06-SECURITY.md
└── 07-DEPLOYMENT.md

.cursor/
└── rules/

README.md
```

---

# 🏛 Core Modules

Platform

- Authentication
- Tenants
- Users
- Customers
- Membership Plans
- Subscriptions
- Payments
- Invoices
- Notifications
- Analytics

Future

- Attendance
- Trainers
- CRM
- Loyalty Program
- Mobile APIs

---

# 🗺 Development Roadmap

| Sprint | Feature |
|---------|----------|
| 1 | Authentication |
| 2 | Organizations & Users |
| 3 | Customers |
| 4 | Membership Plans |
| 5 | Subscriptions |
| 6 | Payments |
| 7 | Invoices |
| 8 | Dashboard |
| 9 | Notifications |
| 10 | Redis |
| 11 | RabbitMQ |
| 12 | Docker |
| 13 | CI/CD |
| 14 | AWS |
| 15 | Kubernetes |
| 16 | Microservices |

See:

```
docs/03-FEATURE_ROADMAP.md
```

---

# 🚀 Getting Started

## Clone

```bash
git clone <repository-url>
cd flow-commerce
```

---

## Install Dependencies

```bash
npm install
```

---

## Backend

```bash
cd apps/api

npm install
```

---

## Frontend

```bash
cd apps/web

npm install
```

---

## Environment Variables

Backend

```
DATABASE_URL=

JWT_SECRET=

NODE_ENV=
```

Frontend

```
NEXT_PUBLIC_API_URL=
```

---

## Run Development

Backend

```bash
npm run start:dev
```

Frontend

```bash
npm run dev
```

---

# 📚 Documentation

| Document | Purpose |
|----------|---------|
| 01-AI_CONTEXT.md | Engineering Handbook |
| 02-ARCHITECTURE.md | System Design |
| 03-FEATURE_ROADMAP.md | Sprint Planning |
| 04-DATABASE.md | Database Design |
| 05-API_SPEC.md | API Contracts |
| 06-SECURITY.md | Security Standards |
| 07-DEPLOYMENT.md | Deployment Guide |

---

# 🧪 Quality Standards

Every feature must include:

- DTO Validation
- Authentication
- Authorization
- Tenant Isolation
- Tests
- Documentation
- Code Review

No feature is complete without meeting these standards.

---

# 📐 Engineering Principles

- SOLID
- Clean Architecture
- Modular Design
- Secure by Default
- Readability over Cleverness
- Simplicity over Complexity
- Production First

---

# 🤝 Contributing

Please read:

```
CONTRIBUTING.md
```

before opening a pull request.

---

# 📄 License

This project is licensed under the MIT License.

---

# 👨‍💻 Learning Objectives

By completing this project, you will gain practical experience with:

- Enterprise SaaS Architecture
- Next.js
- NestJS
- Prisma
- PostgreSQL
- Authentication & Authorization
- Multi-Tenant Design
- Redis
- RabbitMQ
- Docker
- GitHub Actions
- AWS
- Kubernetes
- Microservices
- System Design
- DevOps

---

# 🌟 Vision

FlowCommerce is more than a CRUD application.

It is a complete engineering portfolio demonstrating how a modern SaaS platform is designed, built, deployed, and evolved using production-ready engineering practices.

> **Build software that scales not only in users, but also in maintainability, reliability, and engineering excellence.**
