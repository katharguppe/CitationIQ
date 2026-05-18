# Agent Reco — Competitive Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `app/agent-reco/` — a NestJS module that reads all AI engine answers from a completed iteration, calls Claude Sonnet once, and saves per-prompt competitive intelligence recommendations to a new `AgentRecoResult` table.

**Architecture:** One Claude Sonnet call per iteration receives all PromptRun responses, BrandMentions, CitationSource data, and the latest GapReport. Claude returns one structured JSON object per prompt. Results are saved idempotently to `AgentRecoResult` (skipped if already exists for that iteration+prompt pair). Two endpoints: POST to trigger analysis, GET to retrieve results.

**Tech Stack:** NestJS, TypeScript 5.x, Prisma 7, `@anthropic-ai/sdk` (claude-sonnet-4-6), Jest

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `prisma/schema/schema.prisma` | Modify | Add `AgentRecoResult` model |
| `prisma/migrations/` | Create | Additive migration for new table |
| `app/agent-reco/agent-reco.types.ts` | Create | Interfaces: `RecoPerPrompt`, `AgentRecoRecommendation` |
| `app/agent-reco/agent-reco.service.ts` | Create | Core logic: load data, call Claude, save results |
| `app/agent-reco/agent-reco.controller.ts` | Create | POST + GET endpoints |
| `app/agent-reco/agent-reco.module.ts` | Create | Module registration |
| `app/agent-reco/__tests__/agent-reco.service.spec.ts` | Create | Unit tests (Claude mocked) |
| `app/agent-reco/__tests__/agent-reco.integration.spec.ts` | Create | Integration tests (real Prisma) |
| `app/app.module.ts` | Modify | Register `AgentRecoModule` |

---

## Task 1: Add AgentRecoResult to Prisma Schema and Run Migration

**Files:**
- Modify: `prisma/schema/schema.prisma`
- Create: `prisma/migrations/<timestamp>_add_agent_reco_result/migration.sql`

- [ ] **Step 1: Add the model to schema.prisma**

Open `prisma/schema/schema.prisma`. After the `GapReport` model block, add:

```prisma
// ─────────────────────────────────────────────
// AGENT RECO RESULTS
// ─────────────────────────────────────────────

model AgentRecoResult {
  id                String   @id @default(cuid())
  iteration_id      String
  prompt_id         String
  competitors_found Json     // String[]
  why_they_rank     Json     // String[]
  why_we_are_low    Json     // String[]
  recommendations   Json     // { type, priority, description, effort, expected_impact }[]
  sentiment_summary String
  created_at        DateTime @default(now())

  @@unique([iteration_id, prompt_id])
  @@index([iteration_id])
  @@map("agent_reco_results")
}
```

- [ ] **Step 2: Run migration**

```bash
npx prisma migrate dev --name add_agent_reco_result
```

Expected output: `Your database is now in sync with your schema.`

- [ ] **Step 3: Verify generated client has the new model**

```bash
npx prisma generate
```

Expected: `Generated Prisma Client`

- [ ] **Step 4: Commit**

```bash
git add prisma/schema/schema.prisma prisma/migrations/
git commit -m "[TASK-015] feat: add AgentRecoResult model and migration"
```

---

## Task 2: Define Types

**Files:**
- Create: `app/agent-reco/agent-reco.types.ts`

- [ ] **Step 1: Create the types file**

```typescript
// app/agent-reco/agent-reco.types.ts

export interface AgentRecoRecommendation {
  type: string;
  priority: number;
  description: string;
  effort: 'low' | 'medium' | 'high';
  expected_impact: 'low' | 'medium' | 'high';
}

export interface RecoPerPrompt {
  prompt_id: string;
  competitors_found: string[];
  why_they_rank: string[];
  why_we_are_low: string[];
  recommendations: AgentRecoRecommendation[];
  sentiment_summary: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add app/agent-reco/agent-reco.types.ts
git commit -m "[TASK-015] feat: add agent-reco types"
```

---

## Task 3: Write Failing Unit Tests

**Files:**
- Create: `app/agent-reco/__tests__/agent-reco.service.spec.ts`

- [ ] **Step 1: Create the test file**

```typescript
// app/agent-reco/__tests__/agent-reco.service.spec.ts

import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AgentRecoService } from '../agent-reco.service';
import { PrismaService } from '../../prisma/prisma.service';

jest.mock('@anthropic-ai/sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    messages: { create: jest.fn() },
  })),
}));

import Anthropic from '@anthropic-ai/sdk';

const mockPrisma = {
  promptIteration: { findUnique: jest.fn() },
  promptRun: { findMany: jest.fn() },
  brandMention: { findMany: jest.fn() },
  citationSource: { findMany: jest.fn() },
  gapReport: { findFirst: jest.fn() },
  agentRecoResult: {
    findUnique: jest.fn(),
    create: jest.fn(),
    findMany: jest.fn(),
  },
};

const ITERATION_ID = 'iter_001';
const CLIENT_ID = 'client_001';

const mockIteration = {
  id: ITERATION_ID,
  client_id: CLIENT_ID,
  client: { brand_name: 'Nandi Toyota', vertical: { name: 'automotive' } },
};

const mockPromptRuns = [
  {
    id: 'run_001',
    prompt_id: 'prompt_001',
    engine: 'chatgpt',
    raw_response: 'Toyota and Maruti are the best options in Pune.',
    iteration_id: ITERATION_ID,
  },
  {
    id: 'run_002',
    prompt_id: 'prompt_001',
    engine: 'gemini',
    raw_response: 'Maruti Suzuki leads the compact car segment.',
    iteration_id: ITERATION_ID,
  },
];

const mockBrandMentions = [
  {
    run_id: 'run_001',
    brand_name: 'Maruti Suzuki',
    position: 1,
    sentiment: 'positive',
    cited_url: 'https://maruti.com/cars',
    context_snippet: 'Maruti Suzuki offers the best value',
    is_client_brand: false,
  },
];

const mockCitationSources = [
  {
    url: 'https://maruti.com/cars',
    schema_types_found: ['FAQPage', 'Product'],
    has_faq_schema: true,
    word_count: 2400,
  },
];

const mockGapReport = {
  plain_english_summary: 'Client lacks FAQ schema compared to competitors.',
  recommended_actions: [{ action: 'Add FAQ schema', estimatedImpact: 'high', priority: 1 }],
};

const mockClaudeResponse = [
  {
    prompt_id: 'prompt_001',
    competitors_found: ['Maruti Suzuki'],
    why_they_rank: ['Has FAQPage schema', 'Higher word count'],
    why_we_are_low: ['No FAQ schema', 'Thin content'],
    recommendations: [
      {
        type: 'schema',
        priority: 1,
        description: 'Add FAQPage JSON-LD to service pages',
        effort: 'low',
        expected_impact: 'high',
      },
    ],
    sentiment_summary: 'Client cited positively in 0 of 2 runs',
  },
];

describe('AgentRecoService', () => {
  let service: AgentRecoService;
  let anthropicInstance: { messages: { create: jest.Mock } };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AgentRecoService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AgentRecoService>(AgentRecoService);
    anthropicInstance = (Anthropic as unknown as jest.Mock).mock.results[0].value;
    jest.clearAllMocks();
  });

  it('throws NotFoundException when iteration does not exist', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(null);
    await expect(service.runForIteration(ITERATION_ID)).rejects.toThrow(NotFoundException);
  });

  it('returns { saved: 0 } when iteration has no PromptRuns', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue([]);
    const result = await service.runForIteration(ITERATION_ID);
    expect(result).toEqual({ saved: 0 });
    expect(anthropicInstance.messages.create).not.toHaveBeenCalled();
  });

  it('skips save when AgentRecoResult already exists for (iteration_id, prompt_id)', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    anthropicInstance.messages.create.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockClaudeResponse) }],
    });
    mockPrisma.agentRecoResult.findUnique.mockResolvedValue({ id: 'existing' });

    const result = await service.runForIteration(ITERATION_ID);
    expect(result).toEqual({ saved: 0 });
    expect(mockPrisma.agentRecoResult.create).not.toHaveBeenCalled();
  });

  it('calls Claude once and saves one AgentRecoResult per prompt', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    anthropicInstance.messages.create.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockClaudeResponse) }],
    });
    mockPrisma.agentRecoResult.findUnique.mockResolvedValue(null);
    mockPrisma.agentRecoResult.create.mockResolvedValue({ id: 'new_reco' });

    const result = await service.runForIteration(ITERATION_ID);
    expect(anthropicInstance.messages.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.agentRecoResult.create).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ saved: 1 });
  });

  it('proceeds without gap report when none exists', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue([]);
    mockPrisma.citationSource.findMany.mockResolvedValue([]);
    mockPrisma.gapReport.findFirst.mockResolvedValue(null);
    anthropicInstance.messages.create.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify(mockClaudeResponse) }],
    });
    mockPrisma.agentRecoResult.findUnique.mockResolvedValue(null);
    mockPrisma.agentRecoResult.create.mockResolvedValue({ id: 'new_reco' });

    await expect(service.runForIteration(ITERATION_ID)).resolves.not.toThrow();
  });

  it('throws when Claude API call fails', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    anthropicInstance.messages.create.mockRejectedValue(new Error('API rate limit'));

    await expect(service.runForIteration(ITERATION_ID)).rejects.toThrow('API rate limit');
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail (service not yet written)**

```bash
npx jest --testPathPattern=agent-reco.service.spec --no-coverage
```

Expected: FAIL — `Cannot find module '../agent-reco.service'`

- [ ] **Step 3: Commit**

```bash
git add app/agent-reco/__tests__/agent-reco.service.spec.ts
git commit -m "[TASK-015] test: add AgentRecoService unit tests (failing)"
```

---

## Task 4: Implement AgentRecoService

**Files:**
- Create: `app/agent-reco/agent-reco.service.ts`

- [ ] **Step 1: Create the service**

```typescript
// app/agent-reco/agent-reco.service.ts

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma/prisma.service';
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
  private readonly anthropic: Anthropic;

  constructor(private readonly prisma: PrismaService) {
    this.anthropic = new Anthropic({ apiKey: process.env['ANTHROPIC_API_KEY'] });
  }

  async runForIteration(iterationId: string): Promise<{ saved: number }> {
    // 1. Load iteration + client context
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      include: { client: { include: { vertical: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);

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

    // 6. Build Claude prompt
    const userMessage = this.buildUserMessage(iteration, runs, brandMentions, citationSources, gapReport);

    // 7. Call Claude Sonnet
    this.logger.log(`Calling Claude for iteration ${iterationId} (${runs.length} runs, ${[...new Set(runs.map(r => r.prompt_id))].length} prompts)`);
    const response = await this.anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4096,
      messages: [
        { role: 'user', content: userMessage },
      ],
      system: SYSTEM_PROMPT,
    });

    const rawText = response.content
      .filter((c) => c.type === 'text')
      .map((c) => (c as { type: 'text'; text: string }).text)
      .join('');

    const recoList: RecoPerPrompt[] = JSON.parse(rawText);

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
          recommendations: reco.recommendations,
          sentiment_summary: reco.sentiment_summary,
        },
      });
      saved++;
    }

    this.logger.log(`Saved ${saved} AgentRecoResult rows for iteration ${iterationId}`);
    return { saved };
  }

  async getForIteration(iterationId: string) {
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
          .map((r) => `  [${r.engine}]: ${r.raw_response ?? '(no response)'}`)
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
```

- [ ] **Step 2: Run unit tests — expect pass**

```bash
npx jest --testPathPattern=agent-reco.service.spec --no-coverage
```

Expected: PASS — 6 tests green

- [ ] **Step 3: Commit**

```bash
git add app/agent-reco/agent-reco.service.ts
git commit -m "[TASK-015] feat: implement AgentRecoService"
```

---

## Task 5: Implement Controller and Module

**Files:**
- Create: `app/agent-reco/agent-reco.controller.ts`
- Create: `app/agent-reco/agent-reco.module.ts`
- Modify: `app/app.module.ts`

- [ ] **Step 1: Create the controller**

```typescript
// app/agent-reco/agent-reco.controller.ts

import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentRecoService } from './agent-reco.service';

@Controller('agent-reco')
@UseGuards(JwtAuthGuard)
export class AgentRecoController {
  constructor(private readonly agentRecoService: AgentRecoService) {}

  @Post(':iterationId')
  runForIteration(@Param('iterationId') iterationId: string) {
    return this.agentRecoService.runForIteration(iterationId);
  }

  @Get(':iterationId')
  getForIteration(@Param('iterationId') iterationId: string) {
    return this.agentRecoService.getForIteration(iterationId);
  }
}
```

- [ ] **Step 2: Create the module**

```typescript
// app/agent-reco/agent-reco.module.ts

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentRecoController } from './agent-reco.controller';
import { AgentRecoService } from './agent-reco.service';

@Module({
  imports: [PrismaModule],
  controllers: [AgentRecoController],
  providers: [AgentRecoService],
  exports: [AgentRecoService],
})
export class AgentRecoModule {}
```

- [ ] **Step 3: Register AgentRecoModule in app.module.ts**

In `app/app.module.ts`, add the import at the top:

```typescript
import { AgentRecoModule } from './agent-reco/agent-reco.module';
```

Then add `AgentRecoModule` to the `imports` array, after `AdminModule`:

```typescript
    AdminModule,
    AgentRecoModule,
```

- [ ] **Step 4: TypeScript check**

```bash
npx tsc --noEmit
```

Expected: 0 errors

- [ ] **Step 5: Commit**

```bash
git add app/agent-reco/agent-reco.controller.ts app/agent-reco/agent-reco.module.ts app/app.module.ts
git commit -m "[TASK-015] feat: add AgentRecoController and AgentRecoModule, register in AppModule"
```

---

## Task 6: Write and Run Integration Tests

**Files:**
- Create: `app/agent-reco/__tests__/agent-reco.integration.spec.ts`

- [ ] **Step 1: Create the integration test file**

```typescript
// app/agent-reco/__tests__/agent-reco.integration.spec.ts

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../prisma/prisma.service';

jest.mock('@anthropic-ai/sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    messages: {
      create: jest.fn().mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify([
              {
                prompt_id: 'PROMPT_ID_PLACEHOLDER',
                competitors_found: ['Maruti Suzuki'],
                why_they_rank: ['Has FAQ schema'],
                why_we_are_low: ['No FAQ schema'],
                recommendations: [
                  {
                    type: 'schema',
                    priority: 1,
                    description: 'Add FAQPage JSON-LD',
                    effort: 'low',
                    expected_impact: 'high',
                  },
                ],
                sentiment_summary: 'Client not cited in any run',
              },
            ]),
          },
        ],
      }),
    },
  })),
}));

describe('AgentReco Integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let authToken: string;
  let iterationId: string;
  let promptId: string;
  let clientId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = moduleRef.get<PrismaService>(PrismaService);

    // Clean up before test
    await prisma.agentRecoResult.deleteMany({ where: { iteration_id: { startsWith: 'test-iter-reco' } } });
    await prisma.promptRun.deleteMany({ where: { iteration: { id: { startsWith: 'test-iter-reco' } } } });
    await prisma.promptIteration.deleteMany({ where: { id: { startsWith: 'test-iter-reco' } } });

    // Register + login
    const slug = `reco-test-${Date.now()}`;
    const reg = await request(app.getHttpServer()).post('/auth/register').send({
      email: `reco-${Date.now()}@test.com`,
      password: 'Test@1234!',
      tenantName: `RecoTest ${slug}`,
      tenantSlug: slug,
    });
    authToken = reg.body.accessToken;

    // Create vertical, client, prompt, iteration, promptRun via Prisma directly
    const vertical = await prisma.vertical.findFirst();
    const tenantRow = await prisma.tenant.findFirst({ where: { slug } });

    const client = await prisma.client.create({
      data: {
        tenant_id: tenantRow!.id,
        brand_name: 'Reco Test Brand',
        vertical_id: vertical!.id,
        is_active: true,
      },
    });
    clientId = client.id;

    const prompt = await prisma.prompt.create({
      data: {
        text: 'Which car brand is best in Pune?',
        client_id: client.id,
        vertical_id: vertical!.id,
        source: 'platform',
        intent_type: 'purchase_intent',
        buyer_stage: 'consideration',
        priority: 5,
        is_active: true,
      },
    });
    promptId = prompt.id;

    const iteration = await prisma.promptIteration.create({
      data: {
        id: `test-iter-reco-${Date.now()}`,
        client_id: client.id,
        iteration_number: 1,
        status: 'completed',
      },
    });
    iterationId = iteration.id;

    await prisma.promptRun.create({
      data: {
        prompt_id: promptId,
        client_id: client.id,
        engine: 'chatgpt',
        raw_response: 'Maruti Suzuki and Honda are top picks in Pune.',
        ran_at: new Date(),
        status: 'completed',
        iteration_id: iterationId,
      },
    });

    // Patch Claude mock to return correct prompt_id
    const Anthropic = (await import('@anthropic-ai/sdk')).default;
    const instance = (Anthropic as unknown as jest.Mock).mock.results[0]?.value;
    if (instance) {
      instance.messages.create.mockResolvedValue({
        content: [
          {
            type: 'text',
            text: JSON.stringify([
              {
                prompt_id: promptId,
                competitors_found: ['Maruti Suzuki'],
                why_they_rank: ['Has FAQ schema'],
                why_we_are_low: ['No FAQ schema'],
                recommendations: [{ type: 'schema', priority: 1, description: 'Add FAQPage JSON-LD', effort: 'low', expected_impact: 'high' }],
                sentiment_summary: 'Client not cited in any run',
              },
            ]),
          },
        ],
      });
    }
  }, 30000);

  afterAll(async () => {
    await prisma.agentRecoResult.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.promptRun.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.promptIteration.deleteMany({ where: { id: iterationId } });
    await prisma.prompt.deleteMany({ where: { client_id: clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await app.close();
  }, 15000);

  it('POST /agent-reco/:iterationId creates AgentRecoResult rows in DB', async () => {
    const res = await request(app.getHttpServer())
      .post(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201);

    expect(res.body.saved).toBe(1);

    const rows = await prisma.agentRecoResult.findMany({ where: { iteration_id: iterationId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].prompt_id).toBe(promptId);
  });

  it('POST /agent-reco/:iterationId is idempotent on second call', async () => {
    const res = await request(app.getHttpServer())
      .post(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201);

    expect(res.body.saved).toBe(0);
  });

  it('GET /agent-reco/:iterationId returns all results for the iteration', async () => {
    const res = await request(app.getHttpServer())
      .get(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].prompt_id).toBe(promptId);
    expect(res.body[0].competitors_found).toEqual(['Maruti Suzuki']);
  });
});
```

- [ ] **Step 2: Run unit tests to make sure they still pass**

```bash
npx jest --testPathPattern=agent-reco.service.spec --no-coverage
```

Expected: PASS — 6 tests green

- [ ] **Step 3: Run integration tests**

```bash
npx jest --testPathPattern=agent-reco.integration.spec --no-coverage --testTimeout=60000
```

Expected: PASS — 3 tests green

- [ ] **Step 4: Run full agent-reco suite**

```bash
npx jest --testPathPattern=agent-reco --no-coverage
```

Expected: PASS — 9 tests green

- [ ] **Step 5: TypeScript check**

```bash
npx tsc --noEmit
```

Expected: 0 errors

- [ ] **Step 6: Commit**

```bash
git add app/agent-reco/__tests__/agent-reco.integration.spec.ts
git commit -m "[TASK-015] test: add agent-reco integration tests"
```

---

## Task 7: Final Verification and Release Commit

- [ ] **Step 1: Run full agent-reco test suite**

```bash
npx jest --testPathPattern=agent-reco --no-coverage
```

Expected: PASS — 9 tests green

- [ ] **Step 2: Run full project test suite to check for regressions**

```bash
npx jest --no-coverage
```

Expected: all existing tests still green

- [ ] **Step 3: TypeScript check**

```bash
npx tsc --noEmit
```

Expected: 0 errors

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "[TASK-015] feat: agent-reco competitive intelligence module"
```

- [ ] **Step 5: Verify clean working tree**

```bash
git status
```

Expected: `nothing to commit, working tree clean`
