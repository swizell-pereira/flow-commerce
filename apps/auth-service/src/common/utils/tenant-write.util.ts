import { NotFoundException } from '@nestjs/common';
import { ErrorCode } from '@flowcommerce/shared-types';
import { notDeleted } from './prisma-query.util';

type DelegateWithUpdateMany = {
  updateMany: (args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }) => Promise<{ count: number }>;
  findFirst: (args: {
    where: Record<string, unknown>;
  }) => Promise<unknown | null>;
};

/**
 * Tenant-scoped update that never mutates another tenant's row.
 * Uses updateMany(id + tenantId + not deleted) then re-fetches.
 */
export async function updateTenantScoped<T>(
  delegate: DelegateWithUpdateMany,
  args: {
    id: string;
    tenantId: string;
    data: Record<string, unknown>;
    notFoundMessage: string;
    notFoundCode?: ErrorCode;
  },
): Promise<T> {
  const result = await delegate.updateMany({
    where: {
      id: args.id,
      tenantId: args.tenantId,
      ...notDeleted(),
    },
    data: args.data,
  });

  if (result.count === 0) {
    throw new NotFoundException({
      message: args.notFoundMessage,
      errorCode: args.notFoundCode ?? ErrorCode.NOT_FOUND,
    });
  }

  const row = await delegate.findFirst({
    where: { id: args.id, tenantId: args.tenantId },
  });

  if (!row) {
    throw new NotFoundException({
      message: args.notFoundMessage,
      errorCode: args.notFoundCode ?? ErrorCode.NOT_FOUND,
    });
  }

  return row as T;
}
