import { Customer } from '@prisma/client';
import { CustomerResponseDto } from '../dto/customer-response.dto';

type SafeCustomer = Omit<
  Customer,
  'createdBy' | 'updatedBy' | 'deletedAt'
>;

export function toCustomerResponseDto(customer: SafeCustomer): CustomerResponseDto {
  return {
    id: customer.id,
    tenantId: customer.tenantId,
    firstName: customer.firstName,
    lastName: customer.lastName,
    email: customer.email,
    phone: customer.phone,
    dateOfBirth: customer.dateOfBirth,
    gender: customer.gender,
    address: customer.address,
    emergencyContactName: customer.emergencyContactName,
    emergencyContactPhone: customer.emergencyContactPhone,
    medicalNotes: customer.medicalNotes,
    notes: customer.notes,
    profilePhotoUrl: customer.profilePhotoUrl,
    status: customer.status,
    joinedAt: customer.joinedAt,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}
