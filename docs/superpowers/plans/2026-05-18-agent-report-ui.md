# TASK-019 Agent Report UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `/dashboard/[clientId]/report` — a single scrollable page showing the full agent run report: overall summary, sources checked, why competitors rank, auto-tasks with approve button, and manual to-dos.

**Architecture:** New NestJS `agent-report` module exposes `GET /agent-report/clients/:clientId` which aggregates all data from the latest iteration. Frontend server component SSR-fetches this endpoint and renders a single `ReportClient` 'use client' component. Approve button calls existing `POST /agent-implementor/tasks/:id/approve` via a new proxy route.

**Tech Stack:** NestJS, Prisma, Next.js 14 App Router, TypeScript 5.x, Tailwind, lucide-react, plain HTML (no shadcn/ui)

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `app/agent-report/agent-report.service.ts` | Aggregate report data from DB |
| Create | `app/agent-report/agent-report.controller.ts` | GET /agent-report/clients/:clientId |
| Create | `app/agent-report/agent-report.module.ts` | NestJS module |
| Create | `app/agent-report/__tests__/agent-report.service.spec.ts` | Unit tests |
| Modify | `app/app.module.ts` | Register AgentReportModule |
| Modify | `frontend/lib/types.ts` | Add AgentReport types |
| Create | `frontend/app/api/agent-report/[clientId]/route.ts` | GET proxy |
| Create | `frontend/app/api/agent-implementor/tasks/[id]/approve/route.ts` | POST proxy |
| Create | `frontend/app/dashboard/[clientId]/report/ReportClient.tsx` | Client component |
| Create | `frontend/app/dashboard/[clientId]/report/page.tsx` | Server component |
| Modify | `frontend/components/Sidebar.tsx` | Add Agent Report nav link |

---

## Task 1: AgentReportService — unit tests first

**Files:**
- Create: `app/agent-report/__tests__/agent-report.service.spec.ts`
- Create: `app/agent-report/agent-report.service.ts` (stub)

- [ ] **Step 1: Create the test file**

Create `app/agent-report/__tests__/agent-report.service.spec.ts`:

```ts
import { Test } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentReportService } from '../agent-report.service';
import { PrismaService } from '../../prisma/prisma.service';

const CLIENT_ID  = 'client_001';
const TENANT_ID  = 'tenant_001';
const ITER_ID    = 'iter_001';

const MOCK_USER: import('../../auth/jwt.strategy').RequestUser = {
  userId:   'user_001',
  tenantId: TENANT_ID,
  role:     'tenant_admin',
};

const mockIteration = {
  id:               ITER_ID,
  iteration_number: 3,
  started_at:       new Date('2026-05-18'),
  status:           'completed',
  client:           { tenant_id: TENANT_ID },
};

const mockPrisma = {
  promptIteration: { findFirst: jest.fn() },
  promptRun:       { findMany: jest.fn(), groupBy: jest.fn() },
  brandMention:    { findMany: jest.fn() },
  agentRecoResult: { findMany: jest.fn() },
  agentTask:       { findMany: jest.fn() },
  userTodo:        { findMany: jest.fn() },
};

describe('AgentReportService', () => {
  let service: AgentReportService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AgentReportService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(AgentReportService);
  });

  it('throws NotFoundException when client has no iterations', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue(null);
    await expect(service.getReport(CLIENT_ID, MOCK_USER)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException for wrong tenant', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue({
      ...mockIteration,
      client: { tenant_id: 'other_tenant' },
    });
    await expect(service.getReport(CLIENT_ID, MOCK_USER)).rejects.toThrow(ForbiddenException);
  });

  it('returns report shape with all sections', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue([
      { id: 'run_1', engine: 'chatgpt', prompt_id: 'p1' },
      { id: 'run_2', engine: 'perplexity', prompt_id: 'p1' },
    ]);
    mockPrisma.brandMention.findMany.mockResolvedValue([
      { brand_name: 'MyBrand', count: 2, cited_url: null },
      { brand_name: 'Competitor A', count: 5, cited_url: 'https://comp-a.com' },
    ]);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue([
      {
        why_they_rank: ['Better FAQ schema', 'More PR coverage'],
        recommendations: [],
      },
      {
        why_they_rank: ['Better FAQ schema', 'Higher DA'],
        recommendations: [],
      },
    ]);
    mockPrisma.agentTask.findMany.mockResolvedValue([
      { id: 'task_1', type: 'content_generation', status: 'pending', payload: {} },
    ]);
    mockPrisma.userTodo.findMany.mockResolvedValue([]);

    const report = await service.getReport(CLIENT_ID, MOCK_USER);

    expect(report.iteration.id).toBe(ITER_ID);
    expect(report.summary.total_prompts).toBe(2);
    expect(report.summary.engines).toEqual(expect.arrayContaining(['chatgpt', 'perplexity']));
    expect(report.why_competitors_rank).toContain('Better FAQ schema');
    expect(report.why_competitors_rank).not.toHaveLength(3); // deduped: 3 entries → 2 unique
    expect(report.agent_tasks).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Create stub service so test file compiles**

Create `app/agent-report/agent-report.service.ts`:

```ts
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';

@Injectable()
export class AgentReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(clientId: string, user: RequestUser): Promise<never> {
    throw new Error('not implemented');
  }
}
```

- [ ] **Step 3: Run tests — expect failures**

```bash
npx jest agent-report --passWithNoTests 2>&1 | tail -15
```

Expected: 2 tests FAIL ("not implemented"), 1 test about NotFoundException may pass or fail.

- [ ] **Step 4: Commit stub + tests**

```bash
git add app/agent-report/__tests__/agent-report.service.spec.ts app/agent-report/agent-report.service.ts
git commit -m "[TASK-019] test: AgentReportService unit tests"
```

---

## Task 2: AgentReportService — full implementation

**Files:**
- Modify: `app/agent-report/agent-report.service.ts`

- [ ] **Step 1: Replace stub with full implementation**

Overwrite `app/agent-report/agent-report.service.ts`:

```ts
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
    payload: object;
  }[];
  user_todos: object[];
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
```

- [ ] **Step 2: Run tests — expect all pass**

```bash
npx jest agent-report --passWithNoTests 2>&1 | tail -15
```

Expected: 3 tests PASS.

- [ ] **Step 3: Commit**

```bash
git add app/agent-report/agent-report.service.ts
git commit -m "[TASK-019] feat: AgentReportService — aggregate latest iteration report"
```

---

## Task 3: AgentReportController + Module + AppModule registration

**Files:**
- Create: `app/agent-report/agent-report.controller.ts`
- Create: `app/agent-report/agent-report.module.ts`
- Modify: `app/app.module.ts`

- [ ] **Step 1: Create controller**

Create `app/agent-report/agent-report.controller.ts`:

```ts
import { Controller, Get, Param, Request, UseGuards } from '@nestjs/common';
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
    @Request() req: { user: RequestUser },
  ) {
    return this.service.getReport(clientId, req.user);
  }
}
```

- [ ] **Step 2: Create module**

Create `app/agent-report/agent-report.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentReportController } from './agent-report.controller';
import { AgentReportService } from './agent-report.service';

@Module({
  imports: [PrismaModule],
  controllers: [AgentReportController],
  providers: [AgentReportService],
})
export class AgentReportModule {}
```

- [ ] **Step 3: Register in AppModule**

In `app/app.module.ts`, add the import at the top:

```ts
import { AgentReportModule } from './agent-report/agent-report.module';
```

Add `AgentReportModule` to the `imports` array after `AgentImplementorModule`:

```ts
    AgentImplementorModule,
    AgentReportModule,
```

- [ ] **Step 4: Verify TypeScript**

```bash
npx tsc --noEmit 2>&1 | head -20
```

Expected: 0 errors.

- [ ] **Step 5: Run all agent tests**

```bash
npx jest agent-report --passWithNoTests 2>&1 | tail -10
```

Expected: 3 tests PASS.

- [ ] **Step 6: Commit**

```bash
git add app/agent-report/agent-report.controller.ts app/agent-report/agent-report.module.ts app/app.module.ts
git commit -m "[TASK-019] feat: AgentReportController + Module, registered in AppModule"
```

---

## Task 4: Frontend types

**Files:**
- Modify: `frontend/lib/types.ts`

- [ ] **Step 1: Append types to frontend/lib/types.ts**

```ts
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

export interface AgentReport {
  iteration:            AgentReportIteration;
  summary:              AgentReportSummary;
  sources:              AgentReportSource[];
  why_competitors_rank: string[];
  agent_tasks:          AgentReportTask[];
  user_todos:           UserTodo[];
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/lib/types.ts
git commit -m "[TASK-019] feat: add AgentReport frontend types"
```

---

## Task 5: GET proxy route for agent report

**Files:**
- Create: `frontend/app/api/agent-report/[clientId]/route.ts`

- [ ] **Step 1: Create the proxy route**

Create `frontend/app/api/agent-report/[clientId]/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function GET(
  _request: Request,
  { params }: { params: { clientId: string } },
) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/agent-report/clients/${params.clientId}`, {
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

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/app/api/agent-report/[clientId]/route.ts
git commit -m "[TASK-019] feat: GET proxy for agent-report"
```

---

## Task 6: POST proxy route for approving agent tasks

**Files:**
- Create: `frontend/app/api/agent-implementor/tasks/[id]/approve/route.ts`

- [ ] **Step 1: Create the proxy route**

Create `frontend/app/api/agent-implementor/tasks/[id]/approve/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/agent-implementor/tasks/${params.id}/approve`, {
      method:  'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: 'API unreachable' }, { status: 502 });
  }

  if (!res.ok) return NextResponse.json({ error: 'API error' }, { status: res.status });
  return NextResponse.json(await res.json());
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/app/api/agent-implementor/tasks/[id]/approve/route.ts
git commit -m "[TASK-019] feat: POST proxy for agent-implementor task approve"
```

---

## Task 7: ReportClient component

**Files:**
- Create: `frontend/app/dashboard/[clientId]/report/ReportClient.tsx`

- [ ] **Step 1: Create the component**

Create `frontend/app/dashboard/[clientId]/report/ReportClient.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Globe, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import TodoCard from '@/components/todos/TodoCard';
import type { AgentReport, AgentReportTask, UserTodo } from '@/lib/types';

// ── Static maps ───────────────────────────────────────────────────────────────

const TASK_TYPE_LABEL: Record<string, string> = {
  content_generation: 'Generate content',
  schema_update:      'Update schema markup',
  social_post_draft:  'Draft social post',
};

const TASK_STATUS_COLOR: Record<string, string> = {
  pending:  'bg-amber-50 text-amber-700',
  running:  'bg-blue-50 text-blue-700',
  done:     'bg-emerald-50 text-emerald-700',
  failed:   'bg-red-50 text-red-700',
};

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      {count !== undefined && (
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">{count}</span>
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-slate-400 text-sm">
      <CheckCircle2 size={16} className="text-slate-300" />
      {message}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  report: AgentReport;
  clientId: string;
}

export default function ReportClient({ report, clientId }: Props) {
  const [tasks, setTasks]         = useState<AgentReportTask[]>(report.agent_tasks);
  const [todos, setTodos]         = useState<UserTodo[]>(report.user_todos);
  const [approving, setApproving] = useState<string | null>(null);

  async function handleApprove(taskId: string) {
    setApproving(taskId);
    try {
      const r = await fetch(`/api/agent-implementor/tasks/${taskId}/approve`, { method: 'POST' });
      if (r.ok) {
        setTasks(prev =>
          prev.map(t => t.id === taskId ? { ...t, status: 'running' } : t)
        );
      }
    } finally {
      setApproving(null);
    }
  }

  function handleTodoDone(id: string) {
    setTodos(prev => prev.filter(t => t.id !== id));
  }

  const { iteration, summary, sources, why_competitors_rank } = report;
  const runDate = new Date(iteration.started_at).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });

  return (
    <div className="space-y-8">

      {/* ── Section 1: Summary ── */}
      <section>
        <SectionHeader title="Overall Summary" />
        <p className="text-xs text-slate-400 mb-4">
          Run #{iteration.iteration_number} · {runDate} · {summary.total_prompts} prompts
        </p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {/* Your citations */}
          <div className="border border-slate-200 rounded-lg p-3 bg-white">
            <p className="text-xs text-slate-500">Your citations</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{summary.your_citations}</p>
          </div>
          {/* Competitor stat cards */}
          {summary.competitors.map(c => (
            <div key={c.name} className="border border-slate-200 rounded-lg p-3 bg-white">
              <p className="text-xs text-slate-500 truncate">{c.name}</p>
              <p className="text-2xl font-bold text-slate-700 mt-1">{c.count}</p>
            </div>
          ))}
        </div>
        {/* Engine pills */}
        <div className="flex flex-wrap gap-2 mt-3">
          {summary.engines.map(e => (
            <span key={e} className="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-600">
              {e}
            </span>
          ))}
        </div>
      </section>

      {/* ── Section 2: Sources ── */}
      <section>
        <SectionHeader title="Sources the Agent Looked At" count={sources.length} />
        {sources.length === 0 ? (
          <EmptyState message="No sources found for this run" />
        ) : (
          <div className="space-y-2">
            {sources.map(s => (
              <div key={s.url} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 bg-white">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe size={13} className="text-slate-400 shrink-0" />
                  <span className="text-sm text-slate-700 truncate">{s.domain}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-3">
                  {s.domain_authority_score !== null && (
                    <span className="text-xs text-slate-400">DA {s.domain_authority_score}</span>
                  )}
                  <span className={cn(
                    'text-xs px-2 py-0.5 rounded-full',
                    s.has_faq_schema ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
                  )}>
                    {s.has_faq_schema ? 'FAQ ✓' : 'No FAQ'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Section 3: Why competitors rank ── */}
      <section>
        <SectionHeader title="Why Competitors Are on Top" count={why_competitors_rank.length} />
        {why_competitors_rank.length === 0 ? (
          <EmptyState message="No analysis available yet" />
        ) : (
          <ul className="space-y-2">
            {why_competitors_rank.map((reason, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                {reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Section 4: Auto tasks ── */}
      <section>
        <SectionHeader title="What the System Will Do Automatically" count={tasks.length} />
        {tasks.length === 0 ? (
          <EmptyState message="No automatic tasks for this run" />
        ) : (
          <div className="space-y-2">
            {tasks.map(task => (
              <div key={task.id} className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2.5 bg-white">
                <div className="flex items-center gap-2">
                  <ClipboardList size={13} className="text-slate-400" />
                  <span className="text-sm text-slate-700">
                    {TASK_TYPE_LABEL[task.type] ?? task.type}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full', TASK_STATUS_COLOR[task.status] ?? 'bg-slate-100 text-slate-500')}>
                    {task.status}
                  </span>
                  {task.status === 'pending' && (
                    <button
                      disabled={approving === task.id}
                      onClick={() => handleApprove(task.id)}
                      className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                    >
                      {approving === task.id
                        ? <><Loader2 size={11} className="animate-spin" /> Approving…</>
                        : 'Approve'
                      }
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Section 5: Manual todos ── */}
      <section>
        <SectionHeader title="What YOU Need to Do" count={todos.length} />
        {todos.length === 0 ? (
          <EmptyState message="No manual actions for this run" />
        ) : (
          <div className="space-y-3">
            {todos.map(todo => (
              <TodoCard key={todo.id} todo={todo} onDone={handleTodoDone} />
            ))}
          </div>
        )}
      </section>

    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/app/dashboard/[clientId]/report/ReportClient.tsx
git commit -m "[TASK-019] feat: ReportClient — all 5 sections with approve + todo interactions"
```

---

## Task 8: Server component page.tsx

**Files:**
- Create: `frontend/app/dashboard/[clientId]/report/page.tsx`

- [ ] **Step 1: Create the server component**

Create `frontend/app/dashboard/[clientId]/report/page.tsx`:

```tsx
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { AgentReport } from '@/lib/types';
import ReportClient from './ReportClient';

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
    // no iterations yet or error — show empty state
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">Agent Report</h1>
        <p className="text-sm text-slate-500 mt-1">
          Full analysis from the latest agent run — what was found, why competitors rank, and what to do next
        </p>
      </div>

      {report === null ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400 gap-2">
          <p className="text-sm">No agent runs yet — run prompts to generate a report</p>
        </div>
      ) : (
        <ReportClient report={report} clientId={params.clientId} />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/app/dashboard/[clientId]/report/page.tsx
git commit -m "[TASK-019] feat: ReportPage server component with SSR fetch"
```

---

## Task 9: Sidebar nav link

**Files:**
- Modify: `frontend/components/Sidebar.tsx`

- [ ] **Step 1: Add ClipboardList to lucide-react import**

In `frontend/components/Sidebar.tsx`, find the import block and add `ClipboardList`:

```ts
import {
  BarChart2,
  PieChart,
  TrendingUp,
  List,
  Cpu,
  Link2,
  MapPin,
  FileText,
  Stethoscope,
  Globe,
  CheckSquare,
  ClipboardList,
  LogOut,
} from 'lucide-react';
```

- [ ] **Step 2: Add report entry to sections array**

After the `todos` entry, add:

```ts
  { href: 'todos',   label: 'Action Items',  icon: CheckSquare  },
  { href: 'report',  label: 'Agent Report',  icon: ClipboardList },
```

- [ ] **Step 3: Verify TypeScript**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/components/Sidebar.tsx
git commit -m "[TASK-019] feat: add Agent Report nav link to Sidebar"
```

---

## Task 10: Visual verification

- [ ] **Step 1: Start backend and frontend**

```bash
# Terminal 1
npm run start:dev

# Terminal 2
cd frontend && npm run dev
```

- [ ] **Step 2: Navigate to the report page**

Open: `http://localhost:3001/dashboard/cmonwtk9r00002ku9q59ge1h4/report`

Login with `demo@aeo-suite.local` / `Demo@2026!` if redirected.

- [ ] **Step 3: Verify checklist**

| Check | Expected |
|-------|----------|
| Sidebar shows "Agent Report" link | ✓ visible, navigates correctly |
| Page loads with "Agent Report" heading | ✓ heading + subtitle visible |
| If no iterations: empty state shown | "No agent runs yet" message |
| Section 1 shows citation counts | Your citations + competitor cards + engine pills |
| Section 2 shows sources | Domain, DA score, FAQ badge |
| Section 3 shows competitor reasons | Bulleted list |
| Section 4 shows auto-tasks | Status badge, Approve button on pending |
| Approve button changes status to running | Optimistic update, no page reload |
| Section 5 shows todo cards | Same TodoCard from TASK-018 |
| Mark done removes todo | Card disappears immediately |

- [ ] **Step 4: Run full test suite**

```bash
npx jest --passWithNoTests 2>&1 | tail -10
```

Expected: all suites pass, 0 failures.

- [ ] **Step 5: Final TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "[TASK-019] feat: agent report page — full analysis, auto-tasks, manual todos"
```
