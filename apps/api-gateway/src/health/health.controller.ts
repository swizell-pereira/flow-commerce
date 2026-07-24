import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '@flowcommerce/shared-auth';
import { HealthService } from './health.service';

@ApiTags('Health')
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Gateway liveness' })
  live() {
    return this.health.getLiveness();
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Gateway readiness (upstream health)' })
  ready() {
    return this.health.assertReady();
  }
}
