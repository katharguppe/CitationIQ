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
      cost_usd: Number(r._sum.cost_usd ?? 0),
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tenantCostRows = (await (this.prisma.promptRun as any).groupBy({
      by: ['tenant_id'],
      where: { ran_at: { gte: thirtyDaysAgo }, status: 'completed' },
      _sum: { cost_usd: true },
    })) as { tenant_id: string; _sum: { cost_usd: number | null } }[];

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
