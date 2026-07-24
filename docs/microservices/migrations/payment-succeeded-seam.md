# Ops Phase note — PaymentSucceeded seam

Date: 2026-07-23

## Change

`PaymentProcessingService` no longer mutates `Subscription` inside the payment transaction.

After a PAID payment commits, it publishes:

1. `payment.succeeded` (`DOMAIN_EVENTS.PAYMENT_SUCCEEDED`)
2. `invoice.generated`

`PaymentSucceededListener` (Subscriptions module) activates PENDING → ACTIVE or applies RENEWAL date extension, then may publish `subscription.activated`.

`RefundService` publishes `payment.refunded` and still does **not** change subscription state.

## Why

Clean seam for future `payment-service` / `subscription-service` extraction. Same event contracts fan out to RabbitMQ (`flowcommerce.events`) when `RABBITMQ_URL` is set.

## Consistency

Activation is eventually consistent within the same request today (`emitAsync` waits for listeners). If a listener fails after commit, payment remains PAID and subscription may stay PENDING — reconcile via replay / ops job (follow-up).

After `payment-service` extraction, when `PAYMENT_SERVICE_URL` is set the API consumes RabbitMQ `payment.succeeded` into the same listener (idempotent by lifecycle `paymentId`). Local dual-mode keeps in-process only.
