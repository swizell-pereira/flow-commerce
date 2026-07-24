import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { CurrentUser, Roles, UserRole } from '@flowcommerce/shared-auth';
import { ResponsePayload } from '../../common/interfaces/api-response.interface';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { PaymentQueryDto } from '../dto/payment-query.dto';
import { PaymentResponseDto } from '../dto/payment-response.dto';
import {
  RefundPaymentDto,
  VoidPaymentDto,
} from '../dto/refund-payment.dto';
import { PaymentsService } from '../services/payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'List payments with filters and pagination' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaymentQueryDto,
  ): Promise<ResponsePayload<PaymentResponseDto[]>> {
    return this.paymentsService.findMany(user, query);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get a payment by id' })
  @ApiResponse({ status: 200, type: PaymentResponseDto })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.findOne(user, id);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Record a payment (desk or gateway). PAID generates an invoice.',
  })
  @ApiResponse({ status: 201, type: PaymentResponseDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePaymentDto,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.create(user, dto);
  }

  @Post(':id/refund')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Refund a PAID payment (compensating record; subscription unchanged)',
  })
  refund(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundPaymentDto,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.refund(user, id, dto);
  }

  @Post(':id/void')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Void a PENDING payment before settlement' })
  voidPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidPaymentDto,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.voidPayment(user, id, dto);
  }
}
