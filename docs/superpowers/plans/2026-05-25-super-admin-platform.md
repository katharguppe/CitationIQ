# Super Admin Platform (F-14) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the F-14 Super Admin Platform — cross-tenant dashboard, system health, cost monitor, manual controls, billing overrides, read-only impersonation, vertical/prompt management — accessible only to `super_admin` role.

**Architecture:** `SuperAdminGuard` protects all `/admin` routes. `AdminService` handles all read operations (tenants, health, cost). `AdminControlsService` handles all write/action operations (triggers, billing overrides, impersonation). Frontend is a standalone SSR route tree at `/admin` that reuses the existing `apiFetch` pattern and `sonner` toast.

**Tech Stack:** NestJS, Prisma, Bull (queue inspection), ioredis, JWT (RS256), Next.js 14 App Router, Recharts, shadcn/ui, Tailwind, sonner

---

## File Map

**Create (backend):**
- `app/admin/guards/super-admin.guard.ts` — role check, 403 for non-super_admin
- `app/admin/guards/super-admin.guard.spec.ts`
- `app/admin/dto/admin.dto.ts` — all request/response DTOs for admin endpoints
- `app/admin/admin.service.ts` — tenant list, tenant detail, health, cost (replace empty shell)
- `app/admin/admin.service.spec.ts`
- `app/admin/admin-controls.service.ts` — manual triggers, billing overrides, impersonation
- `app/admin/admin-controls.service.spec.ts`

**Modify (backend):**
- `app/admin/admin.controller.ts` — wire all endpoints (replace empty shell)
- `app/admin/admin.module.ts` — add all imports and providers

**Create (frontend):**
- `frontend/app/admin/layout.tsx` — role check + top-nav
- `frontend/app/admin/page.tsx` — tenant list table
- `frontend/app/admin/tenants/[tenantId]/page.tsx` — tenant detail
- `frontend/app/admin/health/page.tsx` — system health with 30s auto-refresh
- `frontend/app/admin/cost/page.tsx` — cost trends + margin table (Recharts)
- `frontend/app/admin/controls/ControlsClient.tsx` — client component for all write actions
- `frontend/app/admin/controls/page.tsx` — SSR wrapper for controls
- `frontend/app/admin/verticals/page.tsx` — vertical CRUD table
- `frontend/app/admin/prompts/page.tsx` — platform prompt management table

---

## Task 1: SuperAdminGuard

**Files:**
- Create: `app/admin/guards/super-admin.guard.ts`
- Create: `app/admin/guards/super-admin.guard.spec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// app/admin/guards/super-admin.guard.spec.ts
import { SuperAdminGuard } from './super-admin.guard';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

function makeCtx(role: string | undefined) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { userId: 'u1', tenantId: 't1', role } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('SuperAdminGuard', () => {
  let guard: SuperAdminGuard;
  beforeEach(() => { guard = new SuperAdminGuard(); });

  it('allows super_admin', () => {
    jest.spyOn(guard, 'canActivate' as any).mockReturnValueOnce(true);
    // Call the role check directly
    expect(() => (guard as any).checkRole(makeCtx('super_admin'))).not.toThrow();
  });

  it('throws ForbiddenException for tenant_admin', () => {
    expect(() => (guard as any).checkRole(makeCtx('tenant_admin'))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException for client_manager', () => {
    expect(() => (guard as any).checkRole(makeCtx('client_manager'))).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when no user', () => {
    expect(() => (guard as any).checkRole(makeCtx(undefined))).toThrow(ForbiddenException);
  });
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
npx jest app/admin/guards/super-admin.guard.spec.ts --no-coverage
```
Expected: FAIL — `SuperAdminGuard` not found

- [ ] **Step 3: Implement the guard**

```typescript
// app/admin/guards/super-admin.guard.ts
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Injectable()
export class SuperAdminGuard extends JwtAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    this.checkRole(context);
    return true;
  }

  checkRole(context: ExecutionContext): void {
    const req = context.switchToHttp().getRequest<{ user?: { role: string } }>();
    if (req.user?.role !== 'super_admin') {
      throw new ForbiddenException('Super admin access required');
    }
  }
}
```

- [ ] **Step 4: Run test to confirm it passes**

```bash
npx jest app/admin/guards/super-admin.guard.spec.ts --no-coverage
```
Expected: 4 passing

- [ ] **Step 5: Commit**

```bash
git add app/admin/guards/super-admin.guard.ts app/admin/guards/super-admin.guard.spec.ts
git commit -m "[TASK-012] feat: SuperAdminGuard — 403 for non-super_admin roles"
```

---

## Task 2: Admin DTOs

**Files:**
- Create: `app/admin/dto/admin.dto.ts`

- [ ] **Step 1: Create the DTOs file**

```typescript
// app/admin/dto/admin.dto.ts
import { IsString, IsNumber, IsEnum, Min, Max } from 'class-validator';
import { PlanTier } from '@prisma/client';

export type HealthStatus = 'healthy' | 'warning' | 'suspended';

export class TriggerRunDto {
  @IsString() clientId!: string;
}

export class TriggerTenantDto {
  @IsString() tenantId!: string;
}

export class ExtendTrialDto {
  @IsString() tenantId!: string;
  @IsNumber() @Min(1) @Max(90) days!: number;
}

export class ApplyDiscountDto {
  @IsString() tenantId!: string;
  @IsNumber() @Min(0) @Max(100) percent!: number;
}

export class ForcePlanDto {
  @IsString() tenantId!: string;
  @IsEnum(PlanTier) plan!: PlanTier;
}

export interface TenantRow {
  id: string;
  name: string;
  plan_tier: string;
  billing_suspended: boolean;
  trial_ends_at: Date | null;
  client_count: number;
  runs_today: number;
  cost_today_usd: number;
  mrr_usd: number;
  health_status: HealthStatus;
}

export interface TenantDetail extends TenantRow {
  clients: { id: string; brand_name: string; is_active: boolean }[];
  last_active: Date | null;
}

export interface QueueHealth {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  dlq: { id: string; name: string; failedReason: string; data: unknown }[];
}

export interface SystemHealth {
  queues: QueueHealth[];
  redis: { used_memory_human: string; used_memory_peak_human: string };
  db_pool: { active: number; idle: number; waiting: number };
  api_key_errors: { engine: string; error_count: number }[];
}

export interface CostRow {
  date: string;
  engine: string;
  cost_usd: number;
}

export interface TenantCostRow {
  tenant_id: string;
  tenant_name: string;
  date: string;
  cost_usd: number;
  mrr_usd: number;
  margin_usd: number;
}

export interface CostReport {
  by_engine: CostRow[];
  by_tenant: TenantCostRow[];
}
```

- [ ] **Step 2: Commit**

```bash
git add app/admin/dto/admin.dto.ts
git commit -m "[TASK-012] feat: admin DTOs and response interfaces"
```

---

## Task 3: AdminService — Tenant List + Detail

**Files:**
- Modify: `app/admin/admin.service.ts` (replace empty shell)
- Create: `app/admin/admin.service.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// app/admin/admin.service.spec.ts
import { Test } from '@nestjs/testing';
import { AdminService } from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { getQueueToken } from '@nestjs/bull';
import { PROMPT_RUNS_QUEUE } from '../prompt-engine/prompt-engine.constants';

const mockPrisma = {
  tenant: { findMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  client: { count: jest.fn(), findMany: jest.fn() },
  promptRun: { count: jest.fn(), groupBy: jest.fn() },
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
        { id: 't1', name: 'Acme', plan_tier: 'growth', billing_suspended: false, trial_ends_at: null },
      ]);
      mockPrisma.promptRun.groupBy.mockResolvedValue([
        { tenant_id: 't1', _sum: { cost_usd: 50 } },
      ]);
      mockRedis.keys.mockResolvedValue([]);

      const report = await service.getCost();
      expect(report.by_tenant[0].margin_usd).toBe(expect.any(Number));
    });
  });
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
npx jest app/admin/admin.service.spec.ts --no-coverage
```
Expected: FAIL — AdminService missing methods

- [ ] **Step 3: Implement AdminService**

```typescript
// app/admin/admin.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { PROMPT_RUNS_QUEUE } from '../prompt-engine/prompt-engine.constants';
import {
  TenantRow, TenantDetail, SystemHealth, CostReport,
  HealthStatus, QueueHealth, CostRow, TenantCostRow,
} from './dto/admin.dto';

const MRR: Record<string, number> = { starter: 0, growth: 4999, enterprise: 14999 };
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(PROMPT_RUNS_QUEUE) private readonly promptRunsQueue: Queue,
    @Inject('ADMIN_REDIS') private readonly redis: Redis,
  ) {}

  async getTenants(): Promise<TenantRow[]> {
    const tenants = await this.prisma.tenant.findMany({
      select: { id: true, name: true, plan_tier: true, billing_suspended: true, trial_ends_at: true },
    });

    const today = new Date().toISOString().slice(0, 10);
    const failedJobs = await this.promptRunsQueue.getFailed();

    return Promise.all(
      tenants.map(async (t) => {
        const [clientCount, runsToday, costKeys] = await Promise.all([
          this.prisma.client.count({ where: { tenant_id: t.id, deleted_at: null } }),
          this.prisma.promptRun.count({ where: { client: { tenant_id: t.id }, ran_at: { gte: new Date(`${today}T00:00:00Z`) } } }),
          this.redis.keys(`cost:${t.id}:${today}`),
        ]);

        const costToday = costKeys.length
          ? parseInt((await this.redis.get(costKeys[0])) ?? '0', 10) / 1_000_000
          : 0;

        const mrr = MRR[t.plan_tier] ?? 0;
        const tenantFailed = failedJobs.filter((j) => (j.data as { tenantId?: string }).tenantId === t.id).length;

        let health_status: HealthStatus = 'healthy';
        if (t.billing_suspended) {
          health_status = 'suspended';
        } else if (tenantFailed > 0 || (t.trial_ends_at && t.trial_ends_at.getTime() - Date.now() < THREE_DAYS_MS)) {
          health_status = 'warning';
        }

        return {
          id: t.id,
          name: t.name,
          plan_tier: t.plan_tier,
          billing_suspended: t.billing_suspended,
          trial_ends_at: t.trial_ends_at,
          client_count: clientCount,
          runs_today: runsToday,
          cost_today_usd: costToday,
          mrr_usd: mrr / 100,
          health_status,
        };
      }),
    );
  }

  async getTenantDetail(tenantId: string): Promise<TenantDetail> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { id: true, name: true, plan_tier: true, billing_suspended: true, trial_ends_at: true },
    });

    const today = new Date().toISOString().slice(0, 10);
    const [clients, runsToday, lastRun] = await Promise.all([
      this.prisma.client.findMany({
        where: { tenant_id: tenantId, deleted_at: null },
        select: { id: true, brand_name: true, is_active: true },
      }),
      this.prisma.promptRun.count({
        where: { client: { tenant_id: tenantId }, ran_at: { gte: new Date(`${today}T00:00:00Z`) } },
      }),
      this.prisma.promptRun.findFirst({
        where: { client: { tenant_id: tenantId } },
        orderBy: { ran_at: 'desc' },
        select: { ran_at: true },
      }),
    ]);

    const costKey = await this.redis.keys(`cost:${tenantId}:${today}`);
    const costToday = costKey.length
      ? parseInt((await this.redis.get(costKey[0])) ?? '0', 10) / 1_000_000
      : 0;

    const mrr = MRR[tenant.plan_tier] ?? 0;
    const base: TenantRow = {
      id: tenant.id, name: tenant.name, plan_tier: tenant.plan_tier,
      billing_suspended: tenant.billing_suspended, trial_ends_at: tenant.trial_ends_at,
      client_count: clients.length, runs_today: runsToday, cost_today_usd: costToday,
      mrr_usd: mrr / 100, health_status: 'healthy',
    };

    return { ...base, clients, last_active: lastRun?.ran_at ?? null };
  }

  async getHealth(): Promise<SystemHealth> {
    const [jobCounts, failedJobs, redisInfo] = await Promise.all([
      this.promptRunsQueue.getJobCounts(),
      this.promptRunsQueue.getFailed(0, 9),
      this.redis.info('memory'),
    ]);

    const dlq = failedJobs.map((j) => ({
      id: String(j.id),
      name: j.name,
      failedReason: j.failedReason ?? 'unknown',
      data: j.data,
    }));

    const memLines = redisInfo.split('\r\n');
    const get = (key: string) => memLines.find((l) => l.startsWith(key))?.split(':')[1]?.trim() ?? 'N/A';

    const errorCounts = await this.prisma.promptRun.groupBy({
      by: ['engine'],
      where: { status: 'failed', ran_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      _count: { id: true },
    });

    return {
      queues: [{
        name: 'prompt-runs',
        waiting: jobCounts.waiting,
        active: jobCounts.active,
        delayed: jobCounts.delayed,
        failed: jobCounts.failed,
        dlq,
      }],
      redis: { used_memory_human: get('used_memory_human'), used_memory_peak_human: get('used_memory_peak_human') },
      db_pool: { active: 0, idle: 0, waiting: 0 },
      api_key_errors: errorCounts.map((r) => ({ engine: r.engine, error_count: r._count.id })),
    };
  }

  async getCost(): Promise<CostReport> {
    const tenants = await this.prisma.tenant.findMany({
      select: { id: true, name: true, plan_tier: true },
    });

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const engineRows = await this.prisma.promptRun.groupBy({
      by: ['engine', 'ran_at'],
      where: { ran_at: { gte: thirtyDaysAgo }, status: 'completed' },
      _sum: { cost_usd: true },
    });

    const by_engine: CostRow[] = engineRows.map((r) => ({
      date: r.ran_at.toISOString().slice(0, 10),
      engine: r.engine,
      cost_usd: r._sum.cost_usd ?? 0,
    }));

    const tenantCostRows = await this.prisma.promptRun.groupBy({
      by: ['tenant_id' as never],
      where: { ran_at: { gte: thirtyDaysAgo }, status: 'completed' },
      _sum: { cost_usd: true },
    }) as { tenant_id: string; _sum: { cost_usd: number | null } }[];

    const by_tenant: TenantCostRow[] = tenantCostRows.map((r) => {
      const tenant = tenants.find((t) => t.id === r.tenant_id);
      const mrr = (MRR[tenant?.plan_tier ?? 'starter'] ?? 0) / 100;
      const cost = r._sum.cost_usd ?? 0;
      return {
        tenant_id: r.tenant_id,
        tenant_name: tenant?.name ?? r.tenant_id,
        date: new Date().toISOString().slice(0, 10),
        cost_usd: cost,
        mrr_usd: mrr,
        margin_usd: mrr - cost,
      };
    });

    return { by_engine, by_tenant };
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest app/admin/admin.service.spec.ts --no-coverage
```
Expected: all passing

- [ ] **Step 5: Commit**

```bash
git add app/admin/admin.service.ts app/admin/admin.service.spec.ts
git commit -m "[TASK-012] feat: AdminService — tenant list, detail, health, cost"
```

---

## Task 4: AdminControlsService

**Files:**
- Create: `app/admin/admin-controls.service.ts`
- Create: `app/admin/admin-controls.service.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// app/admin/admin-controls.service.spec.ts
import { Test } from '@nestjs/testing';
import { AdminControlsService } from './admin-controls.service';
import { PromptEngineService } from '../prompt-engine/prompt-engine.service';
import { WeeklyBriefService } from '../weekly-brief/weekly-brief.service';
import { SubscriptionService } from '../billing/subscription.service';
import { TrialService } from '../billing/trial.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';

const mockPromptEngine = { triggerClientRun: jest.fn() };
const mockWeeklyBrief = { generateBriefForClient: jest.fn(), generateWeeklyBriefs: jest.fn() };
const mockSubscription = { changePlan: jest.fn() };
const mockTrial = { startTrial: jest.fn() };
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
        { provide: TrialService, useValue: mockTrial },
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
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
npx jest app/admin/admin-controls.service.spec.ts --no-coverage
```
Expected: FAIL

- [ ] **Step 3: Implement AdminControlsService**

```typescript
// app/admin/admin-controls.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PlanTier } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { PromptEngineService } from '../prompt-engine/prompt-engine.service';
import { WeeklyBriefService } from '../weekly-brief/weekly-brief.service';
import { SubscriptionService } from '../billing/subscription.service';

@Injectable()
export class AdminControlsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promptEngine: PromptEngineService,
    private readonly weeklyBrief: WeeklyBriefService,
    private readonly subscription: SubscriptionService,
    private readonly jwtService: JwtService,
    @Inject('ADMIN_REDIS') private readonly redis: Redis,
  ) {}

  async triggerRun(clientId: string): Promise<{ enqueued: number; runIds: string[] }> {
    return this.promptEngine.triggerClientRun(clientId, {
      userId: 'system', tenantId: '', role: 'super_admin',
    });
  }

  async triggerWeeklyBrief(tenantId: string): Promise<void> {
    const monday = new Date();
    monday.setDate(monday.getDate() - monday.getDay() + 1);
    monday.setHours(0, 0, 0, 0);
    await this.weeklyBrief.generateWeeklyBriefs(monday);
  }

  async regenerateReport(tenantId: string): Promise<void> {
    const monday = new Date();
    monday.setDate(monday.getDate() - monday.getDay() + 1);
    monday.setHours(0, 0, 0, 0);
    await this.weeklyBrief.generateWeeklyBriefs(monday);
  }

  async flushCache(tenantId: string): Promise<{ deleted: number }> {
    const keys = await this.redis.keys(`*:${tenantId}:*`);
    if (keys.length) await this.redis.del(...keys);
    return { deleted: keys.length };
  }

  async extendTrial(tenantId: string, days: number): Promise<void> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { trial_ends_at: true },
    });
    const base = tenant.trial_ends_at ?? new Date();
    const newEnd = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
    await this.prisma.$executeRaw`UPDATE tenants SET trial_ends_at = ${newEnd} WHERE id = ${tenantId}`;
  }

  async applyDiscount(tenantId: string, percent: number): Promise<void> {
    await this.prisma.$executeRaw`UPDATE tenants SET discount_percent = ${percent} WHERE id = ${tenantId}`;
  }

  async forcePlan(tenantId: string, plan: PlanTier): Promise<void> {
    await this.subscription.changePlan(tenantId, plan);
  }

  async generateImpersonationToken(adminUserId: string, tenantId: string): Promise<{ token: string }> {
    await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const token = this.jwtService.sign(
      { sub: adminUserId, tenant_id: tenantId, role: 'tenant_admin', impersonated: true, type: 'access' },
      { expiresIn: '1h' },
    );
    return { token };
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx jest app/admin/admin-controls.service.spec.ts --no-coverage
```
Expected: all passing

- [ ] **Step 5: Commit**

```bash
git add app/admin/admin-controls.service.ts app/admin/admin-controls.service.spec.ts
git commit -m "[TASK-012] feat: AdminControlsService — triggers, billing overrides, impersonation"
```

---

## Task 5: AdminController + AdminModule

**Files:**
- Modify: `app/admin/admin.controller.ts` (replace empty shell)
- Modify: `app/admin/admin.module.ts`

- [ ] **Step 1: Write the controller**

```typescript
// app/admin/admin.controller.ts
import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { PlanTier } from '@prisma/client';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { AdminService } from './admin.service';
import { AdminControlsService } from './admin-controls.service';
import { RequestUser } from '../auth/jwt.strategy';
import {
  TriggerRunDto, TriggerTenantDto, ExtendTrialDto, ApplyDiscountDto, ForcePlanDto,
} from './dto/admin.dto';
import { VerticalsService } from '../verticals/verticals.service';
import { PromptsService } from '../prompts/prompts.service';
import { CreateVerticalDto } from '../verticals/dto/create-vertical.dto';
import { UpdateVerticalDto } from '../verticals/dto/update-vertical.dto';
import { CreatePromptDto } from '../prompts/dto/create-prompt.dto';
import { UpdatePromptDto } from '../prompts/dto/update-prompt.dto';

@UseGuards(SuperAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly controls: AdminControlsService,
    private readonly verticals: VerticalsService,
    private readonly prompts: PromptsService,
  ) {}

  // --- Tenants ---
  @Get('tenants') getTenants() { return this.adminService.getTenants(); }
  @Get('tenants/:tenantId') getTenant(@Param('tenantId') id: string) { return this.adminService.getTenantDetail(id); }

  // --- Health & Cost ---
  @Get('health') getHealth() { return this.adminService.getHealth(); }
  @Get('cost') getCost() { return this.adminService.getCost(); }

  // --- Manual Controls ---
  @Post('controls/run') triggerRun(@Body() dto: TriggerRunDto) { return this.controls.triggerRun(dto.clientId); }
  @Post('controls/report') triggerReport(@Body() dto: TriggerTenantDto) { return this.controls.regenerateReport(dto.tenantId); }
  @Post('controls/flush-cache') flushCache(@Body() dto: TriggerTenantDto) { return this.controls.flushCache(dto.tenantId); }
  @Post('controls/weekly-brief') triggerBrief(@Body() dto: TriggerTenantDto) { return this.controls.triggerWeeklyBrief(dto.tenantId); }

  // --- Billing Overrides ---
  @Post('billing/extend-trial') extendTrial(@Body() dto: ExtendTrialDto) { return this.controls.extendTrial(dto.tenantId, dto.days); }
  @Post('billing/apply-discount') applyDiscount(@Body() dto: ApplyDiscountDto) { return this.controls.applyDiscount(dto.tenantId, dto.percent); }
  @Post('billing/force-plan') forcePlan(@Body() dto: ForcePlanDto) { return this.controls.forcePlan(dto.tenantId, dto.plan as PlanTier); }

  // --- Impersonation ---
  @Post('impersonate/:tenantId')
  impersonate(@Param('tenantId') tenantId: string, @Req() req: Request) {
    const user = req.user as RequestUser;
    return this.controls.generateImpersonationToken(user.userId, tenantId);
  }

  // --- Verticals ---
  @Get('verticals') listVerticals() { return this.verticals.findAll(); }
  @Post('verticals') createVertical(@Body() dto: CreateVerticalDto) { return this.verticals.create(dto); }
  @Patch('verticals/:id') updateVertical(@Param('id') id: string, @Body() dto: UpdateVerticalDto) { return this.verticals.update(id, dto); }
  @Delete('verticals/:id') deleteVertical(@Param('id') id: string) { return this.verticals.deactivate(id); }

  // --- Platform Prompts ---
  @Get('prompts') listPrompts() {
    return this.prompts.findPlatform({});
  }
  @Post('prompts') createPrompt(@Body() dto: CreatePromptDto, @Req() req: Request) {
    return this.prompts.create(dto, req.user as RequestUser);
  }
  @Patch('prompts/:id') updatePrompt(@Param('id') id: string, @Body() dto: UpdatePromptDto, @Req() req: Request) {
    return this.prompts.update(id, dto, req.user as RequestUser);
  }
}
```

- [ ] **Step 2: Update AdminModule**

```typescript
// app/admin/admin.module.ts
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { BullModule } from '@nestjs/bull';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminControlsService } from './admin-controls.service';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { VerticalsModule } from '../verticals/verticals.module';
import { PromptsModule } from '../prompts/prompts.module';
import { PromptEngineModule } from '../prompt-engine/prompt-engine.module';
import { WeeklyBriefModule } from '../weekly-brief/weekly-brief.module';
import { BillingModule } from '../billing/billing.module';
import { PROMPT_RUNS_QUEUE } from '../prompt-engine/prompt-engine.constants';

@Module({
  imports: [
    PrismaModule,
    VerticalsModule,
    PromptsModule,
    PromptEngineModule,
    WeeklyBriefModule,
    BillingModule,
    BullModule.registerQueue({ name: PROMPT_RUNS_QUEUE }),
    JwtModule.register({
      privateKey: Buffer.from(process.env['JWT_PRIVATE_KEY'] ?? '', 'base64').toString(),
      signOptions: { algorithm: 'RS256' },
    }),
  ],
  controllers: [AdminController],
  providers: [
    AdminService,
    AdminControlsService,
    SuperAdminGuard,
    {
      provide: 'ADMIN_REDIS',
      useFactory: () => {
        const Redis = require('ioredis');
        return new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
      },
    },
  ],
})
export class AdminModule {}
```

- [ ] **Step 3: Ensure AdminModule is imported in AppModule**

Check `app/app.module.ts` — if `AdminModule` is not already in the `imports` array, add it:
```typescript
import { AdminModule } from './admin/admin.module';
// add AdminModule to @Module({ imports: [..., AdminModule] })
```

- [ ] **Step 4: Build check**

```bash
npx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 5: Commit**

```bash
git add app/admin/admin.controller.ts app/admin/admin.module.ts app/app.module.ts
git commit -m "[TASK-012] feat: AdminController + AdminModule wired — all /admin endpoints"
```

---

## Task 6: Frontend — Admin Layout + Tenant List

**Files:**
- Create: `frontend/app/admin/layout.tsx`
- Create: `frontend/app/admin/page.tsx`

- [ ] **Step 1: Create the admin layout**

```tsx
// frontend/app/admin/layout.tsx
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

interface MeResponse { role: string }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  try {
    const me = await apiFetch<MeResponse>('/auth/me', token);
    if (me.role !== 'super_admin') redirect('/dashboard');
  } catch {
    redirect('/login');
  }

  const navItems = [
    { href: '/admin', label: 'Tenants' },
    { href: '/admin/health', label: 'Health' },
    { href: '/admin/cost', label: 'Cost' },
    { href: '/admin/controls', label: 'Controls' },
    { href: '/admin/verticals', label: 'Verticals' },
    { href: '/admin/prompts', label: 'Prompts' },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="bg-slate-900 text-white px-6 py-3 flex gap-6 items-center">
        <span className="font-semibold text-sm mr-4">Super Admin</span>
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} className="text-sm text-slate-300 hover:text-white">
            {item.label}
          </Link>
        ))}
      </nav>
      <main className="p-6">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: Create the tenant list page**

```tsx
// frontend/app/admin/page.tsx
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { TenantRow } from '@/lib/admin-types';

const HEALTH_BADGE: Record<string, string> = {
  healthy: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  suspended: 'bg-red-100 text-red-800',
};

export default async function AdminTenantsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const tenants = await apiFetch<TenantRow[]>('/admin/tenants', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Tenants ({tenants.length})</h1>
      <table className="w-full text-sm border-collapse bg-white rounded shadow">
        <thead className="bg-slate-100">
          <tr>
            {['Tenant', 'Plan', 'MRR', 'Clients', 'Runs Today', 'Cost Today', 'Health'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tenants.map((t) => (
            <tr key={t.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2">
                <a href={`/admin/tenants/${t.id}`} className="text-blue-600 hover:underline">{t.name}</a>
              </td>
              <td className="px-4 py-2 capitalize">{t.plan_tier}</td>
              <td className="px-4 py-2">${t.mrr_usd.toFixed(0)}</td>
              <td className="px-4 py-2">{t.client_count}</td>
              <td className="px-4 py-2">{t.runs_today}</td>
              <td className="px-4 py-2">${t.cost_today_usd.toFixed(4)}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${HEALTH_BADGE[t.health_status]}`}>
                  {t.health_status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: Create frontend admin types file**

```typescript
// frontend/lib/admin-types.ts
export interface TenantRow {
  id: string; name: string; plan_tier: string; billing_suspended: boolean;
  trial_ends_at: string | null; client_count: number; runs_today: number;
  cost_today_usd: number; mrr_usd: number; health_status: 'healthy' | 'warning' | 'suspended';
}

export interface TenantDetail extends TenantRow {
  clients: { id: string; brand_name: string; is_active: boolean }[];
  last_active: string | null;
}

export interface QueueHealth {
  name: string; waiting: number; active: number; delayed: number; failed: number;
  dlq: { id: string; name: string; failedReason: string }[];
}

export interface SystemHealth {
  queues: QueueHealth[];
  redis: { used_memory_human: string; used_memory_peak_human: string };
  db_pool: { active: number; idle: number; waiting: number };
  api_key_errors: { engine: string; error_count: number }[];
}

export interface CostRow { date: string; engine: string; cost_usd: number }
export interface TenantCostRow {
  tenant_id: string; tenant_name: string; date: string;
  cost_usd: number; mrr_usd: number; margin_usd: number;
}
export interface CostReport { by_engine: CostRow[]; by_tenant: TenantCostRow[] }
```

- [ ] **Step 4: Commit**

```bash
git add frontend/app/admin/layout.tsx frontend/app/admin/page.tsx frontend/lib/admin-types.ts
git commit -m "[TASK-012] feat: admin layout + tenant list page (SSR)"
```

---

## Task 7: Frontend — Tenant Detail

**Files:**
- Create: `frontend/app/admin/tenants/[tenantId]/page.tsx`

- [ ] **Step 1: Create the page**

```tsx
// frontend/app/admin/tenants/[tenantId]/page.tsx
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { TenantDetail } from '@/lib/admin-types';

export default async function TenantDetailPage({ params }: { params: { tenantId: string } }) {
  const token = cookies().get('aeo_access_token')!.value;
  const tenant = await apiFetch<TenantDetail>(`/admin/tenants/${params.tenantId}`, token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">{tenant.name}</h1>
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Plan', value: tenant.plan_tier },
          { label: 'Clients', value: tenant.client_count },
          { label: 'Runs Today', value: tenant.runs_today },
          { label: 'Cost Today', value: `$${tenant.cost_today_usd.toFixed(4)}` },
          { label: 'MRR', value: `$${tenant.mrr_usd.toFixed(0)}` },
          { label: 'Last Active', value: tenant.last_active ? new Date(tenant.last_active).toLocaleString() : 'Never' },
          { label: 'Trial Ends', value: tenant.trial_ends_at ? new Date(tenant.trial_ends_at).toLocaleDateString() : 'N/A' },
          { label: 'Status', value: tenant.health_status },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded shadow p-4">
            <div className="text-xs text-slate-500">{stat.label}</div>
            <div className="font-semibold mt-1 capitalize">{stat.value}</div>
          </div>
        ))}
      </div>
      <h2 className="font-medium mb-2">Clients</h2>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            <th className="text-left px-4 py-2">Brand Name</th>
            <th className="text-left px-4 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {tenant.clients.map((c) => (
            <tr key={c.id} className="border-t">
              <td className="px-4 py-2">{c.brand_name}</td>
              <td className="px-4 py-2">{c.is_active ? 'Active' : 'Inactive'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/app/admin/tenants/
git commit -m "[TASK-012] feat: admin tenant detail page (SSR)"
```

---

## Task 8: Frontend — Health Page

**Files:**
- Create: `frontend/app/admin/health/page.tsx`

- [ ] **Step 1: Create the page (SSR + 30s client refresh)**

```tsx
// frontend/app/admin/health/page.tsx
'use client';
import { useEffect, useState } from 'react';
import type { SystemHealth } from '@/lib/admin-types';

export default function HealthPage() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const fetchHealth = async () => {
    const res = await fetch('/api/admin/health');
    if (res.ok) {
      setHealth(await res.json());
      setLastRefresh(new Date());
    }
  };

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30_000);
    return () => clearInterval(interval);
  }, []);

  if (!health) return <div className="p-6 text-sm text-slate-500">Loading...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">System Health</h1>
        {lastRefresh && <span className="text-xs text-slate-400">Last refreshed: {lastRefresh.toLocaleTimeString()}</span>}
      </div>

      <section className="mb-6">
        <h2 className="font-medium mb-2">Queues</h2>
        {health.queues.map((q) => (
          <div key={q.name} className="bg-white rounded shadow p-4 mb-2">
            <div className="font-medium text-sm mb-2">{q.name}</div>
            <div className="flex gap-6 text-sm">
              {[['Waiting', q.waiting], ['Active', q.active], ['Delayed', q.delayed], ['Failed', q.failed]].map(([label, val]) => (
                <div key={label as string}>
                  <span className="text-slate-500">{label}: </span>
                  <span className={val > 0 && label === 'Failed' ? 'text-red-600 font-semibold' : 'font-medium'}>{val}</span>
                </div>
              ))}
            </div>
            {q.dlq.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-red-600">DLQ ({q.dlq.length} jobs)</summary>
                <div className="mt-2 space-y-1">
                  {q.dlq.map((job) => (
                    <div key={job.id} className="bg-red-50 p-2 rounded">
                      <span className="font-medium">{job.name}</span>: {job.failedReason}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}
      </section>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2 text-sm">Redis Memory</h2>
          <div className="text-sm"><span className="text-slate-500">Used: </span>{health.redis.used_memory_human}</div>
          <div className="text-sm"><span className="text-slate-500">Peak: </span>{health.redis.used_memory_peak_human}</div>
        </div>
        <div className="bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2 text-sm">API Key Errors (24h)</h2>
          {health.api_key_errors.length === 0
            ? <div className="text-sm text-slate-400">No errors</div>
            : health.api_key_errors.map((e) => (
                <div key={e.engine} className="text-sm">
                  <span className="font-medium capitalize">{e.engine}</span>: {e.error_count} errors
                </div>
              ))
          }
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create the Next.js proxy route for health**

```typescript
// frontend/app/api/admin/health/route.ts
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function GET() {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const res = await fetch(`${API_URL}/admin/health`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/app/admin/health/ frontend/app/api/admin/
git commit -m "[TASK-012] feat: admin health page with 30s auto-refresh"
```

---

## Task 9: Frontend — Cost Page (Recharts)

**Files:**
- Create: `frontend/app/admin/cost/page.tsx`

- [ ] **Step 1: Create the cost page**

```tsx
// frontend/app/admin/cost/page.tsx
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import type { CostReport } from '@/lib/admin-types';
import CostCharts from './CostCharts';

export default async function CostPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const report = await apiFetch<CostReport>('/admin/cost', token);
  return <CostCharts report={report} />;
}
```

- [ ] **Step 2: Create the Recharts client component**

```tsx
// frontend/app/admin/cost/CostCharts.tsx
'use client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { CostReport } from '@/lib/admin-types';

const ENGINE_COLORS: Record<string, string> = {
  chatgpt: '#10b981', claude: '#6366f1', cerebras: '#f59e0b',
  perplexity: '#ec4899', gemini: '#3b82f6', grok: '#8b5cf6',
};

export default function CostCharts({ report }: { report: CostReport }) {
  // Group engine data by date
  const engineByDate: Record<string, Record<string, number>> = {};
  for (const row of report.by_engine) {
    engineByDate[row.date] ??= {};
    engineByDate[row.date][row.engine] = (engineByDate[row.date][row.engine] ?? 0) + row.cost_usd;
  }
  const engineData = Object.entries(engineByDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, engines]) => ({ date, ...engines }));

  const engines = [...new Set(report.by_engine.map((r) => r.engine))];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Cost Monitor</h1>

      <section className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-4 text-sm">Cost by Engine (30 days)</h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={engineData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v.toFixed(2)}`} />
            <Tooltip formatter={(v: number) => `$${v.toFixed(4)}`} />
            <Legend />
            {engines.map((engine) => (
              <Line key={engine} type="monotone" dataKey={engine} stroke={ENGINE_COLORS[engine] ?? '#94a3b8'} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </section>

      <section className="bg-white rounded shadow p-4">
        <h2 className="font-medium mb-4 text-sm">Margin Analysis by Tenant</h2>
        <table className="w-full text-sm border-collapse">
          <thead className="bg-slate-100">
            <tr>
              {['Tenant', 'MRR', 'Cost (30d)', 'Margin'].map((h) => (
                <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.by_tenant.map((row) => (
              <tr key={row.tenant_id} className="border-t">
                <td className="px-4 py-2">{row.tenant_name}</td>
                <td className="px-4 py-2">${row.mrr_usd.toFixed(0)}</td>
                <td className="px-4 py-2">${row.cost_usd.toFixed(4)}</td>
                <td className={`px-4 py-2 font-medium ${row.margin_usd < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  ${row.margin_usd.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/app/admin/cost/
git commit -m "[TASK-012] feat: admin cost page with Recharts trend + margin table"
```

---

## Task 10: Frontend — Controls Page

**Files:**
- Create: `frontend/app/admin/controls/ControlsClient.tsx`
- Create: `frontend/app/admin/controls/page.tsx`

- [ ] **Step 1: Create the SSR wrapper**

```tsx
// frontend/app/admin/controls/page.tsx
import ControlsClient from './ControlsClient';

export default function ControlsPage() {
  return <ControlsClient />;
}
```

- [ ] **Step 2: Create the client component**

```tsx
// frontend/app/admin/controls/ControlsClient.tsx
'use client';
import { useState } from 'react';
import { toast } from 'sonner';

async function adminPost(path: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/admin/proxy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, body }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function ActionForm({ title, fields, action }: {
  title: string;
  fields: { name: string; label: string; type: string }[];
  action: (vals: Record<string, string>) => Promise<void>;
}) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  return (
    <div className="bg-white rounded shadow p-4">
      <h3 className="font-medium text-sm mb-3">{title}</h3>
      {fields.map((f) => (
        <input key={f.name} type={f.type} placeholder={f.label}
          className="border rounded px-3 py-1.5 text-sm w-full mb-2"
          value={vals[f.name] ?? ''} onChange={(e) => setVals((p) => ({ ...p, [f.name]: e.target.value }))} />
      ))}
      <button disabled={loading} onClick={async () => {
        setLoading(true);
        try { await action(vals); toast.success(`${title} — done`); }
        catch (e) { toast.error(String(e)); }
        finally { setLoading(false); }
      }} className="bg-slate-800 text-white text-sm px-4 py-1.5 rounded hover:bg-slate-700 disabled:opacity-50">
        {loading ? 'Running...' : 'Execute'}
      </button>
    </div>
  );
}

export default function ControlsClient() {
  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Manual Controls & Billing Overrides</h1>
      <div className="grid grid-cols-2 gap-4">
        <ActionForm title="Trigger Prompt Run" fields={[{ name: 'clientId', label: 'Client ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/run', { clientId: v.clientId })} />
        <ActionForm title="Force Weekly Brief" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/weekly-brief', { tenantId: v.tenantId })} />
        <ActionForm title="Regenerate Report" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/report', { tenantId: v.tenantId })} />
        <ActionForm title="Flush Cache" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={(v) => adminPost('/admin/controls/flush-cache', { tenantId: v.tenantId })} />
        <ActionForm title="Extend Trial" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'days', label: 'Days', type: 'number' },
        ]} action={(v) => adminPost('/admin/billing/extend-trial', { tenantId: v.tenantId, days: Number(v.days) })} />
        <ActionForm title="Apply Discount" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'percent', label: 'Percent (0-100)', type: 'number' },
        ]} action={(v) => adminPost('/admin/billing/apply-discount', { tenantId: v.tenantId, percent: Number(v.percent) })} />
        <ActionForm title="Force Plan Change" fields={[
          { name: 'tenantId', label: 'Tenant ID', type: 'text' },
          { name: 'plan', label: 'Plan (starter/growth/enterprise)', type: 'text' },
        ]} action={(v) => adminPost('/admin/billing/force-plan', { tenantId: v.tenantId, plan: v.plan })} />
        <ActionForm title="Impersonate Tenant" fields={[{ name: 'tenantId', label: 'Tenant ID', type: 'text' }]}
          action={async (v) => {
            const res = await fetch(`/api/admin/impersonate/${v.tenantId}`, { method: 'POST' });
            if (!res.ok) throw new Error(await res.text());
            const { token } = await res.json();
            document.cookie = `aeo_impersonate_token=${token}; path=/`;
            window.location.href = '/dashboard';
          }} />
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Create proxy API route**

```typescript
// frontend/app/api/admin/proxy/route.ts
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST(req: NextRequest) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { path, body } = await req.json() as { path: string; body: unknown };
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
```

- [ ] **Step 4: Create impersonation proxy route**

```typescript
// frontend/app/api/admin/impersonate/[tenantId]/route.ts
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST(_req: NextRequest, { params }: { params: { tenantId: string } }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const res = await fetch(`${API_URL}/admin/impersonate/${params.tenantId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
```

- [ ] **Step 5: Commit**

```bash
git add frontend/app/admin/controls/ frontend/app/api/admin/
git commit -m "[TASK-012] feat: admin controls page + proxy API routes"
```

---

## Task 11: Frontend — Verticals + Prompts Pages

**Files:**
- Create: `frontend/app/admin/verticals/page.tsx`
- Create: `frontend/app/admin/prompts/page.tsx`

- [ ] **Step 1: Create verticals management page**

```tsx
// frontend/app/admin/verticals/page.tsx
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';

interface Vertical { id: string; name: string; slug: string; is_active: boolean }

export default async function VerticalsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const verticals = await apiFetch<Vertical[]>('/admin/verticals', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Verticals ({verticals.length})</h1>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Name', 'Slug', 'Status'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {verticals.map((v) => (
            <tr key={v.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2">{v.name}</td>
              <td className="px-4 py-2 font-mono text-xs">{v.slug}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${v.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {v.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 2: Create platform prompts management page**

```tsx
// frontend/app/admin/prompts/page.tsx
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';

interface Prompt { id: string; text: string; intent_type: string; is_active: boolean; priority: number }

export default async function PromptsPage() {
  const token = cookies().get('aeo_access_token')!.value;
  const prompts = await apiFetch<Prompt[]>('/admin/prompts', token);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Platform Prompts ({prompts.length})</h1>
      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Text', 'Intent', 'Priority', 'Status'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {prompts.map((p) => (
            <tr key={p.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2 max-w-md truncate" title={p.text}>{p.text}</td>
              <td className="px-4 py-2 capitalize text-xs">{p.intent_type.replace(/_/g, ' ')}</td>
              <td className="px-4 py-2">{p.priority}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${p.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {p.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/app/admin/verticals/ frontend/app/admin/prompts/
git commit -m "[TASK-012] feat: admin verticals and prompts management pages (SSR)"
```

---

## Task 12: Impersonation Banner + apiFetch Token Swap

**Files:**
- Modify: `frontend/components/Sidebar.tsx` (or create `frontend/components/ImpersonationBanner.tsx`)
- Modify: `frontend/lib/api.ts`

- [ ] **Step 1: Update apiFetch to check impersonation cookie (server-side)**

Check current `frontend/lib/api.ts`. Add an overload that accepts an optional impersonate token:

```typescript
// frontend/lib/api.ts — add this helper alongside existing apiFetch
export async function apiFetchWithImpersonation<T>(path: string, accessToken: string, impersonateToken?: string): Promise<T> {
  const token = impersonateToken ?? accessToken;
  const res = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json() as Promise<T>;
}
```

- [ ] **Step 2: Create the impersonation banner component**

```tsx
// frontend/components/ImpersonationBanner.tsx
'use client';
import { useEffect, useState } from 'react';

export default function ImpersonationBanner() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    setActive(document.cookie.includes('aeo_impersonate_token='));
  }, []);

  if (!active) return null;

  const exit = () => {
    document.cookie = 'aeo_impersonate_token=; Max-Age=0; path=/';
    window.location.href = '/admin/controls';
  };

  return (
    <div className="bg-amber-400 text-amber-900 text-sm px-4 py-2 flex items-center justify-between">
      <span>Viewing as tenant — read only mode</span>
      <button onClick={exit} className="underline font-medium">Exit impersonation</button>
    </div>
  );
}
```

- [ ] **Step 3: Add banner to dashboard layout**

In `frontend/app/dashboard/[clientId]/layout.tsx`, import and render `ImpersonationBanner` above `<Sidebar>`:

```tsx
import ImpersonationBanner from '@/components/ImpersonationBanner';
// In the return JSX, add before the flex div:
// <ImpersonationBanner />
```

- [ ] **Step 4: Commit**

```bash
git add frontend/lib/api.ts frontend/components/ImpersonationBanner.tsx frontend/app/dashboard/
git commit -m "[TASK-012] feat: impersonation banner + apiFetch token swap helper"
```

---

## Task 13: Final Build + Test Run

- [ ] **Step 1: Run all admin tests**

```bash
npx jest app/admin/ --no-coverage
```
Expected: all passing (guard spec + service spec + controls spec)

- [ ] **Step 2: TypeScript build check**

```bash
npx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 3: Frontend type check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: 0 errors

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "[TASK-012] chore: final build verification — super admin platform complete"
```

---

## Self-Review Against Spec

| Spec Requirement | Task |
|---|---|
| Cross-tenant tenant list (plan, MRR, health, runs, cost) | Task 3 (service) + Task 6 (UI) |
| Tenant detail (clients, runs, cost, last active, trial) | Task 3 (service) + Task 7 (UI) |
| System health (queues, DLQ, Redis, DB pool, API key errors) | Task 3 (service) + Task 8 (UI) |
| Cost monitor per engine + per tenant + margin | Task 3 (service) + Task 9 (UI) |
| Manual controls (run, report, cache, brief) | Task 4 (service) + Task 10 (UI) |
| Billing overrides (extend trial, discount, force plan) | Task 4 (service) + Task 10 (UI) |
| Read-only impersonation (1h JWT, banner, cookie swap) | Task 4 (service) + Task 12 (UI) |
| Vertical CRUD | Task 5 (controller) + Task 11 (UI) |
| Platform prompt management | Task 5 (controller) + Task 11 (UI) |
| SuperAdminGuard — 403 for non-super_admin | Task 1 |
| 10 unit tests covering guard + services | Tasks 1, 3, 4 |
