import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';

export interface PerPromptReco {
  prompt_id:         string;
  prompt_text:       string;
  competitors_found: string[];
  why_they_rank:     string[];
  why_we_are_low:    string[];
  sentiment_summary: string;
  top_competitor:    string | null;
}

export interface IterationHistoryRow {
  id:               string;
  iteration_number: number;
  started_at:       Date;
  status:           string;
  prompt_run_count: number;
  top_competitor:   string | null;
  your_citations:   number;
}

export interface AgentReportResponse {
  iteration: { id: string; iteration_number: number; started_at: Date; status: string; };
  summary: { total_prompts: number; your_citations: number; competitors: { name: string; count: number }[]; engines: string[]; };
  sources: { url: string; domain: string; domain_authority_score: number | null; has_faq_schema: boolean; }[];
  why_competitors_rank: string[];
  why_we_are_low:       string[];
  keywords:             string[];
  competitors_found:    string[];
  per_prompt:           PerPromptReco[];
  iteration_history:    IterationHistoryRow[];
  agent_tasks: { id: string; type: string; status: string; payload: unknown; output: unknown; }[];
  user_todos: {
    id: string; iteration_id: string; client_id: string; priority: number; category: string;
    title: string; action_text: string; platform: string | null; sample_content: string | null;
    is_done: boolean; created_at: Date;
  }[];
}

@Injectable()
export class AgentReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(clientId: string, user: RequestUser): Promise<AgentReportResponse> {
    const iteration = await this.prisma.promptIteration.findFirst({
      where:   { client_id: clientId, status: 'completed' },
      orderBy: { iteration_number: 'desc' },
      select:  { id: true, iteration_number: true, started_at: true, status: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`No iterations found for client ${clientId}`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.buildReport(iteration.id, clientId);
  }

  async getForIteration(iterationId: string, clientId: string, user: RequestUser): Promise<AgentReportResponse> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where:  { id: iterationId },
      select: { id: true, client_id: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (iteration.client_id !== clientId) throw new ForbiddenException('Iteration does not belong to this client');
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.buildReport(iterationId, clientId);
  }

  private async buildReport(iterationId: string, clientId: string): Promise<AgentReportResponse> {
    const iterationRow = await this.prisma.promptIteration.findUnique({
      where:  { id: iterationId },
      select: { id: true, iteration_number: true, started_at: true, status: true },
    });
    if (!iterationRow) throw new NotFoundException(`Iteration ${iterationId} not found`);

    // Prompt runs
    const runs = await this.prisma.promptRun.findMany({
      where:  { iteration_id: iterationId },
      select: { id: true, engine: true },
    });
    const engines = [...new Set(runs.map(r => r.engine))];
    const runIds  = runs.map(r => r.id);

    // Brand mentions
    const mentions = await this.prisma.brandMention.findMany({
      where:  { run_id: { in: runIds } },
      select: { brand_name: true, cited_url: true },
    });
    const brandCount = new Map<string, number>();
    for (const m of mentions) brandCount.set(m.brand_name, (brandCount.get(m.brand_name) ?? 0) + 1);

    const client = await this.prisma.client.findUnique({
      where:  { id: clientId },
      select: { brand_name: true },
    });
    const clientBrand    = client?.brand_name ?? '';
    const your_citations = brandCount.get(clientBrand) ?? 0;
    const competitors    = [...brandCount.entries()]
      .filter(([name]) => name !== clientBrand)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Sources
    const citedUrls = [...new Set(mentions.map(m => m.cited_url).filter(Boolean))] as string[];
    const sources = citedUrls.length > 0
      ? await this.prisma.citationSource.findMany({
          where:  { url: { in: citedUrls } },
          select: { url: true, domain: true, domain_authority_score: true, has_faq_schema: true },
        })
      : [];

    // AgentRecoResults — full data for per-prompt and deduplication
    const recoResults = await this.prisma.agentRecoResult.findMany({
      where:  { iteration_id: iterationId },
      select: { prompt_id: true, why_they_rank: true, why_we_are_low: true, competitors_found: true, sentiment_summary: true, recommendations: true },
    });

    const why_competitors_rank = [...new Set(recoResults.flatMap(r => r.why_they_rank as string[]))];
    const why_we_are_low       = [...new Set(recoResults.flatMap(r => r.why_we_are_low as string[]))];
    const competitors_found    = [...new Set(recoResults.flatMap(r => r.competitors_found as string[]))];

    // Extract keywords from content_gap / content_generation recommendations
    const keywords: string[] = [];
    for (const r of recoResults) {
      const recos = r.recommendations as { type: string; description: string }[];
      for (const reco of recos) {
        if (reco.type === 'content_gap' || reco.type === 'content_generation') {
          keywords.push(reco.description);
        }
      }
    }
    const uniqueKeywords = [...new Set(keywords)];

    // Per-prompt breakdown — join with prompt text
    const promptIds   = [...new Set(recoResults.map(r => r.prompt_id))];
    const promptRows  = await this.prisma.prompt.findMany({
      where:  { id: { in: promptIds } },
      select: { id: true, text: true },
    });
    const promptMap = new Map(promptRows.map(p => [p.id, p.text]));

    const per_prompt: PerPromptReco[] = recoResults.map(r => {
      const found = r.competitors_found as string[];
      return {
        prompt_id:         r.prompt_id,
        prompt_text:       promptMap.get(r.prompt_id) ?? '',
        competitors_found: found,
        why_they_rank:     r.why_they_rank as string[],
        why_we_are_low:    r.why_we_are_low as string[],
        sentiment_summary: r.sentiment_summary as string,
        top_competitor:    found[0] ?? null,
      };
    });

    // Iteration history for this client
    const allIterations = await this.prisma.promptIteration.findMany({
      where:   { client_id: clientId },
      orderBy: { iteration_number: 'desc' },
      select:  { id: true, iteration_number: true, started_at: true, status: true },
    });

    const iteration_history: IterationHistoryRow[] = await Promise.all(
      allIterations.map(async iter => {
        const iterRuns = await this.prisma.promptRun.findMany({
          where:  { iteration_id: iter.id },
          select: { id: true },
        });
        const iterRunIds = iterRuns.map(r => r.id);
        const iterMentions = await this.prisma.brandMention.findMany({
          where:  { run_id: { in: iterRunIds } },
          select: { brand_name: true },
        });
        const iterBrandCount = new Map<string, number>();
        for (const m of iterMentions) iterBrandCount.set(m.brand_name, (iterBrandCount.get(m.brand_name) ?? 0) + 1);

        const topComp = [...iterBrandCount.entries()]
          .filter(([name]) => name !== clientBrand)
          .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

        return {
          id:               iter.id,
          iteration_number: iter.iteration_number,
          started_at:       iter.started_at,
          status:           iter.status,
          prompt_run_count: iterRuns.length,
          top_competitor:   topComp,
          your_citations:   iterBrandCount.get(clientBrand) ?? 0,
        };
      }),
    );

    // Agent tasks
    const agent_tasks = await this.prisma.agentTask.findMany({
      where:   { iteration_id: iterationId },
      select:  { id: true, type: true, status: true, payload: true, output: true },
      orderBy: { created_at: 'asc' },
    });

    // User todos
    const user_todos = await this.prisma.userTodo.findMany({
      where:   { client_id: clientId, iteration_id: iterationId, is_done: false },
      orderBy: [{ priority: 'asc' }, { created_at: 'desc' }],
    });

    return {
      iteration: {
        id:               iterationRow.id,
        iteration_number: iterationRow.iteration_number,
        started_at:       iterationRow.started_at,
        status:           iterationRow.status,
      },
      summary: { total_prompts: runs.length, your_citations, competitors, engines },
      sources,
      why_competitors_rank,
      why_we_are_low,
      keywords:          uniqueKeywords,
      competitors_found,
      per_prompt,
      iteration_history,
      agent_tasks,
      user_todos,
    };
  }
}
