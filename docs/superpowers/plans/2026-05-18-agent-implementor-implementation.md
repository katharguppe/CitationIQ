# Agent Implementor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `app/agent-implementor/` — a human-approval-gated Bull worker that executes `AgentTask` records (content generation, schema update, social post draft) created by agent-actor.

**Architecture:** A NestJS module with a controller (approve endpoint), service (approve logic + list), and Bull processor (executes the job). Human must call `POST /agent-implementor/tasks/:taskId/approve` before any task runs. On completion the result is stored back in `AgentTask.output`; on failure a notification is created via `NotificationsService`.

**Tech Stack:** NestJS, `@nestjs/bull` v11, Bull v4, Prisma 7, Anthropic SDK (claude-haiku-4-5-20251001), existing `ContentAgentService`, existing `NotificationsService`.

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Modify | `app/notifications/notifications.types.ts` | Add `AGENT_TASK_FAILED` to `NotificationType` enum |
| Modify | `prisma/schema/schema.prisma` | Add `output Json?` to `AgentTask` model |
| Create | `prisma/schema/migrations/20260518_add_agent_task_output/migration.sql` | Migration for new field |
| Create | `app/agent-implementor/agent-implementor.constants.ts` | Queue name constant |
| Create | `app/agent-implementor/agent-implementor.module.ts` | Module wiring |
| Create | `app/agent-implementor/agent-implementor.service.ts` | approve() + listTasks() |
| Create | `app/agent-implementor/agent-implementor.controller.ts` | REST endpoints |
| Create | `app/agent-implementor/agent-implementor.processor.ts` | Bull job handler (all 3 types) |
| Create | `app/agent-implementor/__tests__/agent-implementor.service.spec.ts` | Service unit tests |
| Create | `app/agent-implementor/__tests__/agent-implementor.processor.spec.ts` | Processor unit tests |
| Modify | `app/app.module.ts` | Register `AgentImplementorModule` |

---

## Task 1: Add `AGENT_TASK_FAILED` notification type

**Files:**
- Modify: `app/notifications/notifications.types.ts`

- [ ] **Step 1: Add enum value**

Open `app/notifications/notifications.types.ts`. In the `NotificationType` enum, add after `PR_OPPORTUNITY`:

```typescript
// High (agent)
AGENT_TASK_FAILED = 'agent_task_failed',
```

The enum block should look like:

```typescript
export enum NotificationType {
  // Critical (5)
  CITATION_DROP = 'citation_drop',
  COMPETITOR_SPIKE = 'competitor_spike',
  NEGATIVE_REVIEW_24H = 'negative_review_24h',
  PAYMENT_FAILED = 'payment_failed',
  PROMPT_FAILURE_RATE = 'prompt_failure_rate',

  // High (4)
  COMMUNITY_THREAD = 'community_thread',
  CONTENT_DRAFT_READY = 'content_draft_ready',
  GAP_REPORT = 'gap_report',
  COMPETITOR_DOMAIN = 'competitor_domain',

  // Medium (3)
  AGGREGATOR_SCORE = 'aggregator_score',
  REVIEW_BACKLOG = 'review_backlog',
  PR_OPPORTUNITY = 'pr_opportunity',

  // High (agent)
  AGENT_TASK_FAILED = 'agent_task_failed',
}
```

- [ ] **Step 2: Verify no existing tests break**

```bash
npx jest --testPathPattern=notifications --no-coverage
```

Expected: all green (the enum value is additive — no existing test references it).

- [ ] **Step 3: Commit**

```bash
git add app/notifications/notifications.types.ts
git commit -m "[TASK-017] feat: add AGENT_TASK_FAILED notification type"
```

---

## Task 2: Prisma migration — add `output` field to `AgentTask`

**Files:**
- Modify: `prisma/schema/schema.prisma`
- Create: `prisma/schema/migrations/20260518100000_add_agent_task_output/migration.sql`

- [ ] **Step 1: Update schema**

In `prisma/schema/schema.prisma`, find the `AgentTask` model and add `output Json?` after `status`:

```prisma
model AgentTask {
  id           String   @id @default(cuid())
  iteration_id String
  type         String   // content_generation | schema_update | social_post_draft
  payload      Json
  status       String   @default("pending")  // pending | running | done | failed
  output       Json?
  created_at   DateTime @default(now())

  iteration PromptIteration @relation(fields: [iteration_id], references: [id])

  @@index([iteration_id])
  @@map("agent_tasks")
}
```

- [ ] **Step 2: Create migration file**

Create `prisma/schema/migrations/20260518100000_add_agent_task_output/migration.sql`:

```sql
-- AlterTable
ALTER TABLE "agent_tasks" ADD COLUMN "output" JSONB;
```

- [ ] **Step 3: Apply migration**

```bash
npx prisma migrate deploy
```

Expected output includes: `20260518100000_add_agent_task_output` applied successfully.

- [ ] **Step 4: Regenerate Prisma client**

```bash
npx prisma generate
```

Expected: `Generated Prisma Client` line with no errors.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema/schema.prisma prisma/schema/migrations/20260518100000_add_agent_task_output/migration.sql
git commit -m "[TASK-017] feat: add output field to AgentTask"
```

---

## Task 3: Constants file

**Files:**
- Create: `app/agent-implementor/agent-implementor.constants.ts`

- [ ] **Step 1: Create file**

```typescript
// app/agent-implementor/agent-implementor.constants.ts
export const AGENT_TASKS_QUEUE = 'agent-tasks';
```

- [ ] **Step 2: Commit**

```bash
git add app/agent-implementor/agent-implementor.constants.ts
git commit -m "[TASK-017] feat: agent-implementor constants"
```

---

## Task 4: Service — approve and list tasks

**Files:**
- Create: `app/agent-implementor/__tests__/agent-implementor.service.spec.ts`
- Create: `app/agent-implementor/agent-implementor.service.ts`

- [ ] **Step 1: Write failing tests**

Create `app/agent-implementor/__tests__/agent-implementor.service.spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bull';
import { AgentImplementorService } from '../agent-implementor.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AGENT_TASKS_QUEUE } from '../agent-implementor.constants';

const mockPrisma = {
  agentTask: {
    findUnique: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  promptIteration: {
    findUnique: jest.fn(),
  },
};

const mockQueue = { add: jest.fn() };

const superAdmin = { userId: 'u1', tenantId: 't1', role: 'super_admin' };
const tenantAdmin = { userId: 'u2', tenantId: 't1', role: 'tenant_admin' };
const otherTenant = { userId: 'u3', tenantId: 't2', role: 'tenant_admin' };

describe('AgentImplementorService', () => {
  let service: AgentImplementorService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentImplementorService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: getQueueToken(AGENT_TASKS_QUEUE), useValue: mockQueue },
      ],
    }).compile();
    service = module.get(AgentImplementorService);
  });

  describe('approve', () => {
    const task = {
      id: 'task1',
      status: 'pending',
      iteration: { client: { tenant_id: 't1' } },
    };

    it('enqueues the job and sets status to running', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockPrisma.agentTask.update.mockResolvedValue({ ...task, status: 'running' });

      const result = await service.approve('task1', tenantAdmin);

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task1' },
        data: { status: 'running' },
      });
      expect(mockQueue.add).toHaveBeenCalledWith('execute', { taskId: 'task1' });
      expect(result.status).toBe('running');
    });

    it('throws NotFoundException when task not found', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(null);
      await expect(service.approve('missing', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException for cross-tenant access', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      await expect(service.approve('task1', otherTenant)).rejects.toThrow(ForbiddenException);
    });

    it('super_admin bypasses tenant check', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockPrisma.agentTask.update.mockResolvedValue({ ...task, status: 'running' });
      await expect(service.approve('task1', superAdmin)).resolves.not.toThrow();
    });

    it('throws BadRequestException if task is not pending', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue({ ...task, status: 'done' });
      const { BadRequestException } = await import('@nestjs/common');
      await expect(service.approve('task1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  describe('listTasks', () => {
    it('returns tasks for a given iterationId', async () => {
      const iteration = { id: 'iter1', client: { tenant_id: 't1' } };
      mockPrisma.promptIteration.findUnique.mockResolvedValue(iteration);
      mockPrisma.agentTask.findMany.mockResolvedValue([{ id: 'task1' }]);

      const result = await service.listTasks('iter1', tenantAdmin);
      expect(result).toHaveLength(1);
    });

    it('throws ForbiddenException for cross-tenant access', async () => {
      mockPrisma.promptIteration.findUnique.mockResolvedValue({
        id: 'iter1', client: { tenant_id: 't1' },
      });
      await expect(service.listTasks('iter1', otherTenant)).rejects.toThrow(ForbiddenException);
    });
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx jest --testPathPattern=agent-implementor.service --no-coverage
```

Expected: FAIL — `AgentImplementorService` not found.

- [ ] **Step 3: Implement service**

Create `app/agent-implementor/agent-implementor.service.ts`:

```typescript
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AGENT_TASKS_QUEUE } from './agent-implementor.constants';

@Injectable()
export class AgentImplementorService {
  private readonly logger = new Logger(AgentImplementorService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(AGENT_TASKS_QUEUE) private readonly queue: Queue,
  ) {}

  async approve(taskId: string, user: RequestUser) {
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
        `AgentTask ${taskId} is already "${task.status}" — only pending tasks can be approved`,
      );
    }

    const updated = await this.prisma.agentTask.update({
      where: { id: taskId },
      data: { status: 'running' },
    });

    await this.queue.add('execute', { taskId });
    this.logger.log(`AgentTask ${taskId} approved and enqueued`);
    return updated;
  }

  async listTasks(iterationId: string, user: RequestUser) {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      include: { client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);

    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }

    return this.prisma.agentTask.findMany({
      where: { iteration_id: iterationId },
      orderBy: { created_at: 'asc' },
    });
  }
}
```

- [ ] **Step 4: Run tests — expect green**

```bash
npx jest --testPathPattern=agent-implementor.service --no-coverage
```

Expected: all 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add app/agent-implementor/__tests__/agent-implementor.service.spec.ts app/agent-implementor/agent-implementor.service.ts
git commit -m "[TASK-017] feat: AgentImplementorService — approve + listTasks"
```

---

## Task 5: Processor — execute all 3 task types

**Files:**
- Create: `app/agent-implementor/__tests__/agent-implementor.processor.spec.ts`
- Create: `app/agent-implementor/agent-implementor.processor.ts`

- [ ] **Step 1: Write failing tests**

Create `app/agent-implementor/__tests__/agent-implementor.processor.spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { AgentImplementorProcessor } from '../agent-implementor.processor';
import { PrismaService } from '../../prisma/prisma.service';
import { ContentAgentService } from '../../content-agent/content-agent.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { Job } from 'bull';

const mockPrisma = {
  agentTask: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

const mockContentAgent = { generateContent: jest.fn() };
const mockNotifications = { create: jest.fn() };
const mockAnthropicCreate = jest.fn();
jest.mock('@anthropic-ai/sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    messages: { create: mockAnthropicCreate },
  })),
}));

function makeJob(taskId: string): Job<{ taskId: string }> {
  return { data: { taskId } } as Job<{ taskId: string }>;
}

const baseIteration = {
  client_id: 'client1',
  client: {
    tenant_id: 'tenant1',
    brand_name: 'Acme',
    name: 'Acme Ltd',
    city: 'Mumbai',
    state: 'MH',
    website_url: 'https://acme.com',
    vertical: { name: 'Real Estate', slug: 'real_estate' },
  },
};

describe('AgentImplementorProcessor', () => {
  let processor: AgentImplementorProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentImplementorProcessor,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ContentAgentService, useValue: mockContentAgent },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    processor = module.get(AgentImplementorProcessor);
  });

  describe('content_generation', () => {
    it('calls ContentAgentService and stores contentOutputId on success', async () => {
      const task = {
        id: 'task1',
        type: 'content_generation',
        payload: { prompt_id: 'p1', description: 'Generate FAQ' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockContentAgent.generateContent.mockResolvedValue({ id: 'output1' });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task1'));

      expect(mockContentAgent.generateContent).toHaveBeenCalledWith('tenant1', {
        clientId: 'client1',
        contentType: 'faq_page',
        targetPromptId: 'p1',
      });
      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task1' },
        data: { status: 'done', output: { contentOutputId: 'output1' } },
      });
    });
  });

  describe('schema_update', () => {
    it('calls Claude Haiku and stores schemaJson on success', async () => {
      const task = {
        id: 'task2',
        type: 'schema_update',
        payload: { description: 'Update schema' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockAnthropicCreate.mockResolvedValue({
        content: [{ type: 'text', text: '{"@type":"LocalBusiness"}' }],
      });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task2'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task2' },
        data: { status: 'done', output: { schemaJson: '{"@type":"LocalBusiness"}' } },
      });
    });
  });

  describe('social_post_draft', () => {
    it('calls Claude Haiku twice and stores linkedin+twitter on success', async () => {
      const task = {
        id: 'task3',
        type: 'social_post_draft',
        payload: { description: 'Post about new office' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockAnthropicCreate
        .mockResolvedValueOnce({ content: [{ type: 'text', text: 'LinkedIn post text' }] })
        .mockResolvedValueOnce({ content: [{ type: 'text', text: 'Twitter post text' }] });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task3'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task3' },
        data: {
          status: 'done',
          output: { linkedin: 'LinkedIn post text', twitter: 'Twitter post text' },
        },
      });
    });
  });

  describe('failure handling', () => {
    it('sets status=failed and creates notification on error', async () => {
      const task = {
        id: 'task4',
        type: 'content_generation',
        payload: { prompt_id: 'p1' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockContentAgent.generateContent.mockRejectedValue(new Error('LLM timeout'));
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task4'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task4' },
        data: { status: 'failed' },
      });
      expect(mockNotifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'agent_task_failed', severity: 'high' }),
        'tenant1',
      );
    });
  });
});
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
npx jest --testPathPattern=agent-implementor.processor --no-coverage
```

Expected: FAIL — `AgentImplementorProcessor` not found.

- [ ] **Step 3: Implement processor**

Create `app/agent-implementor/agent-implementor.processor.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { ContentAgentService } from '../content-agent/content-agent.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationSeverity, NotificationType } from '../notifications/notifications.types';
import { AGENT_TASKS_QUEUE } from './agent-implementor.constants';

interface AgentJobData {
  taskId: string;
}

@Injectable()
@Processor(AGENT_TASKS_QUEUE)
export class AgentImplementorProcessor {
  private readonly logger = new Logger(AgentImplementorProcessor.name);
  private readonly anthropic = new Anthropic({ apiKey: process.env['ANTHROPIC_API_KEY'] });

  constructor(
    private readonly prisma: PrismaService,
    private readonly contentAgent: ContentAgentService,
    private readonly notifications: NotificationsService,
  ) {}

  @Process('execute')
  async execute(job: Job<AgentJobData>): Promise<void> {
    const { taskId } = job.data;

    const task = await this.prisma.agentTask.findUnique({
      where: { id: taskId },
      include: {
        iteration: {
          include: {
            client: {
              select: {
                id: true,
                tenant_id: true,
                brand_name: true,
                name: true,
                city: true,
                state: true,
                website_url: true,
                vertical: { select: { name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!task) {
      this.logger.error(`AgentTask ${taskId} not found`);
      return;
    }

    const { client } = task.iteration;
    const tenantId = client.tenant_id;
    const payload = task.payload as Record<string, string>;

    try {
      let output: Record<string, string>;

      if (task.type === 'content_generation') {
        output = await this.runContentGeneration(tenantId, client.id, payload);
      } else if (task.type === 'schema_update') {
        output = await this.runSchemaUpdate(client);
      } else if (task.type === 'social_post_draft') {
        output = await this.runSocialPostDraft(client.brand_name, payload.description);
      } else {
        throw new Error(`Unknown task type: ${task.type}`);
      }

      await this.prisma.agentTask.update({
        where: { id: taskId },
        data: { status: 'done', output },
      });
      this.logger.log(`AgentTask ${taskId} (${task.type}) completed`);
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`AgentTask ${taskId} failed: ${message}`);

      await this.prisma.agentTask.update({
        where: { id: taskId },
        data: { status: 'failed' },
      });

      try {
        await this.notifications.create(
          {
            type: NotificationType.AGENT_TASK_FAILED,
            severity: NotificationSeverity.HIGH,
            title: `Agent task failed: ${task.type.replace(/_/g, ' ')}`,
            body: `Task ID ${taskId} could not be completed. Reason: ${message}`,
            deepLink: `/agent-tasks/${taskId}`,
          },
          tenantId,
        );
      } catch (notifyErr) {
        this.logger.warn(`Failed to send failure notification for task ${taskId}: ${(notifyErr as Error).message}`);
      }
    }
  }

  private async runContentGeneration(
    tenantId: string,
    clientId: string,
    payload: Record<string, string>,
  ): Promise<Record<string, string>> {
    const output = await this.contentAgent.generateContent(tenantId, {
      clientId,
      contentType: 'faq_page',
      targetPromptId: payload['prompt_id'],
    });
    return { contentOutputId: output.id };
  }

  private async runSchemaUpdate(client: {
    brand_name: string;
    name: string;
    city: string;
    state: string;
    website_url: string;
    vertical: { name: string; slug: string };
  }): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `Generate a JSON-LD schema markup for the following business. Return only the raw JSON object, no markdown fences.

Business name: ${client.brand_name}
Legal name: ${client.name}
City: ${client.city}
State: ${client.state}
Website: ${client.website_url}
Industry: ${client.vertical.name}

Use @type LocalBusiness (or the most specific subtype). Include name, url, address, and areaServed.`,
        },
      ],
    });

    const text = response.content.find((b) => b.type === 'text')?.text ?? '{}';
    return { schemaJson: text.trim() };
  }

  private async runSocialPostDraft(
    brandName: string,
    description: string,
  ): Promise<Record<string, string>> {
    const [linkedinRes, twitterRes] = await Promise.all([
      this.anthropic.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 256,
        messages: [
          {
            role: 'user',
            content: `Write a professional LinkedIn post for ${brandName} about: ${description}. Maximum 300 characters. Return only the post text, no quotes or labels.`,
          },
        ],
      }),
      this.anthropic.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 128,
        messages: [
          {
            role: 'user',
            content: `Write a Twitter/X post for ${brandName} about: ${description}. Maximum 280 characters. Return only the post text, no quotes or labels.`,
          },
        ],
      }),
    ]);

    const linkedin = linkedinRes.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    const twitter = twitterRes.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { linkedin, twitter };
  }
}
```

- [ ] **Step 4: Run tests — expect green**

```bash
npx jest --testPathPattern=agent-implementor.processor --no-coverage
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add app/agent-implementor/__tests__/agent-implementor.processor.spec.ts app/agent-implementor/agent-implementor.processor.ts
git commit -m "[TASK-017] feat: AgentImplementorProcessor — content/schema/social handlers"
```

---

## Task 6: Controller

**Files:**
- Create: `app/agent-implementor/agent-implementor.controller.ts`

- [ ] **Step 1: Create controller**

```typescript
// app/agent-implementor/agent-implementor.controller.ts
import { Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentImplementorService } from './agent-implementor.service';

@Controller('agent-implementor')
@UseGuards(JwtAuthGuard)
export class AgentImplementorController {
  constructor(private readonly service: AgentImplementorService) {}

  @Post('tasks/:taskId/approve')
  approve(
    @Param('taskId') taskId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.service.approve(taskId, req.user);
  }

  @Get('tasks')
  listTasks(
    @Query('iterationId') iterationId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.service.listTasks(iterationId, req.user);
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add app/agent-implementor/agent-implementor.controller.ts
git commit -m "[TASK-017] feat: AgentImplementorController — approve + list endpoints"
```

---

## Task 7: Module + App registration

**Files:**
- Create: `app/agent-implementor/agent-implementor.module.ts`
- Modify: `app/app.module.ts`

- [ ] **Step 1: Create module**

```typescript
// app/agent-implementor/agent-implementor.module.ts
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { PrismaModule } from '../prisma/prisma.module';
import { ContentAgentModule } from '../content-agent/content-agent.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AgentImplementorController } from './agent-implementor.controller';
import { AgentImplementorService } from './agent-implementor.service';
import { AgentImplementorProcessor } from './agent-implementor.processor';
import { AGENT_TASKS_QUEUE } from './agent-implementor.constants';

@Module({
  imports: [
    BullModule.registerQueue({ name: AGENT_TASKS_QUEUE }),
    PrismaModule,
    ContentAgentModule,
    NotificationsModule,
  ],
  controllers: [AgentImplementorController],
  providers: [AgentImplementorService, AgentImplementorProcessor],
})
export class AgentImplementorModule {}
```

- [ ] **Step 2: Register in app.module.ts**

Open `app/app.module.ts`. Add the import at the top:

```typescript
import { AgentImplementorModule } from './agent-implementor/agent-implementor.module';
```

Add `AgentImplementorModule` to the `imports` array (alongside `AgentActorModule`).

- [ ] **Step 3: Type-check**

```bash
npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add app/agent-implementor/agent-implementor.module.ts app/app.module.ts
git commit -m "[TASK-017] feat: AgentImplementorModule registered in AppModule"
```

---

## Task 8: Full test run + final commit

- [ ] **Step 1: Run all agent-implementor tests**

```bash
npx jest --testPathPattern=agent-implementor --no-coverage
```

Expected: all tests PASS (service + processor suites).

- [ ] **Step 2: Run full test suite**

```bash
npx jest --no-coverage
```

Expected: no regressions in existing suites.

- [ ] **Step 3: Final type check**

```bash
npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "[TASK-017] feat: agent-implementor auto-executes content + schema + social draft tasks"
```
