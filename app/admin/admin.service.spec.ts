import { Test } from '@nestjs/testing';
import { AdminService } from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { getQueueToken } from '@nestjs/bull';
import { PROMPT_RUNS_QUEUE } from '../prompt-engine/prompt-engine.constants';

const mockPrisma = {
  tenant: { findMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  client: { count: jest.fn(), findMany: jest.fn() },
  promptRun: { count: jest.fn(), groupBy: jest.fn(), findFirst: jest.fn() },
  $queryRaw: jest.fn(),
};
const mockQueue = { getJobCounts: jest.fn(), getFailed: jest.fn() };
const mockRedis = { info: jest.fn(), keys: jest.fn(), get: jest.fn() };

describe('AdminService', () => {
  let service: AdminService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: getQueueToken(PROMPT_RUNS_QUEUE), useValue: mockQueue },
        { provide: 'ADMIN_REDIS', useValue: mockRedis },
      ],
    }).compile();
    service = module.get(AdminService);
    jest.clearAllMocks();
  });

  describe('getTenants', () => {
    it('returns tenant list with health_status healthy', async () => {
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 't1', name: 'Acme', plan_tier: 'growth', billing_suspended: false, trial_ends_at: null },
      ]);
      mockPrisma.client.count.mockResolvedValue(3);
      mockPrisma.promptRun.count.mockResolvedValue(10);
      mockQueue.getFailed.mockResolvedValue([]);
      mockRedis.keys.mockResolvedValue([]);

      const rows = await service.getTenants();
      expect(rows).toHaveLength(1);
      expect(rows[0].health_status).toBe('healthy');
      expect(rows[0].client_count).toBe(3);
    });

    it('sets health_status to suspended when billing_suspended', async () => {
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 't1', name: 'Acme', plan_tier: 'starter', billing_suspended: true, trial_ends_at: null },
      ]);
      mockPrisma.client.count.mockResolvedValue(0);
      mockPrisma.promptRun.count.mockResolvedValue(0);
      mockQueue.getFailed.mockResolvedValue([]);
      mockRedis.keys.mockResolvedValue([]);

      const rows = await service.getTenants();
      expect(rows[0].health_status).toBe('suspended');
    });

    it('sets health_status to warning when trial expires in 2 days', async () => {
      const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 't1', name: 'Acme', plan_tier: 'growth', billing_suspended: false, trial_ends_at: soon },
      ]);
      mockPrisma.client.count.mockResolvedValue(0);
      mockPrisma.promptRun.count.mockResolvedValue(0);
      mockQueue.getFailed.mockResolvedValue([]);
      mockRedis.keys.mockResolvedValue([]);

      const rows = await service.getTenants();
      expect(rows[0].health_status).toBe('warning');
    });
  });

  describe('getCost', () => {
    it('calculates margin as mrr minus cost', async () => {
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 't1', name: 'Acme', plan_tier: 'growth' },
      ]);
      mockPrisma.$queryRaw = jest.fn()
        .mockResolvedValueOnce([]) // engine rows
        .mockResolvedValueOnce([{ tenant_id: 't1', cost_usd: 50 }]); // tenant rows

      const report = await service.getCost();
      expect(report.by_tenant[0].margin_usd).toBeCloseTo(49.99 - 50, 2);
      expect(report.by_tenant[0].margin_usd).toBeLessThan(0); // negative margin
    });
  });

  describe('getTenants - warning on failed jobs', () => {
    it('sets health_status to warning when there are failed jobs for the tenant', async () => {
      mockPrisma.tenant.findMany.mockResolvedValue([
        { id: 't1', name: 'Acme', plan_tier: 'growth', billing_suspended: false, trial_ends_at: null },
      ]);
      mockPrisma.client.count.mockResolvedValue(0);
      mockPrisma.promptRun.count.mockResolvedValue(0);
      mockQueue.getFailed.mockResolvedValue([{ data: { tenantId: 't1' } }]); // 1 failed job for t1
      mockRedis.keys.mockResolvedValue([]);

      const rows = await service.getTenants();
      expect(rows[0].health_status).toBe('warning');
    });
  });
});
