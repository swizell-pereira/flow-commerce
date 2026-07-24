import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { InvoiceQueryDto } from '../dto/invoice-query.dto';
import { InvoiceResponseDto } from '../dto/invoice-response.dto';
import { PaymentsService } from '../services/payments.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'List invoices with filters and pagination' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InvoiceQueryDto,
  ): Promise<ResponsePayload<InvoiceResponseDto[]>> {
    return this.paymentsService.findInvoices(user, query);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get an invoice by id' })
  @ApiResponse({ status: 200, type: InvoiceResponseDto })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvoiceResponseDto> {
    return this.paymentsService.findInvoice(user, id);
  }
}
