import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { UserRole } from '@flowcommerce/shared-auth';
import { ErrorCode } from '@flowcommerce/shared-types';
import {
  getCorrelationId,
  getRequestId,
} from '@flowcommerce/shared-utils';
import type { Request, Response } from 'express';
import { AuthRateLimiter } from '../rate-limit/auth-rate-limiter';
import { resolveRoute, type UpstreamName } from './route-table';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

/** Client must never set these — gateway injects from JWT. */
const STRIP_FROM_CLIENT = new Set([
  'x-tenant-id',
  'x-user-id',
  'x-user-role',
  'x-token-version',
]);

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly authRateLimiter: AuthRateLimiter,
  ) {}

  resolveUpstreamBase(name: UpstreamName): string {
    const monolith = this.config.getOrThrow<string>('MONOLITH_API_URL');
    const map: Record<UpstreamName, string | undefined> = {
      monolith,
      auth: this.config.get<string>('AUTH_SERVICE_URL') ?? monolith,
      customer: this.config.get<string>('CUSTOMER_SERVICE_URL') ?? monolith,
      subscription:
        this.config.get<string>('SUBSCRIPTION_SERVICE_URL') ?? monolith,
      payment: this.config.get<string>('PAYMENT_SERVICE_URL') ?? monolith,
      attendance: this.config.get<string>('ATTENDANCE_SERVICE_URL') ?? monolith,
      dashboard: this.config.get<string>('DASHBOARD_SERVICE_URL') ?? monolith,
    };
    return map[name]!;
  }

  /**
   * Coarse edge RBAC — services remain authoritative.
   * MEMBER is limited to customer-facing prefixes.
   */
  assertCoarseRbac(
    user: AuthenticatedUser | undefined,
    pathname: string,
  ): void {
    if (!user) return;
    if (user.role !== UserRole.MEMBER) return;

    const path = pathname.split('?')[0] ?? pathname;
    const allowed =
      path.startsWith('/api/v1/auth') ||
      path.startsWith('/api/v1/customers') ||
      path.startsWith('/api/v1/subscriptions') ||
      path.startsWith('/api/v1/payments') ||
      path.startsWith('/api/v1/invoices') ||
      path.startsWith('/api/v1/attendance') ||
      path.startsWith('/api/v1/membership-plans');

    if (!allowed) {
      throw new ForbiddenException({
        message: 'Insufficient permissions',
        errorCode: ErrorCode.AUTH_FORBIDDEN,
      });
    }
  }

  async forward(
    req: Request,
    res: Response,
    user?: AuthenticatedUser,
  ): Promise<void> {
    const pathname = req.originalUrl.split('?')[0] ?? req.path;
    const method = req.method.toUpperCase();

    if (
      method === 'POST' &&
      (pathname === '/api/v1/auth/login' ||
        pathname === '/api/v1/auth/register' ||
        pathname === '/api/v1/auth/login/' ||
        pathname === '/api/v1/auth/register/')
    ) {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      this.authRateLimiter.assertAllowed(`${method}:${pathname}:${ip}`);
    }

    const match = resolveRoute(pathname);
    this.assertCoarseRbac(user, pathname);

    const base = this.resolveUpstreamBase(match.upstream);
    const target = new URL(
      req.originalUrl,
      base.endsWith('/') ? base : `${base}/`,
    );

    const headers = this.buildUpstreamHeaders(req, user);

    let body: string | undefined;
    if (!['GET', 'HEAD'].includes(method)) {
      if (req.body !== undefined && req.body !== null) {
        body =
          typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
        if (!headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
      }
    }

    this.logger.log(
      JSON.stringify({
        msg: 'gateway_proxy',
        method: req.method,
        path: pathname,
        upstream: match.upstream,
        target: target.origin,
        requestId: getRequestId(),
      }),
    );

    try {
      const upstream = await fetch(target, {
        method: req.method,
        headers,
        body,
        redirect: 'manual',
      });

      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        if (HOP_BY_HOP.has(key.toLowerCase())) return;
        if (key.toLowerCase() === 'content-encoding') return;
        res.setHeader(key, value);
      });

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch (error) {
      this.logger.error(
        `Upstream failed upstream=${match.upstream}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Upstream service unavailable',
        errorCode: ErrorCode.INTERNAL_ERROR,
        meta: { upstream: match.upstream },
      });
    }
  }

  private buildUpstreamHeaders(
    req: Request,
    user?: AuthenticatedUser,
  ): Headers {
    const headers = new Headers();

    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      const lower = key.toLowerCase();
      if (HOP_BY_HOP.has(lower) || STRIP_FROM_CLIENT.has(lower)) continue;
      if (Array.isArray(value)) {
        headers.set(key, value.join(','));
      } else {
        headers.set(key, value);
      }
    }

    const requestId = getRequestId();
    const correlationId = getCorrelationId();
    if (requestId) headers.set('x-request-id', requestId);
    if (correlationId) headers.set('x-correlation-id', correlationId);

    if (user) {
      headers.set('x-user-id', user.id);
      headers.set('x-tenant-id', user.tenantId);
      headers.set('x-user-role', user.role);
      headers.set('x-token-version', String(user.tokenVersion));
    }

    return headers;
  }
}
