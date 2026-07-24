export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class PageOptionsDto {
  page: number = 1;
  pageSize: number = 20;
  sortOrder: SortOrder = SortOrder.DESC;
  sortBy?: string;
  search?: string;

  get skip(): number {
    return (this.page - 1) * this.pageSize;
  }
}

export function buildOrderBy(
  sortBy: string | undefined,
  sortOrder: SortOrder,
  allowedFields: string[],
  defaultField = 'createdAt',
): Record<string, 'asc' | 'desc'> {
  const field =
    sortBy && allowedFields.includes(sortBy) ? sortBy : defaultField;
  return { [field]: sortOrder };
}
