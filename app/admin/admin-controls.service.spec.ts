import { Test } from '@nestjs/testing';
import { AdminControlsService } from './admin-controls.service';
import { PromptEngineService } from '../prompt-engine/prompt-engine.service';
import { WeeklyBriefService } from '../weekly-brief/weekly-brief.service';
import { SubscriptionService } from '../billing/subscription.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

const mockPromptEngine = { triggerClientRun: jest.fn() };
const mockWeeklyBrief = { generateWeeklyBriefs: jest.fn() };
const mockSubscription = { changePlan: jest.fn() };
const mockPrisma = { tenant: { findUniqueOrThrow: jest.fn() }, $executeRaw: jest.fn() };
const mockJwt = { sign: jest.fn().mockReturnValue('impersonate-token') };
const mockRedis = { del: jest.fn(), keys: jest.fn().mockResolvedValue(['key1', 'key2']) };

describe('AdminControlsService', () => {
  let service: AdminControlsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AdminControlsService,
        { provide: PromptEngineService, useValue: mockPromptEngine },
        { provide: WeeklyBriefService, useValue: mockWeeklyBrief },
        { provide: SubscriptionService, useValue: mockSubscription },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
        { provide: 'ADMIN_REDIS', useValue: mockRedis },
      ],
    }).compile();
    service = module.get(AdminControlsService);
    jest.clearAllMocks();
  });

  it('triggerRun delegates to PromptEngineService', async () => {
    mockPromptEngine.triggerClientRun.mockResolvedValue({ enqueued: 5, runIds: [] });
    const result = await service.triggerRun('c1');
    expect(mockPromptEngine.triggerClientRun).toHaveBeenCalledWith('c1', { userId: 'system', tenantId: '', role: 'super_admin' });
    expect(result.enqueued).toBe(5);
  });

  it('flushCache deletes matching redis keys', async () => {
    mockRedis.keys.mockResolvedValue(['key1', 'key2']);
    await service.flushCache('t1');
    expect(mockRedis.keys).toHaveBeenCalledWith('*:t1:*');
    expect(mockRedis.del).toHaveBeenCalledWith('key1', 'key2');
  });

  it('extendTrial updates trial_ends_at in DB', async () => {
    mockPrisma.tenant.findUniqueOrThrow.mockResolvedValue({ id: 't1', trial_ends_at: new Date() });
    await service.extendTrial('t1', 7);
    expect(mockPrisma.$executeRaw).toHaveBeenCalled();
  });

  it('applyDiscount stores discount in DB', async () => {
    await service.applyDiscount('t1', 20);
    expect(mockPrisma.$executeRaw).toHaveBeenCalled();
  });

  it('forcePlan delegates to SubscriptionService.changePlan', async () => {
    await service.forcePlan('t1', 'growth' as any);
    expect(mockSubscription.changePlan).toHaveBeenCalledWith('t1', 'growth');
  });

  it('generateImpersonationToken returns signed JWT', async () => {
    mockPrisma.tenant.findUniqueOrThrow.mockResolvedValue({ id: 't1', name: 'Acme' });
    const result = await service.generateImpersonationToken('u-admin', 't1');
    expect(mockJwt.sign).toHaveBeenCalled();
    expect(result.token).toBe('impersonate-token');
  });
});
