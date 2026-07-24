import {
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '../../common/constants/error-codes';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

/**
 * Strangler client for auth-service (port 3008).
 * Public REST forwards caller JWT; internal validate uses INTERNAL_API_KEY.
 */
@Injectable()
export class AuthRemoteClient {
  private readonly logger = new Logger(AuthRemoteClient.name);

  constructor(private readonly config: ConfigService) {}

  isEnabled(): boolean {
    return Boolean(this.config.get<string>('AUTH_SERVICE_URL'));
  }

  register(body: unknown) {
    return this.forward('POST', '/api/v1/auth/register', undefined, body);
  }

  login(body: unknown) {
    return this.forward('POST', '/api/v1/auth/login', undefined, body);
  }

  me(authHeader?: string) {
    return this.forward('GET', '/api/v1/auth/me', authHeader);
  }

  // --- users ---
  usersFindMany(query: Record<string, string | undefined>, authHeader?: string) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
    const suffix = qs.toString() ? `?${qs}` : '';
    return this.forward('GET', `/api/v1/users${suffix}`, authHeader);
  }

  usersFindOne(id: string, authHeader?: string) {
    return this.forward('GET', `/api/v1/users/${id}`, authHeader);
  }

  usersCreate(body: unknown, authHeader?: string) {
    return this.forward('POST', '/api/v1/users', authHeader, body);
  }

  usersUpdate(id: string, body: unknown, authHeader?: string) {
    return this.forward('PATCH', `/api/v1/users/${id}`, authHeader, body);
  }

  usersDelete(id: string, authHeader?: string) {
    return this.forward('DELETE', `/api/v1/users/${id}`, authHeader);
  }

  usersResetPassword(id: string, body: unknown, authHeader?: string) {
    return this.forward(
      'POST',
      `/api/v1/users/${id}/reset-password`,
      authHeader,
      body,
    );
  }

  // --- tenants ---
  tenantsGetMe(authHeader?: string) {
    return this.forward('GET', '/api/v1/tenants/me', authHeader);
  }

  tenantsUpdateMe(body: unknown, authHeader?: string) {
    return this.forward('PATCH', '/api/v1/tenants/me', authHeader, body);
  }

  async validateJwtUser(payload: JwtPayload): Promise<AuthenticatedUser> {
    const json = await this.forwardInternal('/api/v1/internal/users/validate', {
      userId: payload.sub,
      tokenVersion: payload.tokenVersion,
    });
    const data = (json as { data: AuthenticatedUser & { role: string } }).data;
    if (
      data.tenantId !== payload.tenantId ||
      data.role !== payload.role
    ) {
      throw new UnauthorizedException({
        message: 'Token claims are invalid',
        errorCode: ErrorCode.AUTH_INVALID_TOKEN,
      });
    }
    return {
      id: data.id,
      tenantId: data.tenantId,
      role: data.role as AuthenticatedUser['role'],
      tokenVersion: data.tokenVersion,
      email: '',
      firstName: '',
      lastName: '',
      isActive: true,
    };
  }

  private async forward(
    method: string,
    path: string,
    authHeader?: string,
    body?: unknown,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('AUTH_SERVICE_URL');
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
          (json as object) ?? { message: 'Auth upstream error' },
          response.status,
        );
      }

      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Auth proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Auth service unavailable',
        errorCode: 'AUTH_UNAVAILABLE',
      });
    }
  }

  private async forwardInternal(
    path: string,
    body: Record<string, unknown>,
  ): Promise<unknown> {
    const base = this.config.getOrThrow<string>('AUTH_SERVICE_URL');
    const apiKey = this.config.getOrThrow<string>('INTERNAL_API_KEY');
    const url = new URL(path, base.endsWith('/') ? base : `${base}/`);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-internal-api-key': apiKey,
        },
        body: JSON.stringify(body),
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
          (json as object) ?? { message: 'Auth internal error' },
          response.status,
        );
      }
      return json;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        `Auth internal proxy error path=${path}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new ServiceUnavailableException({
        message: 'Auth service unavailable',
        errorCode: 'AUTH_UNAVAILABLE',
      });
    }
  }
}
