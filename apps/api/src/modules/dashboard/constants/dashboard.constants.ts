export const DASHBOARD_CACHE_VERSION = 1;

/** Cache key builders for a future Redis layer — do not change without bumping version. */
export function dashboardCacheKey(
  segment: string,
  tenantId: string,
  extra = '',
): string {
  return `dashboard:v${DASHBOARD_CACHE_VERSION}:${tenantId}:${segment}${extra ? `:${extra}` : ''}`;
}
