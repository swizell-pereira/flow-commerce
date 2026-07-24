import { Controller, Get, Header } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '@flowcommerce/shared-auth';
import { listRoutes } from '../proxy/route-table';

@ApiExcludeController()
@SkipThrottle()
@Controller()
export class DocsPortalController {
  constructor(private readonly config: ConfigService) {}

  @Public()
  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  portal(): string {
    const upstreams = [
      ['Monolith (fallback)', this.config.get('MONOLITH_API_URL')],
      ['Auth', this.config.get('AUTH_SERVICE_URL')],
      ['Customer', this.config.get('CUSTOMER_SERVICE_URL')],
      ['Subscription', this.config.get('SUBSCRIPTION_SERVICE_URL')],
      ['Payment', this.config.get('PAYMENT_SERVICE_URL')],
      ['Attendance', this.config.get('ATTENDANCE_SERVICE_URL')],
      ['Dashboard', this.config.get('DASHBOARD_SERVICE_URL')],
    ] as const;

    const links = upstreams
      .filter(([, url]) => Boolean(url))
      .map(
        ([name, url]) =>
          `<li><strong>${name}</strong>: <a href="${url}/docs" target="_blank" rel="noreferrer">${url}/docs</a></li>`,
      )
      .join('\n');

    const routes = listRoutes()
      .map(
        (r) =>
          `<tr><td><code>${r.prefix}</code></td><td>${r.upstream}</td></tr>`,
      )
      .join('\n');

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>FlowCommerce API Gateway</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 2rem; max-width: 52rem; color: #111; }
    code { background: #f4f4f5; padding: 0.1rem 0.35rem; border-radius: 4px; }
    table { border-collapse: collapse; width: 100%; margin-top: 1rem; }
    th, td { border: 1px solid #e4e4e7; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #fafafa; }
  </style>
</head>
<body>
  <h1>FlowCommerce API Gateway</h1>
  <p>Public edge entry. Upstream OpenAPI UIs:</p>
  <ul>${links}</ul>
  <h2>Route table</h2>
  <table>
    <thead><tr><th>Prefix</th><th>Upstream</th></tr></thead>
    <tbody>${routes}</tbody>
  </table>
  <p><a href="/health">/health</a> · <a href="/ready">/ready</a> · <a href="/metrics">/metrics</a></p>
</body>
</html>`;
  }
}
