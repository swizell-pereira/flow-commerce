/** Normalize to UTC midnight for date-only comparisons. */
export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function endOfUtcDayExclusive(day: Date): Date {
  const start = startOfUtcDay(day);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}
