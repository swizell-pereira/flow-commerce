import { Injectable } from '@nestjs/common';
import { notDeleted } from '../../../common/utils/prisma-query.util';
import { PrismaService } from '../../../database/prisma.service';

@Injectable()
export class DashboardContextService {
  constructor(private readonly prisma: PrismaService) {}

  async getTenantTimezone(tenantId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id: tenantId, ...notDeleted() },
      select: { timezone: true },
    });
    return tenant?.timezone || 'Asia/Kolkata';
  }
}
