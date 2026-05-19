// app/agent-reco/agent-reco.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Groq from 'groq-sdk';
import { RequestUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { AgentActorService } from '../agent-actor/agent-actor.service';
import { RecoPerPrompt } from './agent-reco.types';

const SYSTEM_PROMPT = `You are a competitive intelligence analyst for AI engine optimisation (AEO).
Analyse the AI engine responses and competitor data provided.
For each prompt, explain why competitors are being cited and the client is not.
Return a JSON array only — no explanation, no markdown, no code fences.
Each element must have exactly these fields:
{
  "prompt_id": string,
  "competitors_found": string[],
  "why_they_rank": string[],
  "why_we_are_low": string[],
  "recommendations": [{ "type": string, "priority": number, "description": string, "effort": "low"|"medium"|"high", "expected_impact": "low"|"medium"|"high" }],
  "sentiment_summary": string
}`;

@Injectable()
export class AgentRecoService {
  private readonly logger = new Logger(AgentRecoService.name);
  private readonly groq: Groq;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agentActor: AgentActorService,
  ) {
    this.groq = new Groq({ apiKey: process.env['GROQ_API_KEY'] });
  }

  async runForIteration(iterationId: string, user: RequestUser): Promise<{ saved: number }> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      include: { client: { include: { vertical: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.runAnalysis(iterationId, iteration);
  }

  async runForClient(clientId: string, user: RequestUser): Promise<{ saved: number }> {
    const iteration = await this.prisma.promptIteration.findFirst({
      where:   { client_id: clientId, status: 'completed' },
      orderBy: { iteration_number: 'desc' },
      include: { client: { include: { vertical: true } } },
    });
    if (!iteration) throw new NotFoundException(`No completed iteration found for client ${clientId}`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }

    // Check if already analyzed
    const existing = await this.prisma.agentRecoResult.count({ where: { iteration_id: iteration.id } });
    if (existing > 0) {
      this.logger.log(`Iteration ${iteration.id} already analyzed (${existing} results) — re-running`);
      await this.prisma.agentRecoResult.deleteMany({ where: { iteration_id: iteration.id } });
      await this.prisma.agentTask.deleteMany({ where: { iteration_id: iteration.id } });
      await this.prisma.userTodo.deleteMany({ where: { iteration_id: iteration.id, client_id: clientId } });
    }

    return this.runAnalysis(iteration.id, iteration);
  }

  async runForIterationInternal(iterationId: string): Promise<{ saved: number }> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      include: { client: { include: { vertical: true } } },
    });
    if (!iteration) {
      this.logger.warn(`runForIterationInternal: iteration ${iterationId} not found`);
      return { saved: 0 };
    }
    return this.runAnalysis(iterationId, iteration);
  }

  private async runAnalysis(
    iterationId: string,
    iteration: { client_id?: string; client: { brand_name: string; vertical: { name: string } | null } },
  ): Promise<{ saved: number }> {

    // 2. Load all PromptRuns for this iteration
    const runs = await this.prisma.promptRun.findMany({
      where: { iteration_id: iterationId },
      select: { id: true, prompt_id: true, engine: true, raw_response: true },
    });
    if (runs.length === 0) {
      this.logger.log(`No PromptRuns found for iteration ${iterationId} — skipping`);
      return { saved: 0 };
    }

    const runIds = runs.map((r) => r.id);

    // 3. Load BrandMentions for all runs
    const brandMentions = await this.prisma.brandMention.findMany({
      where: { run_id: { in: runIds }, is_client_brand: false },
      select: {
        run_id: true,
        brand_name: true,
        position: true,
        sentiment: true,
        cited_url: true,
        context_snippet: true,
      },
    });

    // 4. Load CitationSource data for competitor cited URLs (RAG — no re-crawl)
    const citedUrls = [...new Set(brandMentions.map((m) => m.cited_url).filter(Boolean))] as string[];
    const citationSources = citedUrls.length
      ? await this.prisma.citationSource.findMany({
          where: { url: { in: citedUrls } },
          select: { url: true, schema_types_found: true, has_faq_schema: true, word_count: true },
        })
      : [];

    // 5. Load latest GapReport
    const gapReport = await this.prisma.gapReport.findFirst({
      where: { client_id: iteration.client_id },
      orderBy: { version: 'desc' },
      select: { plain_english_summary: true, recommended_actions: true },
    });

    // 7. Call Groq — 8 prompts × 3 engines fits comfortably in one call (~6k tokens)
    const promptCount = [...new Set(runs.map(r => r.prompt_id))].length;
    this.logger.log(`Calling Groq for iteration ${iterationId} (${runs.length} runs, ${promptCount} prompts)`);

    const userMessage = this.buildUserMessage(iteration, runs, brandMentions, citationSources, gapReport);
    const response = await this.groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      max_tokens: 4096,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
    });

    const rawText = response.choices[0]?.message?.content ?? '';
    let recoList: RecoPerPrompt[];
    try {
      recoList = JSON.parse(rawText);
    } catch {
      this.logger.error(`Groq returned non-JSON for iteration ${iterationId}: ${rawText.slice(0, 200)}`);
      throw new Error('Groq response was not valid JSON');
    }
    if (!Array.isArray(recoList)) throw new Error('Groq response was not a JSON array');

    // 8. Save results — idempotent
    let saved = 0;
    for (const reco of recoList) {
      const existing = await this.prisma.agentRecoResult.findUnique({
        where: { iteration_id_prompt_id: { iteration_id: iterationId, prompt_id: reco.prompt_id } },
      });
      if (existing) {
        this.logger.debug(`AgentRecoResult already exists for prompt ${reco.prompt_id} — skipping`);
        continue;
      }
      await this.prisma.agentRecoResult.create({
        data: {
          iteration_id: iterationId,
          prompt_id: reco.prompt_id,
          competitors_found: reco.competitors_found,
          why_they_rank: reco.why_they_rank,
          why_we_are_low: reco.why_we_are_low,
          recommendations: reco.recommendations as object[],
          sentiment_summary: reco.sentiment_summary,
        },
      });
      saved++;
    }

    this.logger.log(`Saved ${saved} AgentRecoResult rows for iteration ${iterationId}`);

    // 9. Trigger agent-actor classification (fire-and-forget, non-blocking)
    this.agentActor.classifyIterationInternal(iterationId).catch((err: Error) =>
      this.logger.error(`agent-actor classification failed for ${iterationId}: ${err.message}`),
    );

    return { saved };
  }

  async getForIteration(iterationId: string, user: RequestUser) {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: { client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.agentRecoResult.findMany({
      where: { iteration_id: iterationId },
      orderBy: { created_at: 'asc' },
    });
  }

  private buildUserMessage(
    iteration: { client: { brand_name: string; vertical: { name: string } | null } },
    runs: { id: string; prompt_id: string; engine: string; raw_response: string | null }[],
    brandMentions: { run_id: string; brand_name: string; position: number; sentiment: string; cited_url: string | null; context_snippet: string | null }[],
    citationSources: { url: string; schema_types_found: unknown; has_faq_schema: boolean; word_count: number | null }[],
    gapReport: { plain_english_summary: string; recommended_actions: unknown } | null,
  ): string {
    const clientName = iteration.client.brand_name;
    const vertical = iteration.client.vertical?.name ?? 'general';

    // Group runs by prompt_id
    const byPrompt = new Map<string, typeof runs>();
    for (const run of runs) {
      if (!byPrompt.has(run.prompt_id)) byPrompt.set(run.prompt_id, []);
      byPrompt.get(run.prompt_id)!.push(run);
    }

    const promptSections = [...byPrompt.entries()]
      .map(([promptId, promptRuns]) => {
        const answers = promptRuns
          .map((r) => {
            const text = r.raw_response ?? '(no response)';
            return `  [${r.engine}]: ${text.slice(0, 250)}`;
          })
          .join('\n');
        const mentions = brandMentions
          .filter((m) => promptRuns.some((r) => r.id === m.run_id))
          .map((m) => `  - ${m.brand_name} (pos ${m.position}, ${m.sentiment}) url: ${m.cited_url ?? 'none'} | "${m.context_snippet ?? ''}"`)
          .join('\n');
        return `PROMPT_ID: ${promptId}\nAI ENGINE ANSWERS:\n${answers}\nCOMPETITOR MENTIONS:\n${mentions || '  (none)'}`;
      })
      .join('\n\n---\n\n');

    const citationSection =
      citationSources.length > 0
        ? citationSources
            .map(
              (cs) =>
                `URL: ${cs.url}\n  schema: ${JSON.stringify(cs.schema_types_found)}\n  has_faq: ${cs.has_faq_schema}\n  word_count: ${cs.word_count ?? 'unknown'}`,
            )
            .join('\n')
        : '(no citation source data available)';

    const gapSection = gapReport
      ? `SUMMARY: ${gapReport.plain_english_summary}\nACTIONS: ${JSON.stringify(gapReport.recommended_actions)}`
      : '(no gap report available yet)';

    return `CLIENT: ${clientName} | VERTICAL: ${vertical}

=== AI ENGINE RESPONSES BY PROMPT ===
${promptSections}

=== COMPETITOR CITED URL ANALYSIS ===
${citationSection}

=== EXISTING GAP REPORT ===
${gapSection}

Analyse the above. Return a JSON array with one object per PROMPT_ID found above.`;
  }
}
