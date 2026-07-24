import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  DOMAIN_EVENTS,
  DomainEventEnvelope,
} from '../../messaging/domain-events';
import { getZonedYmd, zonedHour, zonedWeekday } from '../utils/timezone.util';

const STATUS_FIELDS: Record<string, keyof CounterDelta> = {
  ACTIVE: 'activeSubscriptions',
  FROZEN: 'frozenSubscriptions',
  EXPIRED: 'expiredSubscriptions',
  CANCELLED: 'cancelledSubscriptions',
  PENDING: 'pendingSubscriptions',
};

type CounterDelta = {
  totalCustomers?: number;
  activeCustomers?: number;
  inactiveCustomers?: number;
  totalMembershipPlans?: number;
  activeMembershipPlans?: number;
  activeSubscriptions?: number;
  frozenSubscriptions?: number;
  expiredSubscriptions?: number;
  cancelledSubscriptions?: number;
  pendingSubscriptions?: number;
  outstandingInvoices?: number;
  outstandingInvoiceAmount?: Prisma.Decimal | number | string;
  membersCurrentlyInside?: number;
};

@Injectable()
export class DashboardProjector {
  constructor(private readonly prisma: PrismaService) {}

  async apply(envelope: DomainEventEnvelope): Promise<void> {
    await this.ensureTenant(envelope.tenantId);

    switch (envelope.type) {
      case DOMAIN_EVENTS.TENANT_UPDATED:
        await this.onTenantUpdated(envelope);
        break;
      case DOMAIN_EVENTS.CUSTOMER_CREATED:
        await this.onCustomerCreated(envelope);
        break;
      case DOMAIN_EVENTS.CUSTOMER_STATUS_CHANGED:
        await this.onCustomerStatusChanged(envelope);
        break;
      case DOMAIN_EVENTS.MEMBERSHIP_PLAN_UPSERTED:
        await this.onPlanUpserted(envelope);
        break;
      case DOMAIN_EVENTS.SUBSCRIPTION_ACTIVATED:
        await this.onSubscriptionActivated(envelope);
        break;
      case DOMAIN_EVENTS.SUBSCRIPTION_STATUS_CHANGED:
        await this.onSubscriptionStatusChanged(envelope);
        break;
      case DOMAIN_EVENTS.PAYMENT_SUCCEEDED:
        await this.onPaymentSucceeded(envelope);
        break;
      case DOMAIN_EVENTS.PAYMENT_REFUNDED:
        await this.onPaymentRefunded(envelope);
        break;
      case DOMAIN_EVENTS.INVOICE_GENERATED:
        this.onInvoiceGenerated(envelope);
        break;
      case DOMAIN_EVENTS.ATTENDANCE_CHECKED_IN:
        await this.onCheckedIn(envelope);
        break;
      case DOMAIN_EVENTS.ATTENDANCE_CHECKED_OUT:
        await this.onCheckedOut(envelope);
        break;
      case DOMAIN_EVENTS.ATTENDANCE_DENIED:
        await this.onDenied(envelope);
        break;
      default:
        break;
    }
  }

  private async ensureTenant(tenantId: string): Promise<void> {
    await this.prisma.tenantProjection.upsert({
      where: { tenantId },
      create: { tenantId, timezone: 'UTC' },
      update: {},
    });
    await this.prisma.tenantCounters.upsert({
      where: { tenantId },
      create: { tenantId },
      update: {},
    });
  }

  private async bump(tenantId: string, delta: CounterDelta): Promise<void> {
    const data: Prisma.TenantCountersUpdateInput = {};
    for (const [key, value] of Object.entries(delta)) {
      if (value === undefined) continue;
      if (key === 'outstandingInvoiceAmount') {
        data.outstandingInvoiceAmount = {
          increment: new Prisma.Decimal(String(value)),
        };
      } else {
        (data as Record<string, { increment: number }>)[key] = {
          increment: Number(value),
        };
      }
    }
    if (Object.keys(data).length === 0) return;
    await this.prisma.tenantCounters.update({ where: { tenantId }, data });
  }

  private async onTenantUpdated(envelope: DomainEventEnvelope): Promise<void> {
    const timezone = String(envelope.data.timezone ?? 'UTC');
    await this.prisma.tenantProjection.update({
      where: { tenantId: envelope.tenantId },
      data: { timezone },
    });
  }

  private async onCustomerCreated(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const customerId = String(envelope.data.customerId);
    const status = String(envelope.data.status ?? 'ACTIVE');
    const createdAt = new Date(
      String(envelope.data.createdAt ?? envelope.occurredAt),
    );

    await this.prisma.customerFact.upsert({
      where: {
        tenantId_customerId: {
          tenantId: envelope.tenantId,
          customerId,
        },
      },
      create: {
        tenantId: envelope.tenantId,
        customerId,
        status,
        createdAt,
      },
      update: { status },
    });

    await this.bump(envelope.tenantId, {
      totalCustomers: 1,
      activeCustomers: status === 'ACTIVE' ? 1 : 0,
      inactiveCustomers: status === 'INACTIVE' ? 1 : 0,
    });
  }

  private async onCustomerStatusChanged(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const customerId = String(envelope.data.customerId);
    const previous = String(envelope.data.previousStatus ?? '');
    const status = String(envelope.data.status ?? '');
    const existing = await this.prisma.customerFact.findUnique({
      where: {
        tenantId_customerId: {
          tenantId: envelope.tenantId,
          customerId,
        },
      },
    });

    await this.prisma.customerFact.upsert({
      where: {
        tenantId_customerId: {
          tenantId: envelope.tenantId,
          customerId,
        },
      },
      create: {
        tenantId: envelope.tenantId,
        customerId,
        status,
        createdAt: new Date(envelope.occurredAt),
      },
      update: { status },
    });

    if (!existing) {
      await this.bump(envelope.tenantId, {
        totalCustomers: 1,
        activeCustomers: status === 'ACTIVE' ? 1 : 0,
        inactiveCustomers: status === 'INACTIVE' ? 1 : 0,
      });
      return;
    }

    const delta: CounterDelta = {};
    if (previous === 'ACTIVE') delta.activeCustomers = -1;
    if (previous === 'INACTIVE') delta.inactiveCustomers = -1;
    if (status === 'ACTIVE')
      delta.activeCustomers = (delta.activeCustomers ?? 0) + 1;
    if (status === 'INACTIVE')
      delta.inactiveCustomers = (delta.inactiveCustomers ?? 0) + 1;
    await this.bump(envelope.tenantId, delta);
  }

  private async onPlanUpserted(envelope: DomainEventEnvelope): Promise<void> {
    const membershipPlanId = String(envelope.data.membershipPlanId);
    const name = String(envelope.data.name ?? '');
    const status = String(envelope.data.status ?? 'ACTIVE');
    const deleted =
      envelope.data.deletedAt != null && String(envelope.data.deletedAt) !== '';

    const existing = await this.prisma.membershipPlanFact.findUnique({
      where: {
        tenantId_membershipPlanId: {
          tenantId: envelope.tenantId,
          membershipPlanId,
        },
      },
    });

    await this.prisma.membershipPlanFact.upsert({
      where: {
        tenantId_membershipPlanId: {
          tenantId: envelope.tenantId,
          membershipPlanId,
        },
      },
      create: {
        tenantId: envelope.tenantId,
        membershipPlanId,
        name,
        status,
        deletedAt: deleted ? new Date() : null,
      },
      update: {
        name,
        status,
        deletedAt: deleted ? new Date() : null,
      },
    });

    if (!existing) {
      await this.bump(envelope.tenantId, {
        totalMembershipPlans: 1,
        activeMembershipPlans: status === 'ACTIVE' && !deleted ? 1 : 0,
      });
      return;
    }

    const wasActive = existing.status === 'ACTIVE' && !existing.deletedAt;
    const isActive = status === 'ACTIVE' && !deleted;
    if (wasActive === isActive) return;
    await this.bump(envelope.tenantId, {
      activeMembershipPlans: isActive ? 1 : -1,
    });
  }

  private async onSubscriptionActivated(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const subscriptionId = String(envelope.data.subscriptionId);
    const membershipPlanId = String(envelope.data.membershipPlanId ?? '');
    const planName = String(envelope.data.planName ?? '');
    const endDate = envelope.data.endDate
      ? new Date(String(envelope.data.endDate))
      : null;
    const purpose = String(envelope.data.purpose ?? 'PURCHASE');

    const existing = await this.prisma.subscriptionFact.findUnique({
      where: {
        tenantId_subscriptionId: {
          tenantId: envelope.tenantId,
          subscriptionId,
        },
      },
    });

    await this.prisma.subscriptionFact.upsert({
      where: {
        tenantId_subscriptionId: {
          tenantId: envelope.tenantId,
          subscriptionId,
        },
      },
      create: {
        tenantId: envelope.tenantId,
        subscriptionId,
        membershipPlanId,
        planName,
        status: 'ACTIVE',
        endDate,
      },
      update: {
        membershipPlanId: membershipPlanId || undefined,
        planName: planName || undefined,
        status: 'ACTIVE',
        endDate: endDate ?? undefined,
      },
    });

    await this.prisma.subscriptionLifecycleFact.create({
      data: {
        tenantId: envelope.tenantId,
        subscriptionId,
        eventType: purpose === 'RENEWAL' ? 'RENEWED' : 'ACTIVATED',
        occurredAt: new Date(envelope.occurredAt),
        sourceEventId: envelope.eventId,
      },
    });

    if (!existing) {
      await this.bump(envelope.tenantId, {
        activeSubscriptions: 1,
        pendingSubscriptions: 0,
      });
      return;
    }

    const delta: CounterDelta = { activeSubscriptions: 1 };
    const prevField = STATUS_FIELDS[existing.status];
    if (prevField && existing.status !== 'ACTIVE') {
      delta[prevField] = -1;
    } else if (existing.status === 'ACTIVE') {
      delta.activeSubscriptions = 0;
    }
    await this.bump(envelope.tenantId, delta);
  }

  private async onSubscriptionStatusChanged(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const subscriptionId = String(envelope.data.subscriptionId);
    const status = String(envelope.data.status);
    const previousStatus = String(envelope.data.previousStatus ?? '');
    const membershipPlanId = String(envelope.data.membershipPlanId ?? '');
    const planName = String(envelope.data.planName ?? '');
    const endDate = envelope.data.endDate
      ? new Date(String(envelope.data.endDate))
      : null;

    const existing = await this.prisma.subscriptionFact.findUnique({
      where: {
        tenantId_subscriptionId: {
          tenantId: envelope.tenantId,
          subscriptionId,
        },
      },
    });

    await this.prisma.subscriptionFact.upsert({
      where: {
        tenantId_subscriptionId: {
          tenantId: envelope.tenantId,
          subscriptionId,
        },
      },
      create: {
        tenantId: envelope.tenantId,
        subscriptionId,
        membershipPlanId,
        planName,
        status,
        endDate,
      },
      update: {
        status,
        membershipPlanId: membershipPlanId || undefined,
        planName: planName || undefined,
        endDate: endDate ?? undefined,
      },
    });

    if (status === 'CANCELLED') {
      await this.prisma.subscriptionLifecycleFact.create({
        data: {
          tenantId: envelope.tenantId,
          subscriptionId,
          eventType: 'CANCELLED',
          occurredAt: new Date(envelope.occurredAt),
          sourceEventId: envelope.eventId,
        },
      });
    }

    const delta: CounterDelta = {};
    const from = previousStatus || existing?.status;
    if (from && STATUS_FIELDS[from]) {
      delta[STATUS_FIELDS[from]] = -1;
    }
    if (STATUS_FIELDS[status]) {
      const key = STATUS_FIELDS[status];
      const current = Number(delta[key] ?? 0);
      delta[key] = current + 1;
    }
    if (!existing && !previousStatus && STATUS_FIELDS[status]) {
      // first sighting without prior counter — only increment new status
      for (const k of Object.keys(delta) as Array<keyof CounterDelta>) {
        if (typeof delta[k] === 'number' && delta[k] < 0) {
          delta[k] = 0;
        }
      }
    }
    await this.bump(envelope.tenantId, delta);
  }

  private async onPaymentSucceeded(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const amount = new Prisma.Decimal(String(envelope.data.totalAmount ?? 0));
    const purpose = String(envelope.data.purpose ?? 'PURCHASE');
    const isRefund = purpose === 'REFUND' || amount.lt(0);

    await this.prisma.paymentFact.create({
      data: {
        tenantId: envelope.tenantId,
        paymentId: String(envelope.data.paymentId),
        amount,
        currency: String(envelope.data.currency ?? 'INR'),
        paymentMethod: String(envelope.data.paymentMethod ?? 'UNKNOWN'),
        purpose,
        paidAt: new Date(String(envelope.data.paidAt ?? envelope.occurredAt)),
        isRefund,
        sourceEventId: envelope.eventId,
      },
    });
  }

  private async onPaymentRefunded(
    envelope: DomainEventEnvelope,
  ): Promise<void> {
    const amount = new Prisma.Decimal(String(envelope.data.totalAmount ?? 0))
      .abs()
      .negated();

    await this.prisma.paymentFact.create({
      data: {
        tenantId: envelope.tenantId,
        paymentId: String(envelope.data.paymentId),
        amount,
        currency: String(envelope.data.currency ?? 'INR'),
        paymentMethod: String(envelope.data.paymentMethod ?? 'UNKNOWN'),
        purpose: 'REFUND',
        paidAt: new Date(String(envelope.data.paidAt ?? envelope.occurredAt)),
        isRefund: true,
        sourceEventId: envelope.eventId,
      },
    });
  }

  private onInvoiceGenerated(envelope: DomainEventEnvelope): void {
    // Paid invoices reduce outstanding DRAFT counts when previously tracked.
    // For now treat generated (from payment) as already paid — no outstanding bump.
    void envelope;
  }

  private async onCheckedIn(envelope: DomainEventEnvelope): Promise<void> {
    const checkInTime = new Date(
      String(envelope.data.checkInTime ?? envelope.occurredAt),
    );
    const timezone = await this.resolveTimezone(envelope.tenantId);
    const ymd = getZonedYmd(checkInTime, timezone);

    await this.prisma.attendanceFact.create({
      data: {
        tenantId: envelope.tenantId,
        attendanceId: envelope.data.attendanceId
          ? String(envelope.data.attendanceId)
          : null,
        customerId: envelope.data.customerId
          ? String(envelope.data.customerId)
          : null,
        accessStatus: 'ALLOWED',
        checkInTime,
        hourOfDay: zonedHour(checkInTime, timezone),
        weekday: zonedWeekday(checkInTime, timezone),
        sourceEventId: envelope.eventId,
      },
    });

    await this.bump(envelope.tenantId, { membersCurrentlyInside: 1 });
    void ymd;
  }

  private async onCheckedOut(envelope: DomainEventEnvelope): Promise<void> {
    const attendanceId = envelope.data.attendanceId
      ? String(envelope.data.attendanceId)
      : null;
    const checkOutTime = new Date(
      String(envelope.data.checkOutTime ?? envelope.occurredAt),
    );
    const durationMinutes =
      envelope.data.durationMinutes != null
        ? Number(envelope.data.durationMinutes)
        : null;

    if (attendanceId) {
      const fact = await this.prisma.attendanceFact.findFirst({
        where: {
          tenantId: envelope.tenantId,
          attendanceId,
          accessStatus: 'ALLOWED',
          checkOutTime: null,
        },
        orderBy: { checkInTime: 'desc' },
      });
      if (fact) {
        await this.prisma.attendanceFact.update({
          where: { id: fact.id },
          data: { checkOutTime, durationMinutes },
        });
      }
    }

    await this.bump(envelope.tenantId, { membersCurrentlyInside: -1 });
  }

  private async onDenied(envelope: DomainEventEnvelope): Promise<void> {
    const checkInTime = new Date(
      String(envelope.data.checkInTime ?? envelope.occurredAt),
    );
    const timezone = await this.resolveTimezone(envelope.tenantId);

    await this.prisma.attendanceFact.create({
      data: {
        tenantId: envelope.tenantId,
        attendanceId: envelope.data.attendanceId
          ? String(envelope.data.attendanceId)
          : null,
        customerId: envelope.data.customerId
          ? String(envelope.data.customerId)
          : null,
        accessStatus: 'DENIED',
        checkInTime,
        hourOfDay: zonedHour(checkInTime, timezone),
        weekday: zonedWeekday(checkInTime, timezone),
        sourceEventId: envelope.eventId,
      },
    });
  }

  private async resolveTimezone(tenantId: string): Promise<string> {
    const row = await this.prisma.tenantProjection.findUnique({
      where: { tenantId },
    });
    return row?.timezone ?? 'UTC';
  }
}
