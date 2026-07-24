import { Module } from '@nestjs/common';
import { InternalApiKeyGuard } from '../../common/guards/internal-api-key.guard';
import { PrismaModule } from '../../database/prisma.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { InvoicesController } from './controllers/invoices.controller';
import { PaymentsInternalController } from './controllers/payments-internal.controller';
import { PaymentsController } from './controllers/payments.controller';
import { PaymentAccessPolicy } from './policies/payment-access.policy';
import { InvoiceNumberService } from './services/invoice-number.service';
import { InvoiceService } from './services/invoice.service';
import { PaymentProcessingService } from './services/payment-processing.service';
import { PaymentValidationService } from './services/payment-validation.service';
import { PaymentsRemoteClient } from './services/payments-remote.client';
import { PaymentsService } from './services/payments.service';
import { RefundService } from './services/refund.service';

@Module({
  imports: [PrismaModule, SubscriptionsModule],
  controllers: [
    PaymentsController,
    InvoicesController,
    PaymentsInternalController,
  ],
  providers: [
    PaymentsService,
    PaymentsRemoteClient,
    PaymentProcessingService,
    PaymentValidationService,
    InvoiceService,
    InvoiceNumberService,
    RefundService,
    PaymentAccessPolicy,
    InternalApiKeyGuard,
  ],
  exports: [PaymentsService, InvoiceService],
})
export class PaymentsModule {}
