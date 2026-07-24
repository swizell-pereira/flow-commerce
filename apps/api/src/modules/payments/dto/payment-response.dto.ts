import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PaymentMethod,
  PaymentPurpose,
  PaymentStatus,
} from '@prisma/client';

export class PaymentResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  subscriptionId!: string;

  @ApiProperty()
  customerId!: string;

  @ApiPropertyOptional({ nullable: true })
  invoiceId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  parentPaymentId!: string | null;

  @ApiProperty()
  amount!: string;

  @ApiProperty()
  taxAmount!: string;

  @ApiProperty()
  totalAmount!: string;

  @ApiProperty()
  discountAmount!: string;

  @ApiPropertyOptional({ nullable: true })
  discountReason!: string | null;

  @ApiProperty()
  currency!: string;

  @ApiProperty({ enum: PaymentMethod })
  paymentMethod!: PaymentMethod;

  @ApiProperty({ enum: PaymentPurpose })
  purpose!: PaymentPurpose;

  @ApiPropertyOptional({ nullable: true })
  transactionReference!: string | null;

  @ApiPropertyOptional({ nullable: true })
  paymentGateway!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gatewayReference!: string | null;

  @ApiProperty({ enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiPropertyOptional({ nullable: true })
  paidAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
