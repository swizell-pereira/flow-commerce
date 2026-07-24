import { Module } from '@nestjs/common';
import { EligibilityClient } from './eligibility.client';

@Module({
  providers: [EligibilityClient],
  exports: [EligibilityClient],
})
export class EligibilityModule {}
