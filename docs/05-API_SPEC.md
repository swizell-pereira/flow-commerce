# FlowCommerce API Specification

Version: 1.0

---

# Purpose

This document defines the REST API contract for FlowCommerce.

Every endpoint must have:

- Clear URL
- HTTP Method
- Authentication Requirement
- Request Schema
- Response Schema
- Error Responses
- Validation Rules

API changes require documentation updates before implementation.

---

# API Standards

## Base URL

```
/api/v1
```

Examples

```
/api/v1/auth/login

/api/v1/customers

/api/v1/subscriptions
```

---

## Content Type

Request

```
application/json
```

Response

```
application/json
```

---

## Authentication

Protected endpoints require

```
Authorization: Bearer <JWT>
```

---

## Success Response

```json
{
  "success": true,
  "data": {}
}
```

---

## Error Response

```json
{
  "success": false,
  "message": "Customer not found"
}
```

---

## Pagination Response

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 154,
    "totalPages": 8
  }
}
```

---

# Authentication APIs

---

## Register Tenant

POST

```
/api/v1/auth/register
```

Authentication

None

Request

```json
{
  "businessName": "FitZone Gym",
  "firstName": "John",
  "lastName": "Doe",
  "email": "john@example.com",
  "password": "Password123!"
}
```

Response

```json
{
  "success": true,
  "data": {
    "accessToken": "...",
    "user": {}
  }
}
```

Errors

- Email already exists
- Invalid password
- Validation failed

---

## Login

POST

```
/api/v1/auth/login
```

Request

```json
{
  "email": "john@example.com",
  "password": "Password123!"
}
```

Response

```json
{
  "success": true,
  "data": {
    "accessToken": "...",
    "user": {}
  }
}
```

Errors

- Invalid credentials

---

## Current User

GET

```
/api/v1/auth/me
```

Authentication

Required

Response

```json
{
  "success": true,
  "data": {
    "id": "...",
    "email": "...",
    "role": "ADMIN"
  }
}
```

---

# Customer APIs

---

## Get Customers

GET

```
/api/v1/customers
```

Query Parameters

```
page

pageSize

search

status

sortBy

sortOrder
```

Response

Paginated list.

---

## Get Customer

GET

```
/api/v1/customers/{id}
```

Authentication

Required

Errors

404

403

---

## Create Customer

POST

```
/api/v1/customers
```

Request

```json
{
  "firstName": "Jane",
  "lastName": "Smith",
  "email": "jane@example.com",
  "phone": "9999999999"
}
```

Validation

- Email format
- Required fields
- Phone format

---

## Update Customer

PATCH

```
/api/v1/customers/{id}
```

---

## Archive Customer

DELETE

```
/api/v1/customers/{id}
```

Future

Soft Delete

---

# Membership Plan APIs

GET

```
/membership-plans
```

POST

```
/membership-plans
```

PATCH

```
/membership-plans/{id}
```

DELETE

```
/membership-plans/{id}
```

---

# Subscription APIs

GET

```
/subscriptions
```

POST

```
/subscriptions
```

PATCH

```
/subscriptions/{id}
```

POST

```
/subscriptions/{id}/renew
```

POST

```
/subscriptions/{id}/cancel
```

---

# Payment APIs

GET

```
/payments
```

POST

```
/payments
```

GET

```
/payments/{id}
```

POST

```
/payments/{id}/refund
```

---

# Invoice APIs

GET

```
/invoices
```

GET

```
/invoices/{id}
```

GET

```
/invoices/{id}/download
```

---

# Tenant APIs

GET

```
/tenant
```

PATCH

```
/tenant
```

---

# User APIs

GET

```
/users
```

POST

```
/users
```

PATCH

```
/users/{id}
```

DELETE

```
/users/{id}
```

---

# Validation Rules

Every request must be validated.

Examples

Email

```
Valid email address
```

Password

```
Minimum 8 characters

Uppercase

Lowercase

Number

Special character
```

UUID

```
Must be valid UUID
```

---

# HTTP Status Codes

200

OK

201

Created

204

No Content

400

Bad Request

401

Unauthorized

403

Forbidden

404

Not Found

409

Conflict

422

Validation Failed

500

Internal Server Error

---

# API Versioning

Current

```
v1
```

Future

```
v2
```

Breaking changes require a new version.

---

# Security Requirements

Every protected endpoint:

- JWT required
- Tenant verified
- RBAC verified
- DTO validated

---

# Rate Limiting

Future

Authentication

5 requests/minute

Public APIs

100 requests/minute

Admin APIs

Higher limits

---

# Idempotency

Future

Financial endpoints should support Idempotency-Key headers to prevent duplicate payment processing.

---

# OpenAPI

Every endpoint should be documented using Swagger decorators.

Required

- Summary
- Description
- Request DTO
- Response DTO
- Status Codes
- Authentication

---

# API Design Principles

1. RESTful URLs
2. Consistent naming
3. Predictable responses
4. Strong validation
5. Secure by default
6. Versioned APIs
7. Backward compatibility where possible
8. Comprehensive documentation

---

# API Review Checklist

Before merging:

- Endpoint documented
- DTO created
- Validation added
- Authentication enforced
- Authorization enforced
- Tenant isolation verified
- Swagger updated
- Tests added
- Error responses documented

---

# Guiding Principle

> APIs are contracts. Once published, they should evolve carefully to avoid breaking clients while maintaining clarity and consistency.