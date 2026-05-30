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

  async triggerWeeklyBrief(_tenantId: string): Promise<void> {
    const monday = new Date();
    monday.setDate(monday.getDate() - monday.getDay() + 1);
    monday.setHours(0, 0, 0, 0);
    await this.weeklyBrief.generateWeeklyBriefs(monday);
  }

  async regenerateReport(_tenantId: string): Promise<void> {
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
