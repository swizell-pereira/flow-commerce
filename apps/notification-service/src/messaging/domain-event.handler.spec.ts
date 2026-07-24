import { Test, TestingModule } from '@nestjs/testing';
import { DomainEventHandler } from './domain-event.handler';
import { NotificationService } from '../notifications/notification.service';
import { DOMAIN_EVENTS } from './domain-events';

describe('DomainEventHandler', () => {
  let handler: DomainEventHandler;
  const notifications = { enqueueFromEvent: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DomainEventHandler,
        { provide: NotificationService, useValue: notifications },
      ],
    }).compile();
    handler = module.get(DomainEventHandler);
  });

  it('maps payment.succeeded to template', async () => {
    await handler.handle({
      eventId: 'e1',
      type: DOMAIN_EVENTS.PAYMENT_SUCCEEDED,
      tenantId: 't1',
      occurredAt: new Date().toISOString(),
      data: { paymentId: 'p1', totalAmount: '10', currency: 'INR', customerId: 'c1' },
    });
    expect(notifications.enqueueFromEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ templateKey: 'payment_succeeded' }),
    );
  });

  it('ignores unknown events', async () => {
    await handler.handle({
      eventId: 'e2',
      type: 'unknown.event',
      tenantId: 't1',
      occurredAt: new Date().toISOString(),
      data: {},
    });
    expect(notifications.enqueueFromEvent).not.toHaveBeenCalled();
  });
});
