import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { InvoiceQueryDto } from '../dto/invoice-query.dto';
import { PaymentQueryDto } from '../dto/payment-query.dto';
import {
  RefundPaymentDto,
  VoidPaymentDto,
} from '../dto/refund-payment.dto';

@Injectable()
export class PaymentsRemoteClient {
  private readonly logger = new Logger(PaymentsRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('PAYMENT_SERVICE_URL'));
  }

  create(_actor: AuthenticatedUser, dto: CreatePaymentDto, authHeader?: string) {
    return this.forward('POST', '/api/v1/payments', authHeader, dto);
  }

  findMany(
    _actor: AuthenticatedUser,
    query: PaymentQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/payments${this.toPaymentQuery(query)}`,
      authHeader,
    );
  }

  findOne(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/payments/${id}`, authHeader);
  }

  refund(
    _actor: AuthenticatedUser,
    id: string,
    dto: RefundPaymentDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/payments/${id}/refund`,
      authHeader,
      dto,
    );
  }

  voidPayment(
    _actor: AuthenticatedUser,
    id: string,
    dto: VoidPaymentDto,
    authHeader?: string,
  ) {
    return this.forward(
      'POST',
      `/api/v1/payments/${id}/void`,
      authHeader,
      dto,
    );
  }

  findInvoices(
    _actor: AuthenticatedUser,
    query: InvoiceQueryDto,
    authHeader?: string,
  ) {
    return this.forward(
      'GET',
      `/api/v1/invoices${this.toInvoiceQuery(query)}`,
      authHeader,
    );
  }

  findInvoice(_actor: AuthenticatedUser, id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/invoices/${id}`, authHeader);
  }

  private toPaymentQuery(query: PaymentQueryDto): string {
    const params = new URLSearchParams();
    this.appendPage(params, query);
    if (query.customerId) params.set('customerId', query.customerId);
    if (query.subscriptionId) params.set('subscriptionId', query.subscriptionId);
    if (query.status) params.set('status', query.status);
    if (query.paymentMethod) params.set('paymentMethod', query.paymentMethod);
    if (query.paidFrom) params.set('paidFrom', query.paidFrom);
    if (query.paidTo) params.set('paidTo', query.paidTo);
    if (query.minAmount !== undefined) {
      params.set('minAmount', String(query.minAmount));
    }
    if (query.maxAmount !== undefined) {
      params.set('maxAmount', String(query.maxAmount));
    }
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  private toInvoiceQuery(query: InvoiceQueryDto): string {
    const params = new URLSearchParams();
    this.appendPage(params, query);
    if (query.customerId) params.set('customerId', query.customerId);
    if (query.subscriptionId) params.set('subscriptionId', query.subscriptionId);
    if (query.status) params.set('status', query.status);
    if (query.invoiceNumber) params.set('invoiceNumber', query.invoiceNumber);
    if (query.issueFrom) params.set('issueFrom', query.issueFrom);
    if (query.issueTo) params.set('issueTo', query.issueTo);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  private appendPage(
    params: URLSearchParams,
    query: {
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortOrder?: string;
      search?: string;
    },
  ): void {
    if (query.page) params.set('page', String(query.page));
    if (query.pageSize) params.set('pageSize', String(query.pageSize));
    if (query.sortBy) params.set('sortBy', query.sortBy);
    if (query.sortOrder) params.set('sortOrder', query.sortOrder);
    if (query.search) params.set('search', query.search);
  }

  private async forward(
    method: string,
    path: string,
    authHeader?: string,
    body?: unknown,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('PAYMENT_SERVICE_URL');
    const url = new URL(path, base.endsWith('/') ? base : `${base}/`);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      const text = await response.text();
      let json: unknown = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = { message: text };
      }

      if (!response.ok) {
        throw new HttpException(
          (json as object) ?? { message: 'Payment upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Payment proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Payment service unavailable',
        errorCode: 'PAYMENT_UNAVAILABLE',
      });
    }
  }
}
