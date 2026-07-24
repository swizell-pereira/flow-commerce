import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { DomainEventHandler } from './domain-event.handler';
import { RabbitMqConsumer } from './rabbitmq.consumer';

@Module({
  imports: [NotificationsModule],
  providers: [DomainEventHandler, RabbitMqConsumer],
  exports: [RabbitMqConsumer, DomainEventHandler],
})
export class MessagingModule {}
