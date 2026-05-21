// app/agent-reco/agent-reco.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Groq from 'groq-sdk';
import { RequestUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { AgentActorService } from '../agent-actor/agent-actor.service';
import { IntelligenceService, BrandIntelligence } from '../offsite/intelligence/intelligence.service';
import { RecoPerPrompt } from './agent-reco.types';

const SYSTEM_PROMPT = `You are a senior AEO (Answer Engine Optimisation) strategist. Your job is to analyse why a client brand is NOT being cited by AI engines (ChatGPT, Perplexity, Gemini, Claude) while competitors are.

You will receive:
- AI engine answers for each prompt (what ChatGPT/Groq/Claude actually said)
- Competitor brand mentions with positions and URLs
- Website gap report (missing schema types, entity density gap, FAQ coverage)
- Live brand intelligence (Google Maps ratings, review counts, Google News coverage)
- Review and community data

RULES — follow strictly:
1. Be SPECIFIC. Reference actual data: "Prestige Group has 4.2★ on Google Maps vs Fidelitus 3.1★" not "competitors have better ratings"
2. Reference actual news headlines when explaining PR gaps: "Prestige was covered by Mint and CNBC TV18 this month, Fidelitus has zero press coverage"
3. Reference actual schema gaps: "Embassy India has Organization + Article schema, Fidelitus has none"
4. WHY_THEY_RANK: give 5-8 specific points explaining signals AI engines trust — schema markup, review volume, news citations, entity density, FAQ pages, aggregator presence, Wikipedia entity. Each point must be a complete sentence with specific brand names and numbers where available.
5. WHY_WE_ARE_LOW: give 5-8 specific missing signals — not generic "lack of presence" but "missing FAQPage schema on all pages", "zero Google News mentions in last 30 days vs Prestige's 10 articles in Mint/CNBC", "no Organization JSON-LD on homepage", "entity density 0 vs competitor 3.49 per 100 words"
6. RECOMMENDATIONS: each must be a concrete action with specific detail. NOT "improve online presence" but "Add Organization and FAQPage JSON-LD schema to fidelituscorp.com homepage — this is the #1 factor AI engines use to verify brand legitimacy"
7. Recommendation types must be one of: schema_markup, content_gap, content_generation, review_request, social_media_post, pr_outreach, aggregator_profile, entity_creation
8. Priority must be 1 (highest) to 5 (lowest)
9. DIVERSITY RULE: across ALL recommendations in your entire response, each type can appear AT MOST TWICE. You must spread across at least 4 different types. Do NOT generate 4x content_generation — mix schema_markup, entity_creation, review_request, aggregator_profile, pr_outreach etc.
10. Each recommendation description must be UNIQUE — no two recommendations can say the same thing even in different words.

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
    private readonly intelligence: IntelligenceService,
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

    // Cap to 8 prompts to stay within Groq token limit
    const promptIds = [...new Set(runs.map(r => r.prompt_id))].slice(0, 4);
    const cappedRuns = runs.filter(r => promptIds.includes(r.prompt_id));
    const runIds = cappedRuns.map((r) => r.id);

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
      select: { plain_english_summary: true, recommended_actions: true, on_site_gaps: true, off_site_gaps: true },
    });

    // 5b. Load review audits
    const reviewAudits = await this.prisma.reviewAudit.findMany({
      where: { client_id: iteration.client_id },
      select: { platform: true, rating: true, review_count: true, response_rate: true, gap_vs_top_competitor: true, keyword_frequency: true },
      take: 5,
    });

    // 5c. Load recent community threads
    const communityThreads = await this.prisma.communityThread.findMany({
      where: { client_id: iteration.client_id },
      orderBy: { detected_at: 'desc' },
      select: { platform: true, thread_title: true, question_text: true, competitor_names_mentioned: true, is_competitor_recommended: true, is_client_mentioned: true },
      take: 10,
    });

    // 5d. Live intelligence — client + top 5 competitors (non-blocking, best-effort)
    const clientName = iteration.client.brand_name;
    const topCompetitors = [...new Map(
      brandMentions.map(m => [m.brand_name, m.brand_name])
    ).values()].slice(0, 5);

    this.logger.log(`Gathering live intelligence for: ${clientName} + ${topCompetitors.join(', ')}`);
    const intelligenceResults = await Promise.allSettled([
      this.intelligence.gatherForBrand(clientName),
      ...topCompetitors.map(c => this.intelligence.gatherForBrand(c)),
    ]);
    const allIntelligence: BrandIntelligence[] = intelligenceResults
      .filter((r): r is PromiseFulfilledResult<BrandIntelligence> => r.status === 'fulfilled')
      .map(r => r.value);

    // 7. Call Groq — 8 prompts × 3 engines fits comfortably in one call (~6k tokens)
    const promptCount = promptIds.length;
    this.logger.log(`Calling Groq for iteration ${iterationId} (${cappedRuns.length} runs, ${promptCount} prompts)`);

    const userMessage = this.buildUserMessage(iteration, cappedRuns, brandMentions, citationSources, gapReport, reviewAudits, communityThreads, allIntelligence);
    const response = await this.groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      max_tokens: 8192,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
    });

    const rawText = response.choices[0]?.message?.content ?? '';
    // Strip markdown code fences if present
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    // Extract JSON array — find first '[' to last ']'
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    const jsonStr = start !== -1 && end !== -1 ? cleaned.slice(start, end + 1) : cleaned;
    let recoList: RecoPerPrompt[];
    try {
      recoList = JSON.parse(jsonStr);
    } catch {
      this.logger.error(`Groq returned non-JSON for iteration ${iterationId}: ${rawText.slice(0, 300)}`);
      throw new Error('Groq response was not valid JSON');
    }
    if (!Array.isArray(recoList)) throw new Error('Groq response was not a JSON array');

    // 8. Save results — upsert so re-runs overwrite stale data without losing old data on failure
    let saved = 0;
    for (const reco of recoList) {
      await this.prisma.agentRecoResult.upsert({
        where: { iteration_id_prompt_id: { iteration_id: iterationId, prompt_id: reco.prompt_id } },
        create: {
          iteration_id: iterationId,
          prompt_id: reco.prompt_id,
          competitors_found: reco.competitors_found,
          why_they_rank: reco.why_they_rank,
          why_we_are_low: reco.why_we_are_low,
          recommendations: reco.recommendations as object[],
          sentiment_summary: reco.sentiment_summary,
        },
        update: {
          competitors_found: reco.competitors_found,
          why_they_rank: reco.why_they_rank,
          why_we_are_low: reco.why_we_are_low,
          recommendations: reco.recommendations as object[],
          sentiment_summary: reco.sentiment_summary,
        },
      });
      saved++;
    }

    this.logger.log(`Saved/updated ${saved} AgentRecoResult rows for iteration ${iterationId}`);

    // 9. Clear stale tasks/todos then re-classify with fresh results
    const clientId = iteration.client_id ?? '';
    await Promise.all([
      this.prisma.agentTask.deleteMany({ where: { iteration_id: iterationId } }),
      ...(clientId ? [this.prisma.userTodo.deleteMany({ where: { iteration_id: iterationId, client_id: clientId } })] : []),
    ]);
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
    gapReport: { plain_english_summary: string; recommended_actions: unknown; on_site_gaps: unknown; off_site_gaps: unknown } | null,
    reviewAudits: { platform: string; rating: unknown; review_count: number | null; response_rate: unknown; gap_vs_top_competitor: unknown; keyword_frequency: unknown }[],
    communityThreads: { platform: string; thread_title: string | null; question_text: string | null; competitor_names_mentioned: unknown; is_competitor_recommended: boolean; is_client_mentioned: boolean }[],
    allIntelligence: BrandIntelligence[],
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
            return `  [${r.engine}]: ${text.slice(0, 100)}`;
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
      ? `SUMMARY: ${gapReport.plain_english_summary.slice(0, 200)}\nON-SITE GAPS: ${JSON.stringify(gapReport.on_site_gaps)}`
      : '(no gap report available yet)';

    const reviewSection = reviewAudits.length > 0
      ? reviewAudits.map(r =>
          `Platform: ${r.platform} | Rating: ${r.rating ?? 'N/A'} | Reviews: ${r.review_count ?? 0} | Response rate: ${r.response_rate ?? 'N/A'} | Gap vs top competitor: ${JSON.stringify(r.gap_vs_top_competitor)} | Keywords: ${JSON.stringify(r.keyword_frequency)}`
        ).join('\n')
      : '(no review data available yet)';

    const communitySection = communityThreads.length > 0
      ? communityThreads.map(t =>
          `[${t.platform}] "${t.thread_title ?? t.question_text ?? 'untitled'}" | Client mentioned: ${t.is_client_mentioned} | Competitor recommended: ${t.is_competitor_recommended} | Competitors: ${JSON.stringify(t.competitor_names_mentioned)}`
        ).join('\n')
      : '(no community thread data available yet)';

    const intelligenceSection = allIntelligence.length > 0
      ? allIntelligence.map(b =>
          `Brand: ${b.brand} | Maps: ${b.google_maps?.rating ?? 'N/A'}★ (${b.google_maps?.review_count ?? 'N/A'} reviews) | News: ${b.news_last30days.count} articles in ${b.news_last30days.publications.slice(0,3).join(', ') || 'none'}`
        ).join('\n')
      : '(no live intelligence gathered)';

    return `CLIENT: ${clientName} | VERTICAL: ${vertical}

=== AI ENGINE RESPONSES BY PROMPT ===
${promptSections}

=== COMPETITOR CITED URL ANALYSIS ===
${citationSection}

=== WEBSITE GAP REPORT ===
${gapSection}

=== REVIEW & REPUTATION DATA ===
${reviewSection}

=== COMMUNITY & SOCIAL SIGNALS ===
${communitySection}

=== LIVE BRAND INTELLIGENCE (Reviews, News, Social) ===
${intelligenceSection}

Analyse the above. Return a JSON array with one object per PROMPT_ID found above.`;
  }
}
