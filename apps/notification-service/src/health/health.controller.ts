import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { assertReadyOrThrow } from '@flowcommerce/shared-utils';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('health')
  @ApiOperation({ summary: 'Liveness' })
  live() {
    return this.health.getLiveness();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness (database required)' })
  async ready() {
    return assertReadyOrThrow(await this.health.getReadiness());
  }
}
