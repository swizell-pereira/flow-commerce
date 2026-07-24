import { Module } from '@nestjs/common';
import { DocsPortalController } from './docs-portal.controller';

@Module({
  controllers: [DocsPortalController],
})
export class DocsModule {}
