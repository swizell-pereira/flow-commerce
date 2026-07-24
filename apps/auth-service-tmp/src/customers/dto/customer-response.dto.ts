import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CustomerStatus, Gender } from '@prisma/client';

export class CustomerResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  tenantId!: string;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiProperty()
  email!: string;

  @ApiPropertyOptional({ nullable: true, type: String })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' })
  dateOfBirth!: Date | null;

  @ApiPropertyOptional({ enum: Gender, nullable: true })
  gender!: Gender | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  address!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  emergencyContactName!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  emergencyContactPhone!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  medicalNotes!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  notes!: string | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  profilePhotoUrl!: string | null;

  @ApiProperty({ enum: CustomerStatus })
  status!: CustomerStatus;

  @ApiProperty({ format: 'date-time' })
  joinedAt!: Date;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: Date;
}
