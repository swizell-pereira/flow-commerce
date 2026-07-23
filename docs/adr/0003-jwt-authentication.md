# ADR-0003: JWT Authentication

Status: Accepted

Date: 2026-07-23

---

# Context

FlowCommerce exposes REST APIs consumed by a web frontend.

Authentication must be:

- Stateless
- Scalable
- Secure

---

# Decision

Use JWT Access Tokens.

Future versions will introduce Refresh Tokens.

---

# Why

Advantages

- Stateless authentication
- Easy horizontal scaling
- Works well with APIs
- Supported by NestJS Passport

---

# Alternatives

Server Sessions

Pros

- Easy invalidation

Cons

- Requires shared session storage

Rejected.

---

OAuth Only

Rejected because internal authentication is sufficient.

OAuth providers may be added later.

---

# Future

- Refresh Tokens
- Token Rotation
- Device Management
- Session Revocation
- MFA

---

# Status

Accepted
