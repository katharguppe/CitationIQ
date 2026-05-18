# Recommendations Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the existing `/dashboard/[clientId]/report` page with a full tabbed Recommendations page (Insights | Actions | To-Dos | History) driven by the 75 prompt-run answers already stored in DB.

**Architecture:** Extend `AgentReportService` to return richer data (per-prompt breakdown, iteration history, keywords, why_we_are_low). Add dismiss endpoint on agent-implementor. Fix `sample_content` population in agent-actor. Rebuild the frontend report page as a 4-tab client component reusing existing `TodoCard`.

**Tech Stack:** NestJS, Prisma, TypeScript, Next.js 14 App Router, shadcn/ui, Tailwind, SWR

---

## File Map

### Backend — Modified
- `app/agent-report/agent-report.service.ts` — extend `getReport()`, add `getForIteration()`
- `app/agent-report/agent-report.controller.ts` — add `?iterationId` query param
- `app/agent-actor/agent-actor.service.ts` — populate `sample_content` for social todos
- `app/agent-implementor/agent-implementor.service.ts` — add `dismiss()` method
- `app/agent-implementor/agent-implementor.controller.ts` — add `PATCH /tasks/:id/dismiss`

### Frontend — Modified
- `frontend/lib/types.ts` — extend `AgentReport`, add `PerPromptReco`, `IterationHistoryRow`
- `frontend/app/api/agent-report/[clientId]/route.ts` — forward `?iterationId` query param
- `frontend/app/dashboard/[clientId]/report/page.tsx` — pass clientId to client component
- `frontend/app/dashboard/[clientId]/report/ReportClient.tsx` — full rebuild, 4 tabs

### Frontend — New
- `frontend/components/report/InsightsTab.tsx`
- `frontend/components/report/ActionsTab.tsx`
- `frontend/components/report/HistoryTab.tsx`

---

## Task 1: Extend AgentReportService — richer response

**Files:**
- Modify: `app/agent-report/agent-report.service.ts`

- [ ] **Step 1: Write failing unit test**

Add to `app/agent-report/__tests__/agent-report.service.spec.ts` (create file if missing):

```typescript
import { Test } from '@nestjs/testing';
import { AgentReportService } from '../agent-report.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AgentReportService - extended fields', () => {
  let service: AgentReportService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrisma = {
      promptIteration: { findFirst: jest.fn(), findMany: jest.fn() },
      promptRun: { findMany: jest.fn() },
      brandMention: { findMany: jest.fn() },
      citationSource: { findMany: jest.fn() },
      agentRecoResult: { findMany: jest.fn() },
      agentTask: { findMany: jest.fn() },
      userTodo: { findMany: jest.fn() },
      client: { findUnique: jest.fn() },
      prompt: { findUnique: jest.fn() },
    };
    const module = await Test.createTestingModule({
      providers: [
        AgentReportService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(AgentReportService);
    prisma = module.get(PrismaService) as jest.Mocked<PrismaService>;
  });

  it('getReport returns why_we_are_low deduplicated', async () => {
    prisma.promptIteration.findFirst.mockResolvedValue({
      id: 'iter1', iteration_number: 1, started_at: new Date(), status: 'completed',
      client: { tenant_id: 'tenant1' },
    } as any);
    prisma.promptRun.findMany.mockResolvedValue([]);
    prisma.brandMention.findMany.mockResolvedValue([]);
    prisma.citationSource.findMany.mockResolvedValue([]);
    prisma.agentRecoResult.findMany.mockResolvedValue([
      { why_they_rank: ['Has FAQ schema'], why_we_are_low: ['Thin content'], competitors_found: ['Zoho'], recommendations: [], sentiment_summary: '', prompt_id: 'p1' },
      { why_they_rank: ['Has FAQ schema'], why_we_are_low: ['Thin content'], competitors_found: ['Zoho'], recommendations: [], sentiment_summary: '', prompt_id: 'p2' },
    ] as any);
    prisma.agentTask.findMany.mockResolvedValue([]);
    prisma.userTodo.findMany.mockResolvedValue([]);
    prisma.client.findUnique.mockResolvedValue({ brand_name: 'MyBrand' } as any);
    prisma.promptIteration.findMany.mockResolvedValue([]);
    prisma.prompt.findUnique.mockResolvedValue({ text: 'test prompt' } as any);

    const report = await service.getReport('client1', { userId: 'u1', tenantId: 'tenant1', role: 'tenant_admin' } as any);

    expect(report.why_we_are_low).toEqual(['Thin content']);          // deduplicated
    expect(report.competitors_found).toEqual(['Zoho']);               // deduplicated
    expect(report.per_prompt).toHaveLength(2);
    expect(report.per_prompt[0].prompt_text).toBe('test prompt');
    expect(report.iteration_history).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
cd D:/staging/aeo-suite
npx jest app/agent-report/__tests__/agent-report.service.spec.ts --no-coverage 2>&1 | tail -20
```

Expected: FAIL — `why_we_are_low` not in response shape.

- [ ] **Step 3: Replace `app/agent-report/agent-report.service.ts`**

```typescript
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
  why_we_are_low:       string[];
  keywords:             string[];
  competitors_found:    string[];
  per_prompt:           PerPromptReco[];
  iteration_history:    IterationHistoryRow[];
  agent_tasks: {
    id:      string;
    type:    string;
    status:  string;
    payload: unknown;
  }[];
  user_todos: {
    id:             string;
    iteration_id:   string;
    client_id:      string;
    priority:       number;
    category:       string;
    title:          string;
    action_text:    string;
    platform:       string | null;
    sample_content: string | null;
    is_done:        boolean;
    created_at:     Date;
  }[];
}

@Injectable()
export class AgentReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(clientId: string, user: RequestUser): Promise<AgentReportResponse> {
    const iteration = await this.prisma.promptIteration.findFirst({
      where:   { client_id: clientId },
      orderBy: { iteration_number: 'desc' },
      select:  { id: true, iteration_number: true, started_at: true, status: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`No iterations found for client ${clientId}`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.buildReport(clientId, iteration.id, iteration);
  }

  async getForIteration(clientId: string, iterationId: string, user: RequestUser): Promise<AgentReportResponse> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where:  { id: iterationId },
      select: { id: true, iteration_number: true, started_at: true, status: true, client_id: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (iteration.client_id !== clientId) throw new ForbiddenException('Iteration does not belong to this client');
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.buildReport(clientId, iterationId, iteration);
  }

  private async buildReport(
    clientId: string,
    iterationId: string,
    iteration: { id: string; iteration_number: number; started_at: Date; status: string },
  ): Promise<AgentReportResponse> {
    const [runs, client] = await Promise.all([
      this.prisma.promptRun.findMany({
        where:  { iteration_id: iterationId },
        select: { id: true, engine: true },
      }),
      this.prisma.client.findUnique({
        where:  { id: clientId },
        select: { brand_name: true },
      }),
    ]);

    const total_prompts = runs.length;
    const engines       = [...new Set(runs.map(r => r.engine))];
    const runIds        = runs.map(r => r.id);
    const clientBrand   = client?.brand_name ?? '';

    const mentions = await this.prisma.brandMention.findMany({
      where:  { run_id: { in: runIds } },
      select: { brand_name: true, cited_url: true },
    });

    const brandCount = new Map<string, number>();
    for (const m of mentions) {
      brandCount.set(m.brand_name, (brandCount.get(m.brand_name) ?? 0) + 1);
    }
    const your_citations = brandCount.get(clientBrand) ?? 0;
    const competitors = [...brandCount.entries()]
      .filter(([name]) => name !== clientBrand)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const citedUrls = [...new Set(mentions.map(m => m.cited_url).filter(Boolean))] as string[];
    const sources = citedUrls.length > 0
      ? await this.prisma.citationSource.findMany({
          where:  { url: { in: citedUrls } },
          select: { url: true, domain: true, domain_authority_score: true, has_faq_schema: true },
        })
      : [];

    const recoResults = await this.prisma.agentRecoResult.findMany({
      where:  { iteration_id: iterationId },
    });

    // Deduplicated cross-prompt aggregates
    const why_competitors_rank = [...new Set(recoResults.flatMap(r => r.why_they_rank as string[]))];
    const why_we_are_low       = [...new Set(recoResults.flatMap(r => r.why_we_are_low as string[]))];
    const competitors_found    = [...new Set(recoResults.flatMap(r => r.competitors_found as string[]))];

    // Keywords: extract from content_gap / content_generation recommendation descriptions
    const keywords = [...new Set(
      recoResults
        .flatMap(r => (r.recommendations as { type: string; description: string }[]))
        .filter(rec => rec.type === 'content_gap' || rec.type === 'content_generation')
        .map(rec => rec.description)
        .filter(Boolean)
        .slice(0, 20),
    )];

    // Per-prompt breakdown
    const per_prompt: PerPromptReco[] = await Promise.all(
      recoResults.map(async r => {
        const promptRow = await this.prisma.prompt.findUnique({
          where:  { id: r.prompt_id },
          select: { text: true },
        });
        const competitorsList = r.competitors_found as string[];
        return {
          prompt_id:         r.prompt_id,
          prompt_text:       promptRow?.text ?? r.prompt_id,
          competitors_found: competitorsList,
          why_they_rank:     r.why_they_rank     as string[],
          why_we_are_low:    r.why_we_are_low    as string[],
          sentiment_summary: r.sentiment_summary as string,
          top_competitor:    competitorsList[0]  ?? null,
        };
      }),
    );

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
        const iterMentions = iterRunIds.length > 0
          ? await this.prisma.brandMention.findMany({
              where:  { run_id: { in: iterRunIds } },
              select: { brand_name: true },
            })
          : [];
        const iterBrandCount = new Map<string, number>();
        for (const m of iterMentions) {
          iterBrandCount.set(m.brand_name, (iterBrandCount.get(m.brand_name) ?? 0) + 1);
        }
        const sorted = [...iterBrandCount.entries()]
          .filter(([name]) => name !== clientBrand)
          .sort((a, b) => b[1] - a[1]);
        return {
          id:               iter.id,
          iteration_number: iter.iteration_number,
          started_at:       iter.started_at,
          status:           iter.status,
          prompt_run_count: iterRuns.length,
          top_competitor:   sorted[0]?.[0] ?? null,
          your_citations:   iterBrandCount.get(clientBrand) ?? 0,
        };
      }),
    );

    const [agent_tasks, user_todos] = await Promise.all([
      this.prisma.agentTask.findMany({
        where:   { iteration_id: iterationId },
        select:  { id: true, type: true, status: true, payload: true },
        orderBy: { created_at: 'asc' },
      }),
      this.prisma.userTodo.findMany({
        where:   { client_id: clientId, iteration_id: iterationId, is_done: false },
        orderBy: [{ priority: 'asc' }, { created_at: 'desc' }],
      }),
    ]);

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
      why_we_are_low,
      keywords,
      competitors_found,
      per_prompt,
      iteration_history,
      agent_tasks,
      user_todos,
    };
  }
}
```

- [ ] **Step 4: Run test — expect PASS**

```bash
npx jest app/agent-report/__tests__/agent-report.service.spec.ts --no-coverage 2>&1 | tail -20
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/agent-report/
git commit -m "[TASK-020] feat: extend AgentReportService with per-prompt, history, keywords, why_we_are_low"
```

---

## Task 2: Add `?iterationId` to AgentReportController

**Files:**
- Modify: `app/agent-report/agent-report.controller.ts`

- [ ] **Step 1: Replace controller**

```typescript
import { Controller, Get, Param, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentReportService } from './agent-report.service';

@Controller('agent-report')
@UseGuards(JwtAuthGuard)
export class AgentReportController {
  constructor(private readonly service: AgentReportService) {}

  @Get('clients/:clientId')
  getReport(
    @Param('clientId') clientId: string,
    @Query('iterationId') iterationId: string | undefined,
    @Request() req: { user: RequestUser },
  ) {
    if (iterationId) {
      return this.service.getForIteration(clientId, iterationId, req.user);
    }
    return this.service.getReport(clientId, req.user);
  }
}
```

- [ ] **Step 2: Build check**

```bash
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i error | head -20
```

Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add app/agent-report/agent-report.controller.ts
git commit -m "[TASK-020] feat: support ?iterationId query param on agent-report endpoint"
```

---

## Task 3: Populate `sample_content` in AgentActorService

**Files:**
- Modify: `app/agent-actor/agent-actor.service.ts`

- [ ] **Step 1: Write failing test**

In `app/agent-actor/__tests__/agent-actor.service.spec.ts`, add:

```typescript
it('sets sample_content for social_media_post todos', async () => {
  // Setup: iteration exists
  prisma.promptIteration.findUnique.mockResolvedValue({ id: 'iter1', client_id: 'client1' } as any);
  prisma.agentTask.count.mockResolvedValue(0);
  prisma.userTodo.count.mockResolvedValue(0);
  prisma.agentRecoResult.findMany.mockResolvedValue([{
    id: 'reco1',
    prompt_id: 'p1',
    recommendations: [{ type: 'social_media_post', priority: 1, description: 'Post this on LinkedIn about your new payroll feature', effort: 'low', expected_impact: 'high' }],
  }] as any);
  prisma.agentTask.create.mockResolvedValue({} as any);
  prisma.userTodo.create.mockResolvedValue({} as any);

  await service.classifyIterationInternal('iter1');

  expect(prisma.userTodo.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        sample_content: 'Post this on LinkedIn about your new payroll feature',
      }),
    }),
  );
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
npx jest app/agent-actor/__tests__/agent-actor.service.spec.ts --no-coverage -t "sample_content" 2>&1 | tail -20
```

Expected: FAIL — `sample_content` is null.

- [ ] **Step 3: Fix `runClassification` in `app/agent-actor/agent-actor.service.ts`**

Find the `userTodo.create` call in `runClassification` and replace:

```typescript
// OLD:
await this.prisma.userTodo.create({
  data: {
    iteration_id:   iterationId,
    client_id:      clientId,
    priority:       reco.priority,
    category,
    title:          reco.description,
    action_text:    reco.description,
    platform,
    sample_content: null,
    is_done:        false,
  },
});

// NEW:
const SAMPLE_CONTENT_TYPES = ['social_media_post', 'social_post_draft'];
await this.prisma.userTodo.create({
  data: {
    iteration_id:   iterationId,
    client_id:      clientId,
    priority:       reco.priority,
    category,
    title:          reco.description,
    action_text:    reco.description,
    platform,
    sample_content: SAMPLE_CONTENT_TYPES.includes(reco.type) ? reco.description : null,
    is_done:        false,
  },
});
```

- [ ] **Step 4: Run test — expect PASS**

```bash
npx jest app/agent-actor/__tests__/agent-actor.service.spec.ts --no-coverage 2>&1 | tail -20
```

- [ ] **Step 5: Commit**

```bash
git add app/agent-actor/agent-actor.service.ts
git commit -m "[TASK-020] fix: populate sample_content for social todo types in agent-actor"
```

---

## Task 4: Add dismiss endpoint to AgentImplementor

**Files:**
- Modify: `app/agent-implementor/agent-implementor.service.ts`
- Modify: `app/agent-implementor/agent-implementor.controller.ts`

- [ ] **Step 1: Write failing test**

In `app/agent-implementor/__tests__/agent-implementor.service.spec.ts`, add:

```typescript
it('dismiss sets status to dismissed', async () => {
  prisma.agentTask.findUnique.mockResolvedValue({
    id: 'task1', status: 'pending',
    iteration: { client: { tenant_id: 'tenant1' } },
  } as any);
  prisma.agentTask.update.mockResolvedValue({ id: 'task1', status: 'dismissed' } as any);

  const result = await service.dismiss('task1', { userId: 'u1', tenantId: 'tenant1', role: 'tenant_admin' } as any);

  expect(prisma.agentTask.update).toHaveBeenCalledWith({
    where: { id: 'task1' },
    data:  { status: 'dismissed' },
  });
  expect(result.status).toBe('dismissed');
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
npx jest app/agent-implementor/__tests__/agent-implementor.service.spec.ts --no-coverage -t "dismiss" 2>&1 | tail -20
```

Expected: FAIL — `dismiss` method does not exist.

- [ ] **Step 3: Add `dismiss()` method to `app/agent-implementor/agent-implementor.service.ts`**

Add after the `approve()` method:

```typescript
async dismiss(taskId: string, user: RequestUser) {
  const task = await this.prisma.agentTask.findUnique({
    where: { id: taskId },
    include: { iteration: { include: { client: { select: { tenant_id: true } } } } },
  });
  if (!task) throw new NotFoundException(`AgentTask ${taskId} not found`);
  if (user.role !== 'super_admin' && task.iteration.client.tenant_id !== user.tenantId) {
    throw new ForbiddenException('Access denied');
  }
  if (task.status !== 'pending') {
    throw new BadRequestException(
      `AgentTask ${taskId} is "${task.status}" — only pending tasks can be dismissed`,
    );
  }
  return this.prisma.agentTask.update({
    where: { id: taskId },
    data:  { status: 'dismissed' },
  });
}
```

- [ ] **Step 4: Add dismiss route to `app/agent-implementor/agent-implementor.controller.ts`**

Add `Patch` to the imports and add endpoint:

```typescript
import { BadRequestException, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';

// Inside class, after approve():
@Patch('tasks/:taskId/dismiss')
dismiss(
  @Param('taskId') taskId: string,
  @Request() req: { user: RequestUser },
) {
  return this.service.dismiss(taskId, req.user);
}
```

- [ ] **Step 5: Run test — expect PASS**

```bash
npx jest app/agent-implementor/__tests__/agent-implementor.service.spec.ts --no-coverage 2>&1 | tail -20
```

- [ ] **Step 6: Build check**

```bash
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i error | head -20
```

Expected: 0 errors

- [ ] **Step 7: Commit**

```bash
git add app/agent-implementor/
git commit -m "[TASK-020] feat: add dismiss endpoint for agent tasks"
```

---

## Task 5: Extend frontend types

**Files:**
- Modify: `frontend/lib/types.ts`

- [ ] **Step 1: Add new types to `frontend/lib/types.ts`**

Find the `AgentReport` interface and replace it and all related interfaces with:

```typescript
// ── Agent Report ──────────────────────────────────────────────────────────────

export interface AgentReportIteration {
  id:               string;
  iteration_number: number;
  started_at:       string;
  status:           string;
}

export interface AgentReportSummary {
  total_prompts:  number;
  your_citations: number;
  competitors:    { name: string; count: number }[];
  engines:        string[];
}

export interface AgentReportSource {
  url:                    string;
  domain:                 string;
  domain_authority_score: number | null;
  has_faq_schema:         boolean;
}

export interface AgentReportTask {
  id:      string;
  type:    string;
  status:  string;
  payload: Record<string, unknown>;
}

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
  started_at:       string;
  status:           string;
  prompt_run_count: number;
  top_competitor:   string | null;
  your_citations:   number;
}

export interface AgentReport {
  iteration:            AgentReportIteration;
  summary:              AgentReportSummary;
  sources:              AgentReportSource[];
  why_competitors_rank: string[];
  why_we_are_low:       string[];
  keywords:             string[];
  competitors_found:    string[];
  per_prompt:           PerPromptReco[];
  iteration_history:    IterationHistoryRow[];
  agent_tasks:          AgentReportTask[];
  user_todos:           UserTodo[];
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -20
```

Expected: 0 errors (or only pre-existing errors unrelated to types.ts)

- [ ] **Step 3: Commit**

```bash
git add frontend/lib/types.ts
git commit -m "[TASK-020] feat: extend AgentReport frontend types with per_prompt, history, keywords"
```

---

## Task 6: Update frontend API route to forward `?iterationId`

**Files:**
- Modify: `frontend/app/api/agent-report/[clientId]/route.ts`

- [ ] **Step 1: Replace route handler**

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function GET(
  request: NextRequest,
  { params }: { params: { clientId: string } },
) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const iterationId = request.nextUrl.searchParams.get('iterationId');
  const qs = iterationId ? `?iterationId=${encodeURIComponent(iterationId)}` : '';

  let res: Response;
  try {
    res = await fetch(`${API_URL}/agent-report/clients/${params.clientId}${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache:   'no-store',
    });
  } catch {
    return NextResponse.json({ error: 'API unreachable' }, { status: 502 });
  }

  if (!res.ok) return NextResponse.json({ error: 'API error' }, { status: res.status });
  return NextResponse.json(await res.json());
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

- [ ] **Step 3: Commit**

```bash
git add frontend/app/api/agent-report/
git commit -m "[TASK-020] feat: forward iterationId query param in agent-report API route"
```

---

## Task 7: Build InsightsTab component

**Files:**
- Create: `frontend/components/report/InsightsTab.tsx`

- [ ] **Step 1: Create `frontend/components/report/InsightsTab.tsx`**

```typescript
'use client';

import { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, TrendingDown, TrendingUp } from 'lucide-react';
import type { AgentReport, PerPromptReco } from '@/lib/types';

interface Props {
  report: AgentReport;
}

function ExpandablePromptRow({ row }: { row: PerPromptReco }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-slate-800 truncate">{row.prompt_text}</span>
          {row.top_competitor && (
            <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700">
              {row.top_competitor} on top
            </span>
          )}
        </div>
        {open ? <ChevronUp size={14} className="text-slate-400 shrink-0" /> : <ChevronDown size={14} className="text-slate-400 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-slate-100 pt-3 space-y-3">
          {row.why_they_rank.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-red-600 mb-1">Why competitors rank</p>
              <ul className="space-y-1">
                {row.why_they_rank.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                    <TrendingUp size={11} className="text-red-400 shrink-0 mt-0.5" />{r}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {row.why_we_are_low.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-amber-600 mb-1">Why you are not cited</p>
              <ul className="space-y-1">
                {row.why_we_are_low.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                    <TrendingDown size={11} className="text-amber-400 shrink-0 mt-0.5" />{r}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {row.competitors_found.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">Competitors cited</p>
              <div className="flex flex-wrap gap-1">
                {row.competitors_found.map(c => (
                  <span key={c} className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{c}</span>
                ))}
              </div>
            </div>
          )}
          {row.sentiment_summary && (
            <p className="text-xs text-slate-500 italic">{row.sentiment_summary}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function InsightsTab({ report }: Props) {
  const { why_competitors_rank, why_we_are_low, keywords, competitors_found, per_prompt } = report;

  return (
    <div className="space-y-6">

      {/* Top two cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-red-200 rounded-lg p-4 bg-red-50">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp size={15} className="text-red-600" />
            <h3 className="text-sm font-semibold text-red-700">Why They Rank Top</h3>
          </div>
          {why_competitors_rank.length === 0 ? (
            <p className="text-xs text-red-400">No data yet</p>
          ) : (
            <ul className="space-y-2">
              {why_competitors_rank.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle size={11} className="shrink-0 mt-0.5 text-red-500" />{r}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border border-amber-200 rounded-lg p-4 bg-amber-50">
          <div className="flex items-center gap-2 mb-3">
            <TrendingDown size={15} className="text-amber-600" />
            <h3 className="text-sm font-semibold text-amber-700">Why You Are Not Cited</h3>
          </div>
          {why_we_are_low.length === 0 ? (
            <p className="text-xs text-amber-400">No data yet</p>
          ) : (
            <ul className="space-y-2">
              {why_we_are_low.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-amber-800">
                  <AlertCircle size={11} className="shrink-0 mt-0.5 text-amber-500" />{r}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Keywords + Competitors row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Keywords to Target</h3>
          {keywords.length === 0 ? (
            <p className="text-xs text-slate-400">None identified yet</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {keywords.map((k, i) => (
                <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">{k}</span>
              ))}
            </div>
          )}
        </div>
        <div>
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Competitors Found</h3>
          {competitors_found.length === 0 ? (
            <p className="text-xs text-slate-400">None found</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {competitors_found.map((c, i) => (
                <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-medium">{c}</span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Per-prompt breakdown */}
      <div>
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">
          Per-Prompt Breakdown <span className="text-slate-400 font-normal">({per_prompt.length})</span>
        </h3>
        {per_prompt.length === 0 ? (
          <p className="text-xs text-slate-400">Run the agent to see per-prompt analysis</p>
        ) : (
          <div className="space-y-2">
            {per_prompt.map(row => (
              <ExpandablePromptRow key={row.prompt_id} row={row} />
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

- [ ] **Step 3: Commit**

```bash
git add frontend/components/report/InsightsTab.tsx
git commit -m "[TASK-020] feat: InsightsTab component — why-they-rank, why-low, keywords, per-prompt"
```

---

## Task 8: Build ActionsTab component

**Files:**
- Create: `frontend/components/report/ActionsTab.tsx`

- [ ] **Step 1: Create `frontend/components/report/ActionsTab.tsx`**

```typescript
'use client';

import { useState } from 'react';
import { CheckCircle2, FileText, Code2, MessageSquare, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgentReportTask } from '@/lib/types';

const TYPE_LABEL: Record<string, string> = {
  content_generation: 'Generate FAQ / content page',
  schema_update:      'Add schema markup to site',
  social_post_draft:  'Draft social post',
};

const TYPE_ICON: Record<string, React.ReactNode> = {
  content_generation: <FileText size={14} className="text-blue-500" />,
  schema_update:      <Code2 size={14} className="text-purple-500" />,
  social_post_draft:  <MessageSquare size={14} className="text-green-500" />,
};

const STATUS_COLOR: Record<string, string> = {
  pending:   'bg-amber-50 text-amber-700',
  running:   'bg-blue-50 text-blue-700',
  done:      'bg-emerald-50 text-emerald-700',
  failed:    'bg-red-50 text-red-700',
  dismissed: 'bg-slate-100 text-slate-400',
};

const IMPACT_COLOR: Record<string, string> = {
  high:   'bg-red-50 text-red-700',
  medium: 'bg-amber-50 text-amber-700',
  low:    'bg-slate-100 text-slate-600',
};

interface Props {
  tasks: AgentReportTask[];
  onTaskUpdate: (taskId: string, status: string) => void;
}

export default function ActionsTab({ tasks, onTaskUpdate }: Props) {
  const [loading, setLoading] = useState<string | null>(null);

  async function handleApprove(taskId: string) {
    setLoading(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/approve`, { method: 'POST' });
      if (r.ok) onTaskUpdate(taskId, 'running');
      else window.alert('Failed to approve. Please try again.');
    } finally {
      setLoading(null);
    }
  }

  async function handleDismiss(taskId: string) {
    setLoading(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/dismiss`, { method: 'PATCH' });
      if (r.ok) onTaskUpdate(taskId, 'dismissed');
      else window.alert('Failed to dismiss. Please try again.');
    } finally {
      setLoading(null);
    }
  }

  const visible = tasks.filter(t => t.status !== 'dismissed');

  if (visible.length === 0) {
    return (
      <div className="flex items-center gap-2 py-12 justify-center text-slate-400 text-sm">
        <CheckCircle2 size={16} className="text-slate-300" />
        No automatic actions pending
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        These tasks can be executed automatically by the agent — review each one and click Approve to run it.
      </p>
      {visible.map(task => {
        const payload = task.payload as Record<string, unknown>;
        const impact  = (payload.expected_impact as string) ?? 'medium';
        const effort  = (payload.effort as string) ?? 'medium';
        const desc    = (payload.description as string) ?? TYPE_LABEL[task.type] ?? task.type;

        return (
          <div key={task.id} className="border border-slate-200 rounded-lg p-4 bg-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <span className="mt-0.5 shrink-0">{TYPE_ICON[task.type] ?? <FileText size={14} className="text-slate-400" />}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 leading-snug">{desc}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{TYPE_LABEL[task.type] ?? task.type}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={cn('text-xs px-2 py-0.5 rounded-full', IMPACT_COLOR[impact])}>
                      Impact: {impact}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      Effort: {effort}
                    </span>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full', STATUS_COLOR[task.status])}>
                      {task.status}
                    </span>
                  </div>
                </div>
              </div>
              {task.status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    disabled={loading === task.id}
                    onClick={() => handleApprove(task.id)}
                    className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    {loading === task.id
                      ? <><Loader2 size={11} className="animate-spin" /> Running…</>
                      : <><CheckCircle2 size={11} /> Approve & Run</>}
                  </button>
                  <button
                    disabled={loading === task.id}
                    onClick={() => handleDismiss(task.id)}
                    className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                    title="Dismiss"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Check frontend API route for dismiss exists**

```bash
ls D:/staging/aeo-suite/frontend/app/api/agent-implementor/
```

If `tasks/[taskId]/dismiss/route.ts` does not exist, create it:

```typescript
// frontend/app/api/agent-implementor/tasks/[taskId]/dismiss/route.ts
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function PATCH(
  _req: Request,
  { params }: { params: { taskId: string } },
) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const res = await fetch(`${API_URL}/agent-implementor/tasks/${params.taskId}/dismiss`, {
    method:  'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);

  if (!res || !res.ok) return NextResponse.json({ error: 'Failed' }, { status: res?.status ?? 502 });
  return NextResponse.json(await res.json());
}
```

- [ ] **Step 3: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

- [ ] **Step 4: Commit**

```bash
git add frontend/components/report/ActionsTab.tsx frontend/app/api/agent-implementor/
git commit -m "[TASK-020] feat: ActionsTab component with approve/dismiss per agent task"
```

---

## Task 9: Build HistoryTab component

**Files:**
- Create: `frontend/components/report/HistoryTab.tsx`

- [ ] **Step 1: Create `frontend/components/report/HistoryTab.tsx`**

```typescript
'use client';

import { cn } from '@/lib/utils';
import type { IterationHistoryRow } from '@/lib/types';

const STATUS_COLOR: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-700',
  running:   'bg-blue-50 text-blue-700',
  failed:    'bg-red-50 text-red-700',
};

interface Props {
  history:           IterationHistoryRow[];
  activeIterationId: string;
  onSelect:          (iterationId: string) => void;
}

export default function HistoryTab({ history, activeIterationId, onSelect }: Props) {
  if (history.length === 0) {
    return (
      <p className="text-sm text-slate-400 py-12 text-center">No past runs yet</p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500 mb-3">Click a row to load that run&apos;s insights.</p>
      <div className="border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-2.5">Run</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-2.5">Date</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-2.5">Status</th>
              <th className="text-right text-xs font-medium text-slate-500 px-4 py-2.5">Prompts</th>
              <th className="text-left text-xs font-medium text-slate-500 px-4 py-2.5">Top Competitor</th>
              <th className="text-right text-xs font-medium text-slate-500 px-4 py-2.5">Your Citations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.map(row => (
              <tr
                key={row.id}
                onClick={() => onSelect(row.id)}
                className={cn(
                  'cursor-pointer hover:bg-slate-50 transition-colors',
                  row.id === activeIterationId && 'bg-blue-50',
                )}
              >
                <td className="px-4 py-2.5 text-sm font-medium text-slate-800">#{row.iteration_number}</td>
                <td className="px-4 py-2.5 text-xs text-slate-500">
                  {new Date(row.started_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </td>
                <td className="px-4 py-2.5">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full', STATUS_COLOR[row.status] ?? 'bg-slate-100 text-slate-500')}>
                    {row.status}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600 text-right">{row.prompt_run_count}</td>
                <td className="px-4 py-2.5 text-xs text-slate-600">{row.top_competitor ?? '—'}</td>
                <td className="px-4 py-2.5 text-xs font-medium text-blue-600 text-right">{row.your_citations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

- [ ] **Step 3: Commit**

```bash
git add frontend/components/report/HistoryTab.tsx
git commit -m "[TASK-020] feat: HistoryTab component — past iterations table with click-to-load"
```

---

## Task 10: Rebuild ReportClient with 4-tab layout

**Files:**
- Modify: `frontend/app/dashboard/[clientId]/report/ReportClient.tsx`

- [ ] **Step 1: Replace `ReportClient.tsx` entirely**

```typescript
'use client';

import { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import InsightsTab from '@/components/report/InsightsTab';
import ActionsTab  from '@/components/report/ActionsTab';
import HistoryTab  from '@/components/report/HistoryTab';
import TodoCard    from '@/components/todos/TodoCard';
import type { AgentReport, AgentReportTask, UserTodo } from '@/lib/types';

type Tab = 'insights' | 'actions' | 'todos' | 'history';

const TABS: { id: Tab; label: string }[] = [
  { id: 'insights', label: 'Insights'  },
  { id: 'actions',  label: 'Actions'   },
  { id: 'todos',    label: 'To-Dos'    },
  { id: 'history',  label: 'History'   },
];

interface Props {
  report:   AgentReport;
  clientId: string;
}

export default function ReportClient({ report: initial, clientId }: Props) {
  const [report,   setReport]   = useState<AgentReport>(initial);
  const [tab,      setTab]      = useState<Tab>('insights');
  const [loading,  setLoading]  = useState(false);

  const runDate = new Date(report.iteration.started_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  async function loadIteration(iterationId: string) {
    setLoading(true);
    try {
      const res = await fetch(`/api/agent-report/${clientId}?iterationId=${encodeURIComponent(iterationId)}`, { cache: 'no-store' });
      if (res.ok) setReport(await res.json());
    } finally {
      setLoading(false);
    }
  }

  const handleTaskUpdate = useCallback((taskId: string, status: string) => {
    setReport(prev => ({
      ...prev,
      agent_tasks: prev.agent_tasks.map(t => t.id === taskId ? { ...t, status } : t),
    }));
  }, []);

  const handleTodoDone = useCallback((id: string) => {
    setReport(prev => ({
      ...prev,
      user_todos: prev.user_todos.filter(t => t.id !== id),
    }));
  }, []);

  const pendingActions = report.agent_tasks.filter(t => t.status === 'pending').length;
  const pendingTodos   = report.user_todos.length;

  return (
    <div className="space-y-4">

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-slate-700">
            Iteration #{report.iteration.iteration_number}
          </span>
          <span className="text-xs text-slate-400">
            {report.iteration.status === 'completed' ? `Completed ${runDate}` : report.iteration.status}
          </span>
          {loading && <span className="text-xs text-blue-500">Loading…</span>}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>{report.summary.total_prompts} runs</span>
          <span>·</span>
          <span>{report.summary.engines.join(', ')}</span>
          <span>·</span>
          <span className="text-blue-600 font-medium">Your citations: {report.summary.your_citations}</span>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-0">
          {TABS.map(t => {
            const badge = t.id === 'actions' ? pendingActions : t.id === 'todos' ? pendingTodos : 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'px-4 py-2.5 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5',
                  tab === t.id
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300',
                )}
              >
                {t.label}
                {badge > 0 && (
                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 leading-none">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Tab panels ── */}
      <div className="min-h-[300px]">
        {tab === 'insights' && <InsightsTab report={report} />}

        {tab === 'actions' && (
          <ActionsTab tasks={report.agent_tasks} onTaskUpdate={handleTaskUpdate} />
        )}

        {tab === 'todos' && (
          report.user_todos.length === 0 ? (
            <p className="text-sm text-slate-400 py-12 text-center">No manual actions for this run</p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">Things only you can do — the agent has given you the content, just action it.</p>
              {report.user_todos.map(todo => (
                <TodoCard key={todo.id} todo={todo} onDone={handleTodoDone} />
              ))}
            </div>
          )
        )}

        {tab === 'history' && (
          <HistoryTab
            history={report.iteration_history}
            activeIterationId={report.iteration.id}
            onSelect={loadIteration}
          />
        )}
      </div>

    </div>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add frontend/app/dashboard/\[clientId\]/report/ReportClient.tsx
git commit -m "[TASK-020] feat: rebuild ReportClient with 4-tab layout (Insights/Actions/To-Dos/History)"
```

---

## Task 11: Update report page.tsx to pass clientId

**Files:**
- Modify: `frontend/app/dashboard/[clientId]/report/page.tsx`

- [ ] **Step 1: Replace page.tsx**

```typescript
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { AgentReport } from '@/lib/types';
import ReportClient from './ReportClient';
import RunAgentButton from './RunAgentButton';

export default async function ReportPage({ params }: { params: { clientId: string } }) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) redirect('/login');

  let report: AgentReport | null = null;
  try {
    report = await apiFetch<AgentReport>(
      `/agent-report/clients/${params.clientId}`,
      token,
    );
  } catch {
    // no iterations yet — show empty state
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Recommendations</h1>
          <p className="text-sm text-slate-500 mt-1">
            Why competitors are cited, why you are not, and exactly what to do about it
          </p>
        </div>
        <RunAgentButton clientId={params.clientId} />
      </div>

      {report === null ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-3">
          <p className="text-sm">No agent runs yet</p>
          <p className="text-xs">Click &ldquo;Run Agent&rdquo; to generate your first recommendations report</p>
        </div>
      ) : (
        <ReportClient report={report} clientId={params.clientId} />
      )}
    </div>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd D:/staging/aeo-suite/frontend && npx tsc --noEmit 2>&1 | grep -i error | head -10
```

Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add frontend/app/dashboard/\[clientId\]/report/page.tsx
git commit -m "[TASK-020] feat: update report page — pass clientId, rename to Recommendations"
```

---

## Task 12: Run full test suite + final verification

- [ ] **Step 1: Run all backend tests**

```bash
cd D:/staging/aeo-suite && npx jest --no-coverage 2>&1 | tail -30
```

Expected: all suites pass, no regressions

- [ ] **Step 2: TypeScript build check**

```bash
npx tsc --noEmit -p tsconfig.json 2>&1 | grep -i error | head -20
cd frontend && npx tsc --noEmit 2>&1 | grep -i error | head -20
```

Expected: 0 errors in both

- [ ] **Step 3: Verify sidebar nav label (rename "Agent Report" → "Recommendations" if needed)**

```bash
grep -rn "Agent Report\|agent-report\|report" D:/staging/aeo-suite/frontend/components/layout/ --include="*.tsx" | grep -i "label\|text\|href"
```

If the sidebar shows "Agent Report" as the link label, update it to "Recommendations".

- [ ] **Step 4: Final commit**

```bash
cd D:/staging/aeo-suite
git add -A
git commit -m "[TASK-020] feat: Recommendations page complete — tabbed insights/actions/todos/history"
```

---

## Self-Review Checklist

- [x] **Spec coverage:** All spec sections mapped — Insights tab (per-prompt, why-rank, why-low, keywords, competitors), Actions tab (approve/dismiss), To-Dos tab (TodoCard reuse, sample_content fix), History tab (click-to-load), auto vs manual split documented
- [x] **Placeholder scan:** No TBDs — all code blocks complete
- [x] **Type consistency:** `AgentReport` extended in Task 5, used in Tasks 7-11. `PerPromptReco` defined in Task 5, used in Task 7. `IterationHistoryRow` defined in Task 5, used in Task 9. `onTaskUpdate(taskId, status)` defined in Task 8, wired in Task 10. All match.
- [x] **Backend method names:** `getReport()` / `getForIteration()` / `buildReport()` consistent across Tasks 1-2
- [x] **Dismiss status string** — `AgentTask.status` is plain `String` in schema (not enum), so `'dismissed'` works without migration
