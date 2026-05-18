# agent-actor: Classify Recommendations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a new NestJS module `app/agent-actor/` that reads `AgentRecoResult` rows for a completed iteration and classifies each recommendation into `AgentTask` (auto-executable) or `UserTodo` (manual) records.

**Architecture:** Pure orchestrator — no LLM calls. A config file maps recommendation types to buckets. The service is idempotent: if records already exist for the iteration it returns early. Three controller endpoints handle trigger, list, and complete.

**Tech Stack:** NestJS, TypeScript 5.x, Prisma 7, PostgreSQL 15

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `app/agent-actor/agent-actor.config.ts` | Classification lookup tables |
| Create | `app/agent-actor/agent-actor.service.ts` | Core classification logic |
| Create | `app/agent-actor/agent-actor.controller.ts` | HTTP endpoints |
| Create | `app/agent-actor/agent-actor.module.ts` | NestJS module wiring |
| Create | `app/agent-actor/__tests__/agent-actor.service.spec.ts` | Unit tests |
| Modify | `prisma/schema/schema.prisma` | Add AgentTask + UserTodo models |
| Modify | `app/app.module.ts` | Register AgentActorModule |

---

## Task 1: Prisma schema — add AgentTask and UserTodo models

**Files:**
- Modify: `prisma/schema/schema.prisma`

- [ ] **Step 1: Open the schema and append the two new models after the AgentRecoResult block (around line 541)**

Add these two model definitions at the end of the file (before any trailing comment):

```prisma
// -------------------------------------------------
// AGENT TASKS (auto-executable, picked up by TASK-017)
// -------------------------------------------------

model AgentTask {
  id           String   @id @default(cuid())
  iteration_id String
  type         String   // content_generation | schema_update | social_post_draft
  payload      Json
  status       String   @default("pending")  // pending | running | done | failed
  created_at   DateTime @default(now())

  iteration PromptIteration @relation(fields: [iteration_id], references: [id])

  @@index([iteration_id])
  @@map("agent_tasks")
}

// -------------------------------------------------
// USER TODOS (manual actions, displayed in TASK-018 UI)
// -------------------------------------------------

model UserTodo {
  id             String   @id @default(cuid())
  iteration_id   String
  client_id      String
  priority       Int      // 1 = high, 2 = medium, 3 = low
  category       String   // social_media | pr | content | aggregator | other
  title          String
  action_text    String
  platform       String?
  sample_content String?
  is_done        Boolean  @default(false)
  created_at     DateTime @default(now())

  iteration PromptIteration @relation(fields: [iteration_id], references: [id])
  client    Client          @relation(fields: [client_id], references: [id])

  @@index([iteration_id])
  @@index([client_id])
  @@map("user_todos")
}
```

Also add back-relations to existing models. In `PromptIteration` add:
```prisma
  agent_tasks  AgentTask[]
  user_todos   UserTodo[]
```

In `Client` add:
```prisma
  user_todos   UserTodo[]
```

- [ ] **Step 2: Run migration**

```bash
npx prisma migrate dev --schema prisma/schema --name add_agent_task_user_todo
```

Expected: new migration file created, `agent_tasks` and `user_todos` tables created, no errors.

- [ ] **Step 3: Regenerate Prisma client**

```bash
npx prisma generate --schema prisma/schema
```

Expected: `Generated Prisma Client` message, 0 errors.

- [ ] **Step 4: Verify tsc still passes**

```bash
npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema/schema.prisma prisma/migrations/
git commit -m "[TASK-016] feat: add AgentTask and UserTodo Prisma models"
```

---

## Task 2: Classification config file

**Files:**
- Create: `app/agent-actor/agent-actor.config.ts`

- [ ] **Step 1: Create the config file**

```typescript
// app/agent-actor/agent-actor.config.ts

export const AUTO_EXECUTABLE_TYPES: string[] = [
  'content_generation',
  'schema_update',
  'social_post_draft',
];

export const TYPE_TO_CATEGORY: Record<string, string> = {
  press_coverage:       'pr',
  talk_show:            'pr',
  directory_submission: 'aggregator',
  aggregator_profile:   'aggregator',
  social_media_post:    'social_media',
  content_gap:          'content',
};

export const TYPE_TO_PLATFORM: Record<string, string> = {
  social_media_post: 'linkedin',
  talk_show:         'linkedin',
};
```

- [ ] **Step 2: Verify no TypeScript errors**

```bash
npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add app/agent-actor/agent-actor.config.ts
git commit -m "[TASK-016] feat: agent-actor classification config"
```

---

## Task 3: Write failing unit tests

**Files:**
- Create: `app/agent-actor/__tests__/agent-actor.service.spec.ts`

- [ ] **Step 1: Create the test file**

```typescript
// app/agent-actor/__tests__/agent-actor.service.spec.ts

import { Test } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentActorService } from '../agent-actor.service';
import { PrismaService } from '../../prisma/prisma.service';

const ITERATION_ID = 'iter_001';
const CLIENT_ID    = 'client_001';
const TENANT_ID    = 'tenant_001';

const MOCK_USER: import('../../auth/jwt.strategy').RequestUser = {
  userId:   'user_001',
  tenantId: TENANT_ID,
  role:     'tenant_admin',
};

const mockIteration = {
  id:        ITERATION_ID,
  client_id: CLIENT_ID,
  client: { tenant_id: TENANT_ID },
};

const mockRecoResults = [
  {
    id:           'reco_001',
    iteration_id: ITERATION_ID,
    prompt_id:    'prompt_001',
    recommendations: [
      { type: 'content_generation', priority: 1, description: 'Write FAQ page', effort: 'low', expected_impact: 'high' },
      { type: 'press_coverage',     priority: 2, description: 'Get press feature', effort: 'high', expected_impact: 'high' },
    ],
  },
];

const mockPrisma = {
  promptIteration: { findUnique: jest.fn() },
  agentTask:       { count: jest.fn(), create: jest.fn() },
  userTodo:        { count: jest.fn(), create: jest.fn() },
  agentRecoResult: { findMany: jest.fn() },
};

describe('AgentActorService', () => {
  let service: AgentActorService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AgentActorService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(AgentActorService);
  });

  it('classifies content_generation as AgentTask', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(mockRecoResults);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.agentTask.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.agentTask.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'content_generation', iteration_id: ITERATION_ID }),
      }),
    );
    expect(result.agent_tasks).toBe(1);
  });

  it('classifies press_coverage as UserTodo with category pr', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(mockRecoResults);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.userTodo.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.userTodo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: 'pr', iteration_id: ITERATION_ID }),
      }),
    );
    expect(result.user_todos).toBe(1);
  });

  it('classifies unknown type as UserTodo with category other', async () => {
    const unknownReco = [{
      ...mockRecoResults[0],
      recommendations: [
        { type: 'some_unknown_type', priority: 3, description: 'Do something', effort: 'low', expected_impact: 'low' },
      ],
    }];
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(unknownReco);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.userTodo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: 'other' }),
      }),
    );
  });

  it('returns early (idempotency) if records already exist for iteration', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(3);
    mockPrisma.userTodo.count.mockResolvedValue(2);

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.agentRecoResult.findMany).not.toHaveBeenCalled();
    expect(result).toEqual({ agent_tasks: 3, user_todos: 2 });
  });

  it('throws NotFoundException when iteration does not exist', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(null);
    await expect(service.classifyIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException for wrong tenant', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue({
      ...mockIteration,
      client: { tenant_id: 'other_tenant' },
    });
    await expect(service.classifyIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow(ForbiddenException);
  });
});
```

- [ ] **Step 2: Run tests — expect ALL to fail (service not yet written)**

```bash
npx jest --testPathPattern=agent-actor --passWithNoTests
```

Expected: 6 tests fail with "Cannot find module '../agent-actor.service'".

---

## Task 4: Implement AgentActorService

**Files:**
- Create: `app/agent-actor/agent-actor.service.ts`

- [ ] **Step 1: Create the service**

```typescript
// app/agent-actor/agent-actor.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AUTO_EXECUTABLE_TYPES, TYPE_TO_CATEGORY, TYPE_TO_PLATFORM } from './agent-actor.config';

interface Recommendation {
  type: string;
  priority: number;
  description: string;
  effort: string;
  expected_impact: string;
}

@Injectable()
export class AgentActorService {
  private readonly logger = new Logger(AgentActorService.name);

  constructor(private readonly prisma: PrismaService) {}

  async classifyIteration(
    iterationId: string,
    user: RequestUser,
  ): Promise<{ agent_tasks: number; user_todos: number }> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: { id: true, client_id: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }

    // Idempotency guard
    const [existingTasks, existingTodos] = await Promise.all([
      this.prisma.agentTask.count({ where: { iteration_id: iterationId } }),
      this.prisma.userTodo.count({ where: { iteration_id: iterationId } }),
    ]);
    if (existingTasks > 0 || existingTodos > 0) {
      this.logger.log(`Iteration ${iterationId} already classified — skipping`);
      return { agent_tasks: existingTasks, user_todos: existingTodos };
    }

    const recoResults = await this.prisma.agentRecoResult.findMany({
      where: { iteration_id: iterationId },
    });

    let agentTaskCount = 0;
    let userTodoCount  = 0;

    for (const result of recoResults) {
      const recommendations = result.recommendations as Recommendation[];
      for (const reco of recommendations) {
        if (AUTO_EXECUTABLE_TYPES.includes(reco.type)) {
          await this.prisma.agentTask.create({
            data: {
              iteration_id: iterationId,
              type:         reco.type,
              payload:      { prompt_id: result.prompt_id, description: reco.description, effort: reco.effort, expected_impact: reco.expected_impact },
              status:       'pending',
            },
          });
          agentTaskCount++;
        } else {
          const category = TYPE_TO_CATEGORY[reco.type] ?? 'other';
          const platform = TYPE_TO_PLATFORM[reco.type] ?? null;
          await this.prisma.userTodo.create({
            data: {
              iteration_id:   iterationId,
              client_id:      iteration.client_id,
              priority:       reco.priority,
              category,
              title:          reco.description,
              action_text:    reco.description,
              platform,
              sample_content: null,
              is_done:        false,
            },
          });
          userTodoCount++;
        }
      }
    }

    this.logger.log(`Iteration ${iterationId}: created ${agentTaskCount} AgentTasks, ${userTodoCount} UserTodos`);
    return { agent_tasks: agentTaskCount, user_todos: userTodoCount };
  }

  async listTodos(clientId: string, user: RequestUser) {
    // Verify tenant access via a client lookup
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { tenant_id: true },
    });
    if (!client) throw new NotFoundException(`Client ${clientId} not found`);
    if (user.role !== 'super_admin' && client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.userTodo.findMany({
      where:   { client_id: clientId },
      orderBy: [{ priority: 'asc' }, { created_at: 'desc' }],
    });
  }

  async completeTodo(todoId: string, user: RequestUser) {
    const todo = await this.prisma.userTodo.findUnique({
      where:  { id: todoId },
      select: { id: true, client: { select: { tenant_id: true } } },
    });
    if (!todo) throw new NotFoundException(`UserTodo ${todoId} not found`);
    if (user.role !== 'super_admin' && todo.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.userTodo.update({
      where: { id: todoId },
      data:  { is_done: true },
    });
  }
}
```

- [ ] **Step 2: Run tests — expect all 6 to pass**

```bash
npx jest --testPathPattern=agent-actor --passWithNoTests
```

Expected: 6 tests pass, 0 failures.

- [ ] **Step 3: Commit**

```bash
git add app/agent-actor/agent-actor.service.ts app/agent-actor/__tests__/agent-actor.service.spec.ts
git commit -m "[TASK-016] feat: AgentActorService — classify recos into AgentTask/UserTodo"
```

---

## Task 5: Controller and module wiring

**Files:**
- Create: `app/agent-actor/agent-actor.controller.ts`
- Create: `app/agent-actor/agent-actor.module.ts`
- Modify: `app/app.module.ts`

- [ ] **Step 1: Create the controller**

```typescript
// app/agent-actor/agent-actor.controller.ts

import { Controller, Get, Param, Patch, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentActorService } from './agent-actor.service';

@Controller('agent-actor')
@UseGuards(JwtAuthGuard)
export class AgentActorController {
  constructor(private readonly agentActorService: AgentActorService) {}

  @Get('todos')
  listTodos(
    @Query('clientId') clientId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentActorService.listTodos(clientId, req.user);
  }

  @Patch('todos/:id/complete')
  completeTodo(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentActorService.completeTodo(id, req.user);
  }
}
```

Note: the `POST /:iterationId` trigger is intentionally omitted from the controller — it is called internally by the scheduler (TASK-014). `AgentActorService` is exported so the scheduler can inject it directly.

- [ ] **Step 2: Create the module**

```typescript
// app/agent-actor/agent-actor.module.ts

import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentActorController } from './agent-actor.controller';
import { AgentActorService } from './agent-actor.service';

@Module({
  imports:     [PrismaModule],
  controllers: [AgentActorController],
  providers:   [AgentActorService],
  exports:     [AgentActorService],
})
export class AgentActorModule {}
```

- [ ] **Step 3: Register in app.module.ts**

Add the import at the top of `app/app.module.ts`:
```typescript
import { AgentActorModule } from './agent-actor/agent-actor.module';
```

Add `AgentActorModule` to the `imports` array after `AgentRecoModule`:
```typescript
    AgentRecoModule,
    AgentActorModule,
```

- [ ] **Step 4: Run full test suite + tsc**

```bash
npx jest --testPathPattern=agent-actor --passWithNoTests
npx tsc --noEmit
```

Expected: 6 tests pass, 0 tsc errors.

- [ ] **Step 5: Commit**

```bash
git add app/agent-actor/agent-actor.controller.ts app/agent-actor/agent-actor.module.ts app/app.module.ts
git commit -m "[TASK-016] feat: AgentActorController + module registered in AppModule"
```

---

## Task 6: Final verification

- [ ] **Step 1: Run full jest suite (no regressions)**

```bash
npx jest --passWithNoTests
```

Expected: all existing tests pass + 6 new agent-actor tests pass.

- [ ] **Step 2: Run tsc**

```bash
npx tsc --noEmit
```

Expected: 0 errors.

- [ ] **Step 3: Confirm git log shows 4 new commits**

```bash
git log --oneline -5
```

Expected (most recent first):
```
[TASK-016] feat: AgentActorController + module registered in AppModule
[TASK-016] feat: AgentActorService — classify recos into AgentTask/UserTodo
[TASK-016] feat: agent-actor classification config
[TASK-016] feat: add AgentTask and UserTodo Prisma models
```
