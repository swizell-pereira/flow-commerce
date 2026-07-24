import { resolveAnalyticsRange, type DateRangePreset } from './timezone.util';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';

export function parseDashboardRange(
  timeZone: string,
  query: DashboardRangeQueryDto,
) {
  const preset = query.preset as DateRangePreset | undefined;
  return resolveAnalyticsRange({
    timeZone,
    preset,
    from: query.from,
    to: query.to,
  });
}
