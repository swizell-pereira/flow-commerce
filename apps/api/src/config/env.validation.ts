import { plainToInstance, Transform } from 'class-transformer';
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

enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  @IsOptional()
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return 3000;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  })
  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  JWT_EXPIRES_IN!: string;

  /** Comma-separated allowed CORS origins */
  @IsString()
  @IsOptional()
  /** Comma-separated browser origins (e.g. web :3001 and local next :3008). */
  CORS_ORIGIN = 'http://localhost:3001,http://localhost:3008';

  /** Optional until Phase 4 */
  @IsString()
  @IsOptional()
  REDIS_URL?: string;

  /** Optional until Phase 5 */
  @IsString()
  @IsOptional()
  RABBITMQ_URL?: string;

  /** Optional strangler cutover to dashboard-service */
  @IsString()
  @IsOptional()
  DASHBOARD_SERVICE_URL?: string;

  /** Optional strangler cutover to attendance-service */
  @IsString()
  @IsOptional()
  ATTENDANCE_SERVICE_URL?: string;

  /** Optional strangler cutover to payment-service */
  @IsString()
  @IsOptional()
  PAYMENT_SERVICE_URL?: string;

  /** Optional strangler cutover to subscription-service */
  @IsString()
  @IsOptional()
  SUBSCRIPTION_SERVICE_URL?: string;

  /** Optional strangler cutover to customer-service */
  @IsString()
  @IsOptional()
  CUSTOMER_SERVICE_URL?: string;

  /** Optional strangler cutover to auth-service */
  @IsString()
  @IsOptional()
  AUTH_SERVICE_URL?: string;

  /** Shared key for internal service-to-service calls */
  @IsString()
  @IsOptional()
  INTERNAL_API_KEY?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .join('; ');

    throw new Error(`Environment validation failed: ${messages}`);
  }

  if (
    validated.NODE_ENV === NodeEnvironment.Production &&
    (validated.JWT_SECRET.length < 32 ||
      /change-me|secret-min/i.test(validated.JWT_SECRET))
  ) {
    throw new Error(
      'Environment validation failed: JWT_SECRET must be a strong secret (min 32 chars) in production',
    );
  }

  return validated;
}
