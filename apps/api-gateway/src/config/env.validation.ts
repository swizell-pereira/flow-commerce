import { plainToInstance, Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';
import {
  assertJwtSecretStrength,
  formatValidationErrors,
  NodeEnvironment,
} from '@flowcommerce/shared-config';

function IntTransform(defaultValue: number) {
  return Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return defaultValue;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  });
}

class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  @IsOptional()
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @IntTransform(3080)
  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT = 3080;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN = '30m';

  @IsString()
  @IsOptional()
  /** Comma-separated browser origins (e.g. web :3001 and local next :3008). */
  CORS_ORIGIN = 'http://localhost:3001,http://localhost:3008';

  /** Strangler fallback / auth+users+tenants until auth-service exists. */
  @IsString()
  @IsNotEmpty()
  @Matches(/^https?:\/\/.+/)
  MONOLITH_API_URL!: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  AUTH_SERVICE_URL?: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  CUSTOMER_SERVICE_URL?: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  SUBSCRIPTION_SERVICE_URL?: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  PAYMENT_SERVICE_URL?: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  ATTENDANCE_SERVICE_URL?: string;

  @IsString()
  @IsOptional()
  @Matches(/^https?:\/\/.+/)
  DASHBOARD_SERVICE_URL?: string;

  @IntTransform(60_000)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_TTL_MS = 60_000;

  @IntTransform(120)
  @IsInt()
  @Min(1)
  @IsOptional()
  RATE_LIMIT_LIMIT = 120;

  @IntTransform(20)
  @IsInt()
  @Min(1)
  @IsOptional()
  AUTH_RATE_LIMIT_LIMIT = 20;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed: ${formatValidationErrors(errors)}`,
    );
  }
  assertJwtSecretStrength(validated.NODE_ENV, validated.JWT_SECRET);
  return validated;
}
