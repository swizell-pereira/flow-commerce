import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DomainEventBus } from '../../common/events/domain-event.bus';
import { RabbitMqPublisher } from './rabbitmq.publisher';

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot({
      wildcard: false,
      delimiter: '.',
      maxListeners: 20,
    }),
  ],
  providers: [RabbitMqPublisher, DomainEventBus],
  exports: [RabbitMqPublisher, DomainEventBus, EventEmitterModule],
})
export class MessagingModule {}
