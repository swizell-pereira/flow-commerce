import { Tenant } from '@prisma/client';
import { TenantResponseDto } from '../dto/tenant-response.dto';

export function toTenantResponseDto(tenant: Tenant): TenantResponseDto {
  return {
    id: tenant.id,
    name: tenant.name,
    email: tenant.email,
    phone: tenant.phone,
    address: tenant.address,
    timezone: tenant.timezone,
    currency: tenant.currency,
    logo: tenant.logo,
    isActive: tenant.isActive,
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
  };
}
