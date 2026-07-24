import { resolveRoute } from './route-table';

describe('resolveRoute', () => {
  it('routes customer attendance history to attendance', () => {
    expect(resolveRoute('/api/v1/customers/abc/attendance').upstream).toBe(
      'attendance',
    );
  });

  it('routes customers to customer upstream', () => {
    expect(resolveRoute('/api/v1/customers').upstream).toBe('customer');
    expect(resolveRoute('/api/v1/customers/abc').upstream).toBe('customer');
  });

  it('routes auth to auth upstream', () => {
    expect(resolveRoute('/api/v1/auth/login').upstream).toBe('auth');
    expect(resolveRoute('/api/v1/users').upstream).toBe('auth');
    expect(resolveRoute('/api/v1/tenants/me').upstream).toBe('auth');
  });

  it('routes payments and invoices to payment', () => {
    expect(resolveRoute('/api/v1/payments').upstream).toBe('payment');
    expect(resolveRoute('/api/v1/invoices/1').upstream).toBe('payment');
  });

  it('falls back to monolith for unknown paths', () => {
    expect(resolveRoute('/api/v1/unknown').upstream).toBe('monolith');
  });
});
