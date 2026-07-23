import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(name: string, email:string) {
    return this.prisma.tenant.create({
      data: {
        name,
        email
      },
    });
  }
}