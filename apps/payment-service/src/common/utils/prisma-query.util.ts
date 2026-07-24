import { Prisma } from '@prisma/client';
import { SortOrder } from '../dto/page-options.dto';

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

export function buildSearchFilter(
  search: string | undefined,
  fields: string[],
): { OR: Array<Record<string, { contains: string; mode: 'insensitive' }>> } | undefined {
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
