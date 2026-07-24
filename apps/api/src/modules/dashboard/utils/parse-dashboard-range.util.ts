import {
  resolveAnalyticsRange,
  type DateRangePreset,
} from '../../../common/utils/timezone.util';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';

export function parseDashboardRange(
  timeZone: string,
  query: DashboardRangeQueryDto,
) {
  return resolveAnalyticsRange({
    timeZone,
    preset: query.preset as DateRangePreset | undefined,
    from: query.from,
    to: query.to,
  });
}
