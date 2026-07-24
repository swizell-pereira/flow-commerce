import { ApiProperty } from '@nestjs/swagger';
import { PageOptionsDto } from './page-options.dto';

export class PageMetaDto {
  @ApiProperty()
  readonly page: number;

  @ApiProperty()
  readonly pageSize: number;

  @ApiProperty()
  readonly total: number;

  @ApiProperty()
  readonly totalPages: number;

  @ApiProperty()
  readonly hasNextPage: boolean;

  @ApiProperty()
  readonly hasPreviousPage: boolean;

  constructor(pageOptions: PageOptionsDto, total: number) {
    this.page = pageOptions.page;
    this.pageSize = pageOptions.pageSize;
    this.total = total;
    this.totalPages =
      pageOptions.pageSize > 0
        ? Math.ceil(total / pageOptions.pageSize)
        : 0;
    this.hasNextPage = this.page < this.totalPages;
    this.hasPreviousPage = this.page > 1;
  }
}
