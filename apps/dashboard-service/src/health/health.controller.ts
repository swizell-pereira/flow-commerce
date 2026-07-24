import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@flowcommerce/shared-auth';
import { assertReadyOrThrow } from '@flowcommerce/shared-utils';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get('health')
  getHealth() {
    return this.health.getLiveness();
  }

  @Public()
  @Get('ready')
  async getReady() {
    return assertReadyOrThrow(await this.health.getReadiness());
  }
}
