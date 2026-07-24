import { Transform } from 'class-transformer';

/** Coerce env PORT strings (Docker) to integers for class-validator @IsInt. */
export function PortTransform(defaultPort: number) {
  return Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return defaultPort;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  });
}

export enum NodeEnvironment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export function assertJwtSecretStrength(
  nodeEnv: string | undefined,
  jwtSecret: string | undefined,
): void {
  if (!jwtSecret) return;
  if (
    nodeEnv === NodeEnvironment.Production &&
    (jwtSecret.length < 32 || /change-me|secret-min/i.test(jwtSecret))
  ) {
    throw new Error(
      'JWT_SECRET must be a strong secret (min 32 chars) in production',
    );
  }
}

export function formatValidationErrors(
  errors: Array<{ constraints?: Record<string, string> }>,
): string {
  return errors
    .map((e) => Object.values(e.constraints ?? {}).join(', '))
    .join('; ');
}
