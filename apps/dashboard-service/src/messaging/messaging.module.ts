import { Module } from '@nestjs/common';
import { DashboardProjector } from '../dashboard/projectors/dashboard.projector';
import { DomainEventHandler } from './domain-event.handler';
import { RabbitMqConsumer } from './rabbitmq.consumer';

@Module({
  providers: [DashboardProjector, DomainEventHandler, RabbitMqConsumer],
  exports: [RabbitMqConsumer, DomainEventHandler],
})
export class MessagingModule {}
