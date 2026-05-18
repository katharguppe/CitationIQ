import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';

export interface AgentReportResponse {
  iteration: {
    id:               string;
    iteration_number: number;
    started_at:       Date;
    status:           string;
  };
  summary: {
    total_prompts:  number;
    your_citations: number;
    competitors:    { name: string; count: number }[];
    engines:        string[];
  };
  sources: {
    url:                    string;
    domain:                 string;
    domain_authority_score: number | null;
    has_faq_schema:         boolean;
  }[];
  why_competitors_rank: string[];
  agent_tasks: {
    id:      string;
    type:    string;
    status:  string;
    payload: unknown;
  }[];
  user_todos: { id: string; iteration_id: string; client_id: string; priority: number; category: string; title: string; action_text: string; platform: string | null; sample_content: string | null; is_done: boolean; created_at: Date }[];
}

@Injectable()
export class AgentReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(clientId: string, user: RequestUser): Promise<AgentReportResponse> {
    // 1. Find latest iteration
    const iteration = await this.prisma.promptIteration.findFirst({
      where:   { client_id: clientId },
      orderBy: { iteration_number: 'desc' },
      select:  { id: true, iteration_number: true, started_at: true, status: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`No iterations found for client ${clientId}`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }

    // 2. Prompt runs — for total count and engine list
    const runs = await this.prisma.promptRun.findMany({
      where:  { iteration_id: iteration.id },
      select: { id: true, engine: true },
    });
    const total_prompts = runs.length;
    const engines = [...new Set(runs.map(r => r.engine))];
    const runIds  = runs.map(r => r.id);

    // 3. Brand mentions — for citation counts
    const mentions = await this.prisma.brandMention.findMany({
      where:  { run_id: { in: runIds } },
      select: { brand_name: true, cited_url: true },
    });

    // Count per brand
    const brandCount = new Map<string, number>();
    for (const m of mentions) {
      brandCount.set(m.brand_name, (brandCount.get(m.brand_name) ?? 0) + 1);
    }

    // Load client brand name to separate "your" citations from competitors
    const client = await this.prisma.client.findUnique({
      where:  { id: clientId },
      select: { brand_name: true },
    });
    const clientBrand = client?.brand_name ?? '';
    const your_citations = brandCount.get(clientBrand) ?? 0;
    const competitors = [...brandCount.entries()]
      .filter(([name]) => name !== clientBrand)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // 4. Sources — via cited_url from brand mentions
    const citedUrls = [...new Set(mentions.map(m => m.cited_url).filter(Boolean))] as string[];
    const sources = citedUrls.length > 0
      ? await this.prisma.citationSource.findMany({
          where:  { url: { in: citedUrls } },
          select: { url: true, domain: true, domain_authority_score: true, has_faq_schema: true },
        })
      : [];

    // 5. Why competitors rank — deduplicated across all reco results
    const recoResults = await this.prisma.agentRecoResult.findMany({
      where:  { iteration_id: iteration.id },
      select: { why_they_rank: true },
    });
    const why_competitors_rank = [
      ...new Set(
        recoResults.flatMap(r => r.why_they_rank as string[])
      ),
    ];

    // 6. Agent tasks
    const agent_tasks = await this.prisma.agentTask.findMany({
      where:   { iteration_id: iteration.id },
      select:  { id: true, type: true, status: true, payload: true },
      orderBy: { created_at: 'asc' },
    });

    // 7. User todos — pending only
    const user_todos = await this.prisma.userTodo.findMany({
      where:   { client_id: clientId, iteration_id: iteration.id, is_done: false },
      orderBy: [{ priority: 'asc' }, { created_at: 'desc' }],
    });

    return {
      iteration: {
        id:               iteration.id,
        iteration_number: iteration.iteration_number,
        started_at:       iteration.started_at,
        status:           iteration.status,
      },
      summary: { total_prompts, your_citations, competitors, engines },
      sources,
      why_competitors_rank,
      agent_tasks,
      user_todos,
    };
  }
}
