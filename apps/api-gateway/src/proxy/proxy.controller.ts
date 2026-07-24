import { All, Controller, NotFoundException, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '@flowcommerce/shared-auth';
import type { Request, Response } from 'express';
import { ProxyService } from './proxy.service';

/**
 * Catch-all reverse proxy for `/api/v1/**`.
 * Auth is enforced by global GatewayJwtAuthGuard (public paths allowlisted).
 */
@ApiExcludeController()
@ApiBearerAuth()
@Controller()
export class ProxyController {
  constructor(private readonly proxy: ProxyService) {}

  @All('*')
  async handle(
    @Req() req: Request,
    @Res() res: Response,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<void> {
    const path = (req.originalUrl ?? req.url).split('?')[0] ?? '';
    if (!path.startsWith('/api/v1')) {
      throw new NotFoundException({
        message: 'Not found',
        errorCode: 'NOT_FOUND',
      });
    }
    await this.proxy.forward(req, res, user);
  }
}
