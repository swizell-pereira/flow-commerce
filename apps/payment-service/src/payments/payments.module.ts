import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { InvoicesController } from './controllers/invoices.controller';
import { PaymentsController } from './controllers/payments.controller';
import { PaymentAccessPolicy } from './policies/payment-access.policy';
import { InvoiceNumberService } from './services/invoice-number.service';
import { InvoiceService } from './services/invoice.service';
import { PaymentProcessingService } from './services/payment-processing.service';
import { PaymentValidationService } from './services/payment-validation.service';
import { PaymentsService } from './services/payments.service';
import { RefundService } from './services/refund.service';

@Module({
  imports: [PrismaModule, SubscriptionModule],
  controllers: [PaymentsController, InvoicesController],
  providers: [
    PaymentsService,
    PaymentProcessingService,
    PaymentValidationService,
    InvoiceService,
    InvoiceNumberService,
    RefundService,
    PaymentAccessPolicy,
  ],
  exports: [PaymentsService, InvoiceService],
})
export class PaymentsModule {}
