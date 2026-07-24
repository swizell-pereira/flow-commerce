import { ServiceUnavailableException } from '@nestjs/common';

export type ProbeStatus = 'ok' | 'error' | 'skipped' | 'degraded';

export interface ProbeCheck {
  status: ProbeStatus;
  latencyMs?: number;
  message?: string;
}

export interface ReadinessResult {
  status: 'ok' | 'error' | 'degraded';
  service: string;
  timestamp: string;
  checks: Record<string, ProbeCheck>;
}

export interface LivenessResult {
  status: 'ok';
  service: string;
  timestamp: string;
}

export function createLiveness(service: string): LivenessResult {
  return {
    status: 'ok',
    service,
    timestamp: new Date().toISOString(),
  };
}

/** Throws HTTP 503 when readiness status is not ok. */
export function assertReadyOrThrow<T extends { status: string }>(result: T): T {
  if (result.status === 'error') {
    throw new ServiceUnavailableException(result);
  }
  return result;
}

export function overallStatus(
  checks: Record<string, ProbeCheck>,
  criticalKeys: string[],
): 'ok' | 'error' | 'degraded' {
  for (const key of criticalKeys) {
    const check = checks[key];
    if (check && check.status === 'error') {
      return 'error';
    }
  }
  const anyDegraded = Object.values(checks).some(
    (c) => c.status === 'error' || c.status === 'degraded',
  );
  return anyDegraded ? 'degraded' : 'ok';
}
