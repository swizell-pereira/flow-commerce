export type UpstreamName =
  | 'monolith'
  | 'auth'
  | 'customer'
  | 'subscription'
  | 'payment'
  | 'attendance'
  | 'dashboard';

export interface RouteMatch {
  upstream: UpstreamName;
  /** Path prefix matched (for logging). */
  prefix: string;
}

/**
 * Path-based routing table (public `/api/v1` preserved).
 * More specific prefixes must be listed before broader ones.
 */
const ROUTES: Array<{ prefix: string; upstream: UpstreamName }> = [
  { prefix: '/api/v1/auth', upstream: 'auth' },
  { prefix: '/api/v1/users', upstream: 'auth' },
  { prefix: '/api/v1/tenants', upstream: 'auth' },
  { prefix: '/api/v1/membership-plans', upstream: 'subscription' },
  { prefix: '/api/v1/subscriptions', upstream: 'subscription' },
  { prefix: '/api/v1/payments', upstream: 'payment' },
  { prefix: '/api/v1/invoices', upstream: 'payment' },
  { prefix: '/api/v1/attendance', upstream: 'attendance' },
  { prefix: '/api/v1/dashboard', upstream: 'dashboard' },
];

/** `/api/v1/customers/:id/attendance` lives on attendance-service. */
const CUSTOMER_ATTENDANCE = /^\/api\/v1\/customers\/[^/]+\/attendance(?:\/|$)/;

export function resolveRoute(pathname: string): RouteMatch {
  const path = pathname.split('?')[0] ?? pathname;

  if (CUSTOMER_ATTENDANCE.test(path)) {
    return {
      upstream: 'attendance',
      prefix: '/api/v1/customers/*/attendance',
    };
  }

  if (path === '/api/v1/customers' || path.startsWith('/api/v1/customers/')) {
    return { upstream: 'customer', prefix: '/api/v1/customers' };
  }

  for (const route of ROUTES) {
    if (path === route.prefix || path.startsWith(`${route.prefix}/`)) {
      return { upstream: route.upstream, prefix: route.prefix };
    }
  }
  return { upstream: 'monolith', prefix: '/api/v1' };
}

export function listRoutes(): Array<{ prefix: string; upstream: UpstreamName }> {
  return [
    { prefix: '/api/v1/customers/*/attendance', upstream: 'attendance' },
    { prefix: '/api/v1/customers', upstream: 'customer' },
    ...ROUTES,
  ];
}
