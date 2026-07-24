# Migration notes — attendance-service extraction

Date: 2026-07-24  
Status: Complete (third microservice)

## What was extracted / created

`apps/attendance-service/` — check-in / check-out write model + access audit.

## Responsibilities

- Own `Attendance` + `AttendanceEvent` in `flowcommerce_attendance`
- REST `/api/v1/attendance/*` and `/api/v1/customers/:id/attendance`
- Publish `attendance.checked_in` | `checked_out` | `denied`
- Eligibility for customer/subscription/plan via monolith internal HTTP  
  `POST /api/v1/internal/attendance/eligibility` + `x-internal-api-key`
- Local rules: open visit, visit limits, plan capacity (using denormalized `membershipPlanId`)

## Database ownership

- Logical database: `flowcommerce_attendance`
- UUID references only (no FKs to customer/subscription domain DBs)
- Denormalized customer name/email for search

## Events published

| Event | When |
| --- | --- |
| `attendance.checked_in` | ALLOWED check-in |
| `attendance.checked_out` | Check-out |
| `attendance.denied` | DENIED audit row created |

## Strangler / monolith

- Clients still call API `:3000/api/v1/attendance/*`
- When `ATTENDANCE_SERVICE_URL` is set → HTTP proxy
- When unset → local Prisma attendance (e2e/unit)
- Compose sets URL + `INTERNAL_API_KEY` shared with attendance-service

## Auth

- End-user JWT (shared secret) on attendance-service
- Internal eligibility uses `INTERNAL_API_KEY`

## Compose / ops

- Port `3004`
- Attendance depends on healthy API (eligibility)
- API does **not** wait on attendance (avoids startup cycle)
- CI job + Docker image build

## Rollback

Unset `ATTENDANCE_SERVICE_URL` on the API (local attendance resumes).

## Next extraction (do not start until approved)

`subscription-service`
