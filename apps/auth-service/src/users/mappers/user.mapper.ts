import { User } from '@prisma/client';
import { UserResponseDto } from '../dto/user-response.dto';

type SafeUserSource = Pick<
  User,
  | 'id'
  | 'tenantId'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'role'
  | 'isActive'
  | 'emailVerified'
  | 'lastLoginAt'
  | 'createdAt'
  | 'updatedAt'
>;

export function toUserResponseDto(user: SafeUserSource): UserResponseDto {
  return {
    id: user.id,
    tenantId: user.tenantId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    emailVerified: user.emailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
