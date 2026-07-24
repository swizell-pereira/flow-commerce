/**
 * Timezone-aware calendar helpers using Intl (no extra deps).
 * Bounds are returned as UTC Date instants for Prisma filtering.
 */

export type Ymd = { year: number; month: number; day: number };

export function getZonedYmd(date: Date, timeZone: string): Ymd {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

/**
 * UTC instant corresponding to local midnight in `timeZone` for the given Y-M-D.
 */
export function zonedLocalMidnight(
  timeZone: string,
  year: number,
  month: number,
  day: number,
): Date {
  // Guess UTC noon then adjust using formatted local components.
  let guess = Date.UTC(year, month - 1, day, 12, 0, 0);
  for (let i = 0; i < 3; i += 1) {
    const local = getZonedYmd(new Date(guess), timeZone);
    const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, 12, 0, 0);
    const desiredAsUtc = Date.UTC(year, month - 1, day, 12, 0, 0);
    guess += desiredAsUtc - localAsUtc;
  }

  // Move from ~local noon to local midnight by subtracting local clock time.
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(guess));
  const hour = Number(clock.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(clock.find((p) => p.type === 'minute')?.value ?? 0);
  const second = Number(clock.find((p) => p.type === 'second')?.value ?? 0);
  return new Date(guess - ((hour * 3600 + minute * 60 + second) * 1000));
}

export function zonedDayBounds(
  timeZone: string,
  ref: Date = new Date(),
): { start: Date; endExclusive: Date } {
  const { year, month, day } = getZonedYmd(ref, timeZone);
  const start = zonedLocalMidnight(timeZone, year, month, day);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const n = getZonedYmd(next, 'UTC');
  // Use calendar arithmetic on YMD
  const startYmd = { year, month, day };
  const endYmd = addCalendarDays(startYmd, 1);
  const endExclusive = zonedLocalMidnight(
    timeZone,
    endYmd.year,
    endYmd.month,
    endYmd.day,
  );
  return { start, endExclusive };
}

export function addCalendarDays(ymd: Ymd, days: number): Ymd {
  const dt = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + days));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

export function zonedMonthBounds(
  timeZone: string,
  ref: Date = new Date(),
): { start: Date; endExclusive: Date } {
  const { year, month } = getZonedYmd(ref, timeZone);
  const start = zonedLocalMidnight(timeZone, year, month, 1);
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const endExclusive = zonedLocalMidnight(
    timeZone,
    nextMonth.year,
    nextMonth.month,
    1,
  );
  return { start, endExclusive };
}

export function zonedYearBounds(
  timeZone: string,
  ref: Date = new Date(),
): { start: Date; endExclusive: Date } {
  const { year } = getZonedYmd(ref, timeZone);
  const start = zonedLocalMidnight(timeZone, year, 1, 1);
  const endExclusive = zonedLocalMidnight(timeZone, year + 1, 1, 1);
  return { start, endExclusive };
}

export type DateRangePreset =
  | 'today'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'this_year'
  | 'custom';

export function resolveAnalyticsRange(input: {
  timeZone: string;
  preset?: DateRangePreset;
  from?: string;
  to?: string;
  now?: Date;
}): { start: Date; endExclusive: Date; preset: DateRangePreset } {
  const now = input.now ?? new Date();
  const timeZone = input.timeZone || 'UTC';

  if (input.from && input.to) {
    const fromYmd = parseYmd(input.from) ?? getZonedYmd(new Date(input.from), timeZone);
    const toYmd = parseYmd(input.to) ?? getZonedYmd(new Date(input.to), timeZone);
    const start = zonedLocalMidnight(
      timeZone,
      fromYmd.year,
      fromYmd.month,
      fromYmd.day,
    );
    const toNext = addCalendarDays(toYmd, 1);
    const endExclusive = zonedLocalMidnight(
      timeZone,
      toNext.year,
      toNext.month,
      toNext.day,
    );
    return { start, endExclusive, preset: 'custom' };
  }

  const preset = input.preset ?? 'this_month';
  const today = zonedDayBounds(timeZone, now);

  switch (preset) {
    case 'today':
      return { ...today, preset };
    case 'last_7_days': {
      const startYmd = addCalendarDays(getZonedYmd(now, timeZone), -6);
      return {
        start: zonedLocalMidnight(
          timeZone,
          startYmd.year,
          startYmd.month,
          startYmd.day,
        ),
        endExclusive: today.endExclusive,
        preset,
      };
    }
    case 'last_30_days': {
      const startYmd = addCalendarDays(getZonedYmd(now, timeZone), -29);
      return {
        start: zonedLocalMidnight(
          timeZone,
          startYmd.year,
          startYmd.month,
          startYmd.day,
        ),
        endExclusive: today.endExclusive,
        preset,
      };
    }
    case 'this_year':
      return { ...zonedYearBounds(timeZone, now), preset };
    case 'this_month':
    default:
      return { ...zonedMonthBounds(timeZone, now), preset: 'this_month' };
  }
}

function parseYmd(value: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function zonedHour(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date).find((p) => p.type === 'hour')?.value;
  return Number(hour ?? 0);
}

export function zonedWeekday(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
  }).format(date);
}
