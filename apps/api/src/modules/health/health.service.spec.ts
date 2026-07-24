import { Test, TestingModule } from '@nestjs/testing';
import { RabbitMqPublisher } from '../../infrastructure/messaging/rabbitmq.publisher';
import { RedisService } from '../../infrastructure/redis/redis.service';
import { PrismaService } from '../../database/prisma.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let service: HealthService;
  let prisma: { $queryRaw: jest.Mock };

  beforeEach(async () => {
    prisma = { $queryRaw: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: RedisService,
          useValue: { enabled: false, ping: jest.fn() },
        },
        {
          provide: RabbitMqPublisher,
          useValue: { enabled: false, ping: jest.fn() },
        },
      ],
    }).compile();
    service = module.get(HealthService);
  });

  it('returns liveness ok', () => {
    expect(service.getLiveness().status).toBe('ok');
  });

  it('returns ready when database responds', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    const result = await service.getReadiness();
    expect(result.status).toBe('ok');
    expect(result.checks.database.status).toBe('ok');
  });

  it('returns error when database fails', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));
    const result = await service.getReadiness();
    expect(result.status).toBe('error');
    expect(result.checks.database.status).toBe('error');
  });
});
