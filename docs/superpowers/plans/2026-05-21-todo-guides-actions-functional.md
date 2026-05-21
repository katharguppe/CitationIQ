# Todo Detailed Guides + Actions Fully Functional Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Populate `sample_content` on every UserTodo with a detailed actionable guide (via Claude Haiku), and make all AgentTask types functional in the implementor processor.

**Architecture:** agent-actor classifies recommendations → for each UserTodo, calls Claude Haiku with a type-specific prompt → saves detailed guide to `sample_content`. For Actions, the processor gains handlers for `schema_markup`, `pr_outreach`, `review_request`; unmappable types (`aggregator_profile`, `entity_creation`) are rerouted to UserTodo instead of AgentTask.

**Tech Stack:** NestJS, Anthropic SDK (claude-haiku-4-5-20251001), Prisma, TypeScript 5.x

---

## File Map

| File | Action | Purpose |
|------|--------|---------|
| `app/agent-actor/todo-guide.prompts.ts` | **Create** | Prompt templates for all 11 todo types |
| `app/agent-actor/agent-actor.config.ts` | **Modify** | Add missing AUTO_EXECUTABLE_TYPES + type/platform mappings |
| `app/agent-actor/agent-actor.service.ts` | **Modify** | Inject Anthropic, call Haiku per todo, save to sample_content |
| `app/agent-actor/agent-actor.module.ts` | **Modify** | No change needed (Anthropic instantiated directly, not injected) |
| `app/agent-implementor/agent-implementor.processor.ts` | **Modify** | Add handlers for schema_markup, pr_outreach, review_request |

---

## Task 1: Prompt templates file

**Files:**
- Create: `app/agent-actor/todo-guide.prompts.ts`

- [ ] **Step 1: Create the file with all 11 templates**

```typescript
// app/agent-actor/todo-guide.prompts.ts

export interface TodoGuideContext {
  brandName:  string;
  city:       string;
  vertical:   string;
  title:      string;
  platform:   string | null;
  category:   string;
}

export function buildTodoGuidePrompt(ctx: TodoGuideContext): string {
  const { brandName, city, vertical, title, platform, category } = ctx;

  if (category === 'social_media') {
    if (platform === 'instagram_reel') {
      return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Instagram Reel guide. Return EXACTLY this structure (no extra text):

SCRIPT:
[Scene 1 - 0-5s]: <action/dialogue>
[Scene 2 - 5-15s]: <action/dialogue>
[Scene 3 - 15-25s]: <action/dialogue>
[Scene 4 - 25-30s]: call to action

MUSIC SUGGESTION:
<genre and mood, e.g. "Upbeat corporate pop, 120 BPM">

CAPTION:
<full caption text, 2-3 lines>

HASHTAGS:
<10-15 relevant hashtags>

THUMBNAIL:
<describe the thumbnail image in one sentence>`;
    }

    if (platform === 'twitter' || platform === 'x') {
      return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Twitter/X post guide. Return EXACTLY this structure (no extra text):

TWEET:
<exact tweet text, strictly under 280 characters>

HASHTAGS:
<3-5 hashtags to append>

IMAGE:
<Yes/No — if Yes, describe the image in one sentence>

BEST TIME:
<day and time in IST>`;
    }

    // Default: LinkedIn
    return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed LinkedIn post guide. Return EXACTLY this structure (no extra text):

POST:
<full LinkedIn post text, 150-200 words, professional tone, first-person brand voice>

IMAGE SUGGESTION:
<describe the image: type (photo/infographic/carousel), format (landscape/square), subject>

HASHTAGS:
<5-8 relevant hashtags>

BEST TIME TO POST:
<day and time in IST, e.g. Tuesday 9AM IST>

TIP:
<one platform-specific tip to boost reach>`;
  }

  if (category === 'pr') {
    if (ctx.category === 'pr' && title.toLowerCase().includes('award')) {
      return `You are a PR strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed award application guide. Return EXACTLY this structure (no extra text):

AWARD NAME:
<specific Indian real estate / business award name, e.g. CREDAI Excellence Awards 2026>

ORGANISER:
<organising body name>

DEADLINE:
<approximate application window, e.g. "Usually August-September annually">

WHAT TO SUBMIT:
1. <document/material>
2. <document/material>
3. <document/material>

WHY THIS HELPS AI CITATIONS:
<2 sentences explaining how award recognition improves AI engine trust signals>

HOW TO APPLY:
<step-by-step in 3-4 steps>`;
    }

    return `You are a PR strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed PR pitch guide. Return EXACTLY this structure (no extra text):

TARGET PUBLICATION:
<specific Indian publication, e.g. Economic Times Real Estate, Business Standard, Mint>

STORY ANGLE:
<one compelling sentence summarising the news hook>

EMAIL SUBJECT LINE:
<email subject for journalist outreach>

EMAIL PITCH:
<full email pitch, 100-120 words, inverted pyramid, factual>

JOURNALIST CONTACT APPROACH:
<LinkedIn or email approach tip>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'aggregator') {
    return `You are a digital marketing strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed aggregator profile update guide. Return EXACTLY this structure (no extra text):

PLATFORM:
<specific platform name, e.g. 99acres, MagicBricks, Housing.com, JustDial>

PROFILE URL:
<where to find/create the profile>

DESCRIPTION TO USE:
<100-120 word optimised business description for this platform>

FIELDS TO FILL:
1. <field name>: <what to enter>
2. <field name>: <what to enter>
3. <field name>: <what to enter>
4. <field name>: <what to enter>
5. <field name>: <what to enter>

PHOTOS TO UPLOAD:
- <photo type and description>
- <photo type and description>
- <photo type and description>

CERTIFICATIONS TO ADD:
<list relevant certifications>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'content') {
    return `You are an AEO content strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed webpage improvement or content creation guide. Return EXACTLY this structure (no extra text):

PAGE TO CREATE OR IMPROVE:
<page title and URL slug, e.g. /faq-commercial-real-estate-bangalore>

CONTENT OUTLINE:
1. <section heading>: <what to write>
2. <section heading>: <what to write>
3. <section heading>: <what to write>

SCHEMA TO ADD:
<schema type and why, e.g. FAQPage JSON-LD — required for AI engine FAQ citations>

SPECIFIC HTML CHANGES:
- <element>: <change, e.g. "H1: Change to 'Fidelitus Corp — Commercial Real Estate Bangalore'">
- <element>: <change>
- <element>: <change>

WHY THIS HELPS AI CITATIONS:
<2 sentences>`;
  }

  if (category === 'review') {
    return `You are a reputation strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed review request guide. Return EXACTLY this structure (no extra text):

TARGET PLATFORMS:
1. <platform name and URL>
2. <platform name and URL>
3. <platform name and URL>

WHATSAPP TEMPLATE:
<full WhatsApp message template, friendly tone, under 100 words>

EMAIL TEMPLATE:
Subject: <subject line>
Body: <full email body, under 80 words>

QR CODE:
<which platform to link QR code to and why>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'entity') {
    return `You are a knowledge graph strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Wikipedia/Wikidata entity creation guide. Return EXACTLY this structure (no extra text):

WIKIPEDIA NOTABILITY CHECK:
<Yes/No with brief reason>

WIKIDATA ITEM TO CREATE:
Entity type: <e.g. business, organisation>
Required fields:
- instance of: <Wikidata Q value>
- name: ${brandName}
- country: India
- city: ${city}
- industry: <Wikidata Q value>
- website: <website>
- founded: <year if known>

SUBMISSION STEPS:
1. <step>
2. <step>
3. <step>

WHY THIS HELPS AI CITATIONS:
<2 sentences>`;
  }

  // Fallback for 'other' or unknown category
  return `You are a digital marketing strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Provide a detailed, actionable step-by-step guide to complete this task. Be specific — include exact text, URLs, platform names, and concrete actions. Format clearly with numbered steps. End with one sentence explaining how this improves AI engine citations for ${brandName}.`;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd D:/staging/aeo-suite && npx tsc --noEmit 2>&1 | head -20
```
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add app/agent-actor/todo-guide.prompts.ts
git commit -m "[TASK-019] feat: add todo guide prompt templates for all 11 todo types"
```

---

## Task 2: Update agent-actor config

**Files:**
- Modify: `app/agent-actor/agent-actor.config.ts`

- [ ] **Step 1: Replace the file contents**

```typescript
// app/agent-actor/agent-actor.config.ts

// Types the processor can auto-execute
export const AUTO_EXECUTABLE_TYPES: string[] = [
  'content_generation',
  'schema_update',
  'schema_markup',      // Groq alias for schema_update
  'social_post_draft',
  'pr_outreach',
  'review_request',
];

export const TYPE_TO_CATEGORY: Record<string, string> = {
  press_coverage:       'pr',
  talk_show:            'pr',
  pr_outreach:          'pr',
  directory_submission: 'aggregator',
  aggregator_profile:   'aggregator',
  social_media_post:    'social_media',
  social_post_draft:    'social_media',
  content_gap:          'content',
  content_generation:   'content',
  entity_creation:      'entity',
  review_request:       'review',
  awards:               'pr',
  reddit_reply:         'social_media',
};

export const TYPE_TO_PLATFORM: Record<string, string> = {
  social_media_post:    'linkedin',
  social_post_draft:    'linkedin',
  talk_show:            'linkedin',
  reddit_reply:         'reddit',
};
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd D:/staging/aeo-suite && npx tsc --noEmit 2>&1 | head -20
```
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add app/agent-actor/agent-actor.config.ts
git commit -m "[TASK-019] feat: add missing AUTO_EXECUTABLE_TYPES and type/platform mappings"
```

---

## Task 3: Populate sample_content in agent-actor service

**Files:**
- Modify: `app/agent-actor/agent-actor.service.ts`
- Modify: `app/agent-actor/agent-actor.module.ts`

This task adds Claude Haiku calls after creating each UserTodo, saving the generated guide to `sample_content`.

- [ ] **Step 1: Replace agent-actor.service.ts**

```typescript
// app/agent-actor/agent-actor.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AUTO_EXECUTABLE_TYPES, TYPE_TO_CATEGORY, TYPE_TO_PLATFORM } from './agent-actor.config';
import { buildTodoGuidePrompt } from './todo-guide.prompts';

const HAIKU_MODEL = 'claude-haiku-4-5-20251001';

interface Recommendation {
  type: string;
  priority: number;
  description: string;
  effort: string;
  expected_impact: string;
}

@Injectable()
export class AgentActorService {
  private readonly logger  = new Logger(AgentActorService.name);
  private readonly anthropic = new Anthropic({ apiKey: process.env['ANTHROPIC_API_KEY'] });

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
    return this.runClassification(iterationId);
  }

  async classifyIterationInternal(iterationId: string): Promise<{ agent_tasks: number; user_todos: number }> {
    const exists = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: { id: true },
    });
    if (!exists) {
      this.logger.warn(`classifyIterationInternal: iteration ${iterationId} not found`);
      return { agent_tasks: 0, user_todos: 0 };
    }
    return this.runClassification(iterationId);
  }

  private async runClassification(iterationId: string): Promise<{ agent_tasks: number; user_todos: number }> {
    // Idempotency guard
    const [existingTasks, existingTodos] = await Promise.all([
      this.prisma.agentTask.count({ where: { iteration_id: iterationId } }),
      this.prisma.userTodo.count({ where: { iteration_id: iterationId } }),
    ]);
    if (existingTasks > 0 || existingTodos > 0) {
      this.logger.log(`Iteration ${iterationId} already classified — skipping`);
      return { agent_tasks: existingTasks, user_todos: existingTodos };
    }

    const iterationRow = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: {
        client_id: true,
        client: {
          select: {
            brand_name: true,
            city: true,
            vertical: { select: { name: true } },
          },
        },
      },
    });
    const clientId   = iterationRow?.client_id ?? '';
    const brandName  = iterationRow?.client.brand_name ?? 'Unknown Brand';
    const city       = iterationRow?.client.city ?? 'India';
    const vertical   = iterationRow?.client.vertical?.name ?? 'general';

    const recoResults = await this.prisma.agentRecoResult.findMany({
      where: { iteration_id: iterationId },
    });

    let agentTaskCount = 0;
    let userTodoCount  = 0;

    const seenTodoTitles = new Set<string>();
    const seenTaskKeys   = new Set<string>();

    // Collect todos to generate guides for in parallel
    const todoGuideJobs: Array<{
      todoId: string;
      type: string;
      title: string;
      platform: string | null;
      category: string;
    }> = [];

    for (const result of recoResults) {
      const recommendations = result.recommendations as unknown as Recommendation[];
      for (const reco of recommendations) {
        if (AUTO_EXECUTABLE_TYPES.includes(reco.type)) {
          const taskKey = `${reco.type}:${reco.description.trim().toLowerCase()}`;
          if (seenTaskKeys.has(taskKey)) continue;
          seenTaskKeys.add(taskKey);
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
          const titleKey = reco.description.trim().toLowerCase();
          if (seenTodoTitles.has(titleKey)) continue;
          seenTodoTitles.add(titleKey);

          const category = TYPE_TO_CATEGORY[reco.type] ?? 'other';
          const platform = TYPE_TO_PLATFORM[reco.type] ?? null;

          const todo = await this.prisma.userTodo.create({
            data: {
              iteration_id:   iterationId,
              client_id:      clientId,
              priority:       reco.priority,
              category,
              title:          reco.description,
              action_text:    reco.description,
              platform,
              sample_content: null, // filled below
              is_done:        false,
            },
          });
          userTodoCount++;
          todoGuideJobs.push({ todoId: todo.id, type: reco.type, title: reco.description, platform, category });
        }
      }
    }

    this.logger.log(`Iteration ${iterationId}: created ${agentTaskCount} AgentTasks, ${userTodoCount} UserTodos`);

    // Generate detailed guides for all todos in parallel — non-blocking, failures are silent
    if (todoGuideJobs.length > 0) {
      this.generateTodoGuides(todoGuideJobs, { brandName, city, vertical }).catch((err: Error) =>
        this.logger.error(`Todo guide generation failed for iteration ${iterationId}: ${err.message}`),
      );
    }

    return { agent_tasks: agentTaskCount, user_todos: userTodoCount };
  }

  private async generateTodoGuides(
    jobs: Array<{ todoId: string; type: string; title: string; platform: string | null; category: string }>,
    ctx: { brandName: string; city: string; vertical: string },
  ): Promise<void> {
    const results = await Promise.allSettled(
      jobs.map(async (job) => {
        const prompt = buildTodoGuidePrompt({
          brandName: ctx.brandName,
          city:      ctx.city,
          vertical:  ctx.vertical,
          title:     job.title,
          platform:  job.platform,
          category:  job.category,
        });

        const response = await this.anthropic.messages.create({
          model:      HAIKU_MODEL,
          max_tokens: 600,
          messages:   [{ role: 'user', content: prompt }],
        });

        const guide = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
        if (!guide) return;

        await this.prisma.userTodo.update({
          where: { id: job.todoId },
          data:  { sample_content: guide },
        });
        this.logger.log(`Guide generated for todo ${job.todoId} (${job.category})`);
      }),
    );

    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) this.logger.warn(`${failed}/${jobs.length} todo guides failed to generate`);
  }

  async listTodos(clientId: string, user: RequestUser) {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { tenant_id: true },
    });
    if (!client) throw new NotFoundException(`Client ${clientId} not found`);
    if (user.role !== 'super_admin' && client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.userTodo.findMany({
      where:   { client_id: clientId, is_done: false },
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

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd D:/staging/aeo-suite && npx tsc --noEmit 2>&1 | head -20
```
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add app/agent-actor/agent-actor.service.ts
git commit -m "[TASK-019] feat: generate Claude Haiku detailed guides for all UserTodos"
```

---

## Task 4: Add missing handlers to agent-implementor processor

**Files:**
- Modify: `app/agent-implementor/agent-implementor.processor.ts`

Add handlers for `schema_markup` (alias for schema_update), `pr_outreach` (generates press release draft), `review_request` (generates WhatsApp + email templates).

- [ ] **Step 1: Replace the execute method's type dispatch block**

Find this block in `agent-implementor.processor.ts`:

```typescript
      if (task.type === 'content_generation') {
        output = await this.runContentGeneration(tenantId, client.id, payload);
      } else if (task.type === 'schema_update') {
        output = await this.runSchemaUpdate(client);
      } else if (task.type === 'social_post_draft') {
        output = await this.runSocialPostDraft(client.brand_name, payload.description);
      } else {
        throw new Error(`Unknown task type: ${task.type}`);
      }
```

Replace with:

```typescript
      if (task.type === 'content_generation') {
        output = await this.runContentGeneration(tenantId, client.id, payload);
      } else if (task.type === 'schema_update' || task.type === 'schema_markup') {
        output = await this.runSchemaUpdate(client);
      } else if (task.type === 'social_post_draft') {
        output = await this.runSocialPostDraft(client.brand_name, payload.description);
      } else if (task.type === 'pr_outreach') {
        output = await this.runPrOutreach(client.brand_name, client.vertical.name, client.city, payload.description);
      } else if (task.type === 'review_request') {
        output = await this.runReviewRequest(client.brand_name, client.city, client.vertical.name);
      } else {
        throw new Error(`Unknown task type: ${task.type}`);
      }
```

- [ ] **Step 2: Add the two new private methods at the bottom of the class (before the closing `}`)**

```typescript
  private async runPrOutreach(
    brandName: string,
    vertical: string,
    city: string,
    description: string,
  ): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model:      AGENT_HAIKU_MODEL,
      max_tokens: 800,
      messages: [
        {
          role: 'user',
          content: `Write a press release draft for ${brandName}, a ${vertical} company in ${city}.
Topic: ${description}

Return EXACTLY this structure:

HEADLINE:
<compelling press release headline>

SUBHEADLINE:
<one supporting sentence>

BODY:
<3 short paragraphs, inverted pyramid, factual, 150-200 words total>

QUOTE:
"<spokesperson quote>" — [Name], [Title], ${brandName}

BOILERPLATE:
<2-sentence company description for end of press release>

TARGET PUBLICATIONS:
1. <Indian publication name>
2. <Indian publication name>
3. <Indian publication name>`,
        },
      ],
    });
    const draft = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { pressReleaseDraft: draft };
  }

  private async runReviewRequest(
    brandName: string,
    city: string,
    vertical: string,
  ): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model:      AGENT_HAIKU_MODEL,
      max_tokens: 600,
      messages: [
        {
          role: 'user',
          content: `Write review request templates for ${brandName}, a ${vertical} company in ${city}.

Return EXACTLY this structure:

WHATSAPP TEMPLATE:
<friendly WhatsApp message asking for a review, under 80 words, include a placeholder [CUSTOMER_NAME]>

EMAIL SUBJECT:
<email subject line>

EMAIL BODY:
<email body, under 80 words, professional but warm, include [CUSTOMER_NAME] placeholder>

TARGET PLATFORMS:
1. Google Business Profile
2. <vertical-specific platform 1>
3. <vertical-specific platform 2>

TIP:
<one sentence on when to send these for best results>`,
        },
      ],
    });
    const templates = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { reviewRequestTemplates: templates };
  }
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd D:/staging/aeo-suite && npx tsc --noEmit 2>&1 | head -20
```
Expected: no errors

- [ ] **Step 4: Commit**

```bash
git add app/agent-implementor/agent-implementor.processor.ts
git commit -m "[TASK-019] feat: add pr_outreach and review_request handlers to agent implementor"
```

---

## Task 5: Backfill guides for existing todos + verify end-to-end

**Files:**
- No file changes — this is a verification + manual backfill step

- [ ] **Step 1: Check existing todos have null sample_content**

```bash
cd D:/staging/aeo-suite && node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.userTodo.count({ where: { sample_content: null } }).then(n => { console.log('Todos with no guide:', n); p.\$disconnect(); });
"
```

- [ ] **Step 2: Run Agent again to trigger fresh classification with guides**

Go to the Recommendations page → click **Run Agent**. Watch backend logs for:
```
Guide generated for todo <id> (social_media)
Guide generated for todo <id> (pr)
...
```

- [ ] **Step 3: Verify TodoCard shows "Show sample content" button**

Open To-Dos tab → each card should show a "Show sample content" chevron → click it → detailed guide appears.

- [ ] **Step 4: Verify Actions tab — approve a schema_markup task**

Click **Approve & Run** on a schema_markup action → status changes to `running` → backend log shows `AgentTask <id> (schema_markup) completed` → status changes to `done`.

- [ ] **Step 5: Final TypeScript check**

```bash
cd D:/staging/aeo-suite && npx tsc --noEmit 2>&1 | head -20
```
Expected: no errors

- [ ] **Step 6: Final commit**

```bash
git add -A
git commit -m "[TASK-019] feat: todo detailed guides + fully functional action types complete"
```
