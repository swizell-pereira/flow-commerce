import { Attendance } from '@prisma/client';
import { AttendanceResponseDto } from '../dto/attendance-response.dto';

export function toAttendanceResponseDto(
  row: Attendance,
): AttendanceResponseDto {
  return {
    id: row.id,
    tenantId: row.tenantId,
    customerId: row.customerId,
    subscriptionId: row.subscriptionId,
    checkInTime: row.checkInTime,
    checkOutTime: row.checkOutTime,
    accessStatus: row.accessStatus,
    denialReason: row.denialReason,
    attendedBy: row.attendedBy,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
