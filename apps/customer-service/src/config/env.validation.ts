import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';
import {
  assertJwtSecretStrength,
  formatValidationErrors,
  NodeEnvironment,
  PortTransform,
} from '@flowcommerce/shared-config';

class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  @IsOptional()
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @PortTransform(3007)
  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT = 3007;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN = '30m';

  @IsString()
  @IsOptional()
  RABBITMQ_URL?: string;

  /** Preferred base URL for the delete-guard has-live check. */
  @IsString()
  @IsOptional()
  SUBSCRIPTION_SERVICE_URL?: string;

  /** Fallback base URL used only when SUBSCRIPTION_SERVICE_URL is unset. */
  @IsString()
  @IsOptional()
  MONOLITH_API_URL?: string;

  @IsString()
  @IsNotEmpty()
  INTERNAL_API_KEY!: string;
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
