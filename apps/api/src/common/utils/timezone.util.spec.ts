import {
  addCalendarDays,
  getZonedYmd,
  resolveAnalyticsRange,
  zonedDayBounds,
  zonedLocalMidnight,
} from './timezone.util';

describe('timezone.util', () => {
  it('resolves Asia/Kolkata local midnight to UTC previous day 18:30', () => {
    const midnight = zonedLocalMidnight('Asia/Kolkata', 2026, 7, 23);
    expect(midnight.toISOString()).toBe('2026-07-22T18:30:00.000Z');
  });

  it('day bounds are exclusive end', () => {
    const ref = new Date('2026-07-22T20:00:00.000Z'); // Jul 23 IST
    const bounds = zonedDayBounds('Asia/Kolkata', ref);
    expect(bounds.start.toISOString()).toBe('2026-07-22T18:30:00.000Z');
    expect(bounds.endExclusive.toISOString()).toBe('2026-07-23T18:30:00.000Z');
  });

  it('custom range is inclusive of end date in tenant TZ', () => {
    const range = resolveAnalyticsRange({
      timeZone: 'Asia/Kolkata',
      from: '2026-07-01',
      to: '2026-07-01',
    });
    expect(range.preset).toBe('custom');
    expect(range.start.toISOString()).toBe('2026-06-30T18:30:00.000Z');
    expect(range.endExclusive.toISOString()).toBe('2026-07-01T18:30:00.000Z');
  });

  it('last_7_days includes today', () => {
    const now = new Date('2026-07-22T20:00:00.000Z');
    const range = resolveAnalyticsRange({
      timeZone: 'Asia/Kolkata',
      preset: 'last_7_days',
      now,
    });
    const startYmd = getZonedYmd(range.start, 'Asia/Kolkata');
    expect(startYmd).toEqual({ year: 2026, month: 7, day: 17 });
    expect(addCalendarDays(startYmd, 6)).toEqual({
      year: 2026,
      month: 7,
      day: 23,
    });
  });
});
