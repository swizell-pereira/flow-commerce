# Priority 5 — Single role-based web app (`apps/web`)

Version: 1.0

## Decision

One Next.js App Router product surface. **Do not** split into `admin-web` / `customer-web`.

| Role | Home | Nav |
| --- | --- | --- |
| OWNER / ADMIN / STAFF | `/dashboard` | Dashboard, Customers, Plans, Subscriptions, Payments, Attendance, Settings |
| MEMBER | `/member` | Home, Membership, Attendance, Profile |

RBAC is enforced in the UI (route guards + nav) and by the API/gateway. Members currently only have reliable access to `/auth/me`; membership/attendance self-service screens show honest empty states until customer-linked MEMBER APIs exist.

## Architecture

```text
Browser (apps/web :3001)
        │  NEXT_PUBLIC_API_URL
        ▼
API Gateway (:3080/api/v1)
        ├─ /auth /users /tenants → auth-service
        └─ domain prefixes → extracted services / monolith
```

- Axios client unwraps `{ success, data, meta }` envelopes.
- Session: JWT in `localStorage` + soft `fc_token` cookie for middleware redirects.
- TanStack Query for server state; React Hook Form + Zod for forms.
- Shadcn/Base UI primitives under `components/ui`.

## Local run

```bash
# Prefer gateway URL (default in .env.example)
NEXT_PUBLIC_API_URL=http://localhost:3080/api/v1

cd apps/web && npm run dev
# → http://localhost:3001 (or -p 3008)
```

Gateway must be up (`apps/api-gateway` on `:3080`). It proxies identity to the monolith when `AUTH_SERVICE_URL` is unset. CORS allows `http://localhost:3001` and `http://localhost:3008`.

Register creates a tenant + OWNER. Sign in as that user for staff screens.

## Out of scope (follow-ups)

- Customer ↔ User linking for MEMBER self-service
- Rich subscription create/upgrade UI
- Server-side cookie JWT (httpOnly) instead of localStorage
- Priority 6 — Kubernetes
