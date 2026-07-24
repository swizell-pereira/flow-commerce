import { Prisma } from '@prisma/client';
import { SortOrder } from '../dto/page-options.dto';

export function notDeleted(): { deletedAt: null } {
  return { deletedAt: null };
}

export function buildOrderBy(
  sortBy: string | undefined,
  sortOrder: SortOrder,
  allowedFields: string[],
  defaultField = 'createdAt',
): Record<string, Prisma.SortOrder> {
  const field =
    sortBy && allowedFields.includes(sortBy) ? sortBy : defaultField;

  return { [field]: sortOrder };
}

/**
 * Case-insensitive contains OR across scalar string fields.
 * Returns undefined when search is empty so callers can spread safely.
 */
export function buildSearchFilter(
  search: string | undefined,
  fields: string[],
):
  | { OR: Array<Record<string, { contains: string; mode: 'insensitive' }>> }
  | undefined {
  if (!search?.trim() || fields.length === 0) {
    return undefined;
  }

  const term = search.trim();

  return {
    OR: fields.map((field) => ({
      [field]: { contains: term, mode: 'insensitive' as const },
    })),
  };
}

/** Base where clause for every tenant-owned list/read query. */
export function tenantNotDeletedWhere(tenantId: string): {
  tenantId: string;
  deletedAt: null;
} {
  return { tenantId, ...notDeleted() };
}
