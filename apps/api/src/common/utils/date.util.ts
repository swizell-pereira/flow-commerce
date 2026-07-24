import { DurationUnit } from '@prisma/client';

/** Normalize to UTC midnight for date-only comparisons. */
export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function addDuration(
  start: Date,
  duration: number,
  unit: DurationUnit,
): Date {
  const base = startOfUtcDay(start);
  const result = new Date(base);

  switch (unit) {
    case DurationUnit.DAY:
      result.setUTCDate(result.getUTCDate() + duration);
      break;
    case DurationUnit.WEEK:
      result.setUTCDate(result.getUTCDate() + duration * 7);
      break;
    case DurationUnit.MONTH:
      result.setUTCMonth(result.getUTCMonth() + duration);
      break;
    case DurationUnit.YEAR:
      result.setUTCFullYear(result.getUTCFullYear() + duration);
      break;
    default:
      result.setUTCDate(result.getUTCDate() + duration);
  }

  return result;
}

/** Inclusive calendar-day difference (UTC). */
export function diffUtcDays(from: Date, to: Date): number {
  const a = startOfUtcDay(from).getTime();
  const b = startOfUtcDay(to).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function addUtcDays(date: Date, days: number): Date {
  const result = startOfUtcDay(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function utcYear(date: Date): number {
  return startOfUtcDay(date).getUTCFullYear();
}

/** Exclusive end of UTC calendar day (start of next day). */
export function endOfUtcDayExclusive(date: Date): Date {
  return addUtcDays(startOfUtcDay(date), 1);
}
