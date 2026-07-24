import { Injectable } from '@nestjs/common';
import { AccessStatus, Attendance, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ATTENDANCE_SORT_FIELDS } from '../constants/attendance.constants';
import { AttendanceQueryDto } from '../dto/attendance-query.dto';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';
import { toAttendanceResponseDto } from '../mappers/attendance.mapper';
import { endOfUtcDayExclusive, startOfUtcDay } from '../utils/date.util';
import { buildOrderBy } from '../utils/page.util';

@Injectable()
export class AttendanceSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(tenantId: string, query: AttendanceQueryDto) {
    const today = startOfUtcDay(new Date());
    const tomorrow = endOfUtcDayExclusive(today);

    const where: Prisma.AttendanceWhereInput = {
      tenantId,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.accessStatus ? { accessStatus: query.accessStatus } : {}),
      ...(query.deniedOnly ? { accessStatus: AccessStatus.DENIED } : {}),
      ...(query.currentlyInside
        ? { accessStatus: AccessStatus.ALLOWED, checkOutTime: null }
        : {}),
      ...(query.today ? { checkInTime: { gte: today, lt: tomorrow } } : {}),
      ...(query.from || query.to
        ? {
            checkInTime: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              {
                customerFirstName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerLastName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                customerEmail: { contains: query.search, mode: 'insensitive' },
              },
            ],
          }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.attendance.count({ where }),
      this.prisma.attendance.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: buildOrderBy(
          query.sortBy,
          query.sortOrder,
          [...ATTENDANCE_SORT_FIELDS],
          'checkInTime',
        ),
      }),
    ]);

    const pageCount = Math.ceil(total / query.pageSize) || 1;
    return {
      data: rows.map((row: Attendance) => toAttendanceResponseDto(row)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        pageCount,
        hasNextPage: query.page < pageCount,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async todaySnapshot(tenantId: string): Promise<{
    currentlyInside: AttendanceResponseDto[];
    todaysVisits: AttendanceResponseDto[];
    todaysDenials: AttendanceResponseDto[];
  }> {
    const today = startOfUtcDay(new Date());
    const tomorrow = endOfUtcDayExclusive(today);

    const [inside, visits, denials] = await this.prisma.$transaction([
      this.prisma.attendance.findMany({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkOutTime: null,
        },
        orderBy: { checkInTime: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: {
          tenantId,
          accessStatus: AccessStatus.ALLOWED,
          checkInTime: { gte: today, lt: tomorrow },
        },
        orderBy: { checkInTime: 'desc' },
      }),
      this.prisma.attendance.findMany({
        where: {
          tenantId,
          accessStatus: AccessStatus.DENIED,
          checkInTime: { gte: today, lt: tomorrow },
        },
        orderBy: { checkInTime: 'desc' },
      }),
    ]);

    return {
      currentlyInside: inside.map(toAttendanceResponseDto),
      todaysVisits: visits.map(toAttendanceResponseDto),
      todaysDenials: denials.map(toAttendanceResponseDto),
    };
  }
}
