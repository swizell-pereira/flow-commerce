import { Global, Module } from '@nestjs/common';
import { RabbitMqPublisher } from '@flowcommerce/shared-utils';
import { DomainEventBus } from './domain-event.bus';

@Global()
@Module({
  providers: [RabbitMqPublisher, DomainEventBus],
  exports: [RabbitMqPublisher, DomainEventBus],
})
export class MessagingModule {}
