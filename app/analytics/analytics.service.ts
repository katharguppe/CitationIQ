import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsCitationService, CitationOverview } from './analytics-citation.service';
import { AnalyticsSovService, SovEntry } from './analytics-sov.service';
import { AnalyticsAnomalyService } from './analytics-anomaly.service';
import {
  AnalyticsDashboardService,
  SentimentAnalysis,
  PromptAnalysis,
  EngineBreakdown,
  CitationSource,
  GeoBreakdown,
  VolatilityScore,
} from './analytics-dashboard.service';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly citation: AnalyticsCitationService,
    private readonly sov: AnalyticsSovService,
    private readonly anomaly: AnalyticsAnomalyService,
    private readonly dashboard: AnalyticsDashboardService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getCitationOverview(clientId: string): Promise<CitationOverview> {
    return this.citation.getCitationOverview(clientId);
  }

  async getShareOfVoice(clientId: string): Promise<SovEntry[]> {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { tenant_id: true },
    });
    if (!client) return [];
    return this.sov.getShareOfVoice(clientId, client.tenant_id);
  }

  async detectAnomalies(clientId: string, tenantId: string): Promise<void> {
    return this.anomaly.detectAnomalies(clientId, tenantId);
  }

  async invalidateClientCache(clientId: string): Promise<void> {
    await Promise.all([
      this.citation.invalidateClientCache(clientId),
      this.dashboard.invalidateClientCache(clientId),
    ]);
  }

  async getSentiment(clientId: string): Promise<SentimentAnalysis> {
    return this.dashboard.getSentiment(clientId);
  }

  async getPrompts(clientId: string): Promise<PromptAnalysis[]> {
    return this.dashboard.getPrompts(clientId);
  }

  async getEngines(clientId: string): Promise<EngineBreakdown[]> {
    return this.dashboard.getEngines(clientId);
  }

  async getSources(clientId: string): Promise<CitationSource[]> {
    return this.dashboard.getSources(clientId);
  }

  async getGeo(clientId: string): Promise<GeoBreakdown[]> {
    return this.dashboard.getGeo(clientId);
  }

  async getVolatilityScore(clientId: string): Promise<VolatilityScore> {
    return this.dashboard.getVolatilityScore(clientId);
  }

  async getPromptRuns(clientId: string, promptId: string) {
    return this.prisma.promptRun.findMany({
      where: { client_id: clientId, prompt_id: promptId, status: 'completed' },
      select: { id: true, engine: true, raw_response: true, ran_at: true },
      orderBy: { ran_at: 'desc' },
      take: 5,
    });
  }
}
