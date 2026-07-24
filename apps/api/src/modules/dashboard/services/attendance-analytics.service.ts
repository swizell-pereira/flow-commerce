import { Injectable } from '@nestjs/common';
import { AccessStatus } from '@prisma/client';
import {
  addCalendarDays,
  getZonedYmd,
  zonedDayBounds,
  zonedHour,
  zonedLocalMidnight,
  zonedMonthBounds,
  zonedWeekday,
} from '../../../common/utils/timezone.util';
import { PrismaService } from '../../../database/prisma.service';
import { DashboardRangeQueryDto } from '../dto/dashboard-range-query.dto';
import { parseDashboardRange } from '../utils/parse-dashboard-range.util';

export interface AttendanceAnalytics {
  range: { start: string; endExclusive: string; preset: string };
  timezone: string;
  todaysAttendance: number;
  weeklyAttendance: number;
  monthlyAttendance: number;
  rangeAttendance: number;
  deniedEntries: number;
  deniedEntriesInRange: number;
  busiestDay: string | null;
  busiestHour: number | null;
  averageVisitDurationMinutes: number | null;
  dailyBreakdown: Array<{ date: string; checkIns: number; denied: number }>;
}

@Injectable()
export class AttendanceAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAttendance(
    tenantId: string,
    timeZone: string,
    query: DashboardRangeQueryDto,
  ): Promise<AttendanceAnalytics> {
    const now = new Date();
    const range = parseDashboardRange(timeZone, query);
    const today = zonedDayBounds(timeZone, now);
    const month = zonedMonthBounds(timeZone, now);
    const weekStartYmd = addCalendarDays(getZonedYmd(now, timeZone), -6);
    const weekStart = zonedLocalMidnight(
      timeZone,
      weekStartYmd.year,
      weekStartYmd.month,
      weekStartYmd.day,
    );

    const [
      todaysAttendance,
      weeklyAttendance,
      monthlyAttendance,
      rangeAttendance,
      deniedToday,
      deniedInRange,
      rangeRows,
    ] = await Promise.all([
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: today.start, lt: today.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: weekStart, lt: today.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: month.start, lt: month.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.DENIED,
          checkInTime: { gte: today.start, lt: today.endExclusive },
        },
      }),
      this.prisma.attendance.count({
        where: {
          tenantId,
          accessStatus: AccessStatus.DENIED,
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
      }),
      this.prisma.attendance.findMany({
        where: {
          tenantId,
          checkInTime: { gte: range.start, lt: range.endExclusive },
        },
        select: {
          checkInTime: true,
          checkOutTime: true,
          accessStatus: true,
        },
      }),
    ]);

    const weekdayCounts = new Map<string, number>();
    const hourCounts = new Map<number, number>();
    const dayMap = new Map<string, { checkIns: number; denied: number }>();
    let durationSumMs = 0;
    let durationCount = 0;

    for (const row of rangeRows) {
      const ymd = getZonedYmd(row.checkInTime, timeZone);
      const key = `${ymd.year}-${String(ymd.month).padStart(2, '0')}-${String(ymd.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key) ?? { checkIns: 0, denied: 0 };

      if (row.accessStatus === AccessStatus.ALLOWED) {
        bucket.checkIns += 1;
        const weekday = zonedWeekday(row.checkInTime, timeZone);
        weekdayCounts.set(weekday, (weekdayCounts.get(weekday) ?? 0) + 1);
        const hour = zonedHour(row.checkInTime, timeZone);
        hourCounts.set(hour, (hourCounts.get(hour) ?? 0) + 1);

        if (row.checkOutTime) {
          durationSumMs +=
            row.checkOutTime.getTime() - row.checkInTime.getTime();
          durationCount += 1;
        }
      } else {
        bucket.denied += 1;
      }
      dayMap.set(key, bucket);
    }

    const busiestDay = maxKey(weekdayCounts);
    const busiestHour = maxKeyNumber(hourCounts);

    const dailyBreakdown: AttendanceAnalytics['dailyBreakdown'] = [];
    let cursor = getZonedYmd(range.start, timeZone);
    const endYmd = getZonedYmd(
      new Date(range.endExclusive.getTime() - 1),
      timeZone,
    );
    for (let i = 0; i < 366; i += 1) {
      const key = `${cursor.year}-${String(cursor.month).padStart(2, '0')}-${String(cursor.day).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      dailyBreakdown.push({
        date: key,
        checkIns: bucket?.checkIns ?? 0,
        denied: bucket?.denied ?? 0,
      });
      if (
        cursor.year === endYmd.year &&
        cursor.month === endYmd.month &&
        cursor.day === endYmd.day
      ) {
        break;
      }
      cursor = addCalendarDays(cursor, 1);
    }

    return {
      range: {
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        preset: range.preset,
      },
      timezone: timeZone,
      todaysAttendance,
      weeklyAttendance,
      monthlyAttendance,
      rangeAttendance,
      deniedEntries: deniedToday,
      deniedEntriesInRange: deniedInRange,
      busiestDay,
      busiestHour,
      averageVisitDurationMinutes:
        durationCount > 0
          ? Math.round((durationSumMs / durationCount / 60000) * 10) / 10
          : null,
      dailyBreakdown,
    };
  }
}

function maxKey(map: Map<string, number>): string | null {
  let best: string | null = null;
  let bestCount = -1;
  for (const [key, count] of map) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

function maxKeyNumber(map: Map<number, number>): number | null {
  let best: number | null = null;
  let bestCount = -1;
  for (const [key, count] of map) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}
