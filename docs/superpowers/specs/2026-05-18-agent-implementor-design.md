# TASK-017 Agent Implementor — Design Spec
Date: 2026-05-18

## Overview

`app/agent-implementor/` processes `AgentTask` records created by agent-actor (TASK-016).
A human must approve each task before the agent executes it. All generated output
requires a second human approval before it can be published.

## Approval-Gated Execution Flow

```
AgentTask (status: pending)
        │
        ▼
POST /agent-implementor/tasks/:taskId/approve
        │  sets status = running, enqueues Bull job
        ▼
Bull processor: agent-tasks queue
        │
        ├─ content_generation → ContentAgentService.generateContent()
        │                        → ContentOutput (status: draft)
        │
        ├─ schema_update      → Claude Haiku
        │                        → JSON-LD schema text
        │
        └─ social_post_draft  → Claude Haiku
                                 → LinkedIn + Twitter text
        │
        ├─ success → AgentTask.status = done, AgentTask.output = { ... }
        └─ failure → AgentTask.status = failed, NotificationsService.create()
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/agent-implementor/tasks/:taskId/approve` | Approve and enqueue task |
| GET  | `/agent-implementor/tasks?iterationId=` | List AgentTasks for an iteration |

Access: `tenant_admin`, `client_manager` (tenant-scoped). `super_admin` bypasses tenant check.

## Prisma Schema Change

Add `output Json?` to `AgentTask`:
- `content_generation` stores `{ contentOutputId: string }`
- `schema_update` stores `{ schemaJson: string }`
- `social_post_draft` stores `{ linkedin: string, twitter: string }`

## Bull Queue

Queue name: `agent-tasks`
Job payload: `{ taskId: string }`
Processor reads full AgentTask from DB, executes, writes result back.
Concurrency: 1 (sequential, safe for DB writes).
Retries: 0 (failures set status = failed immediately, no silent retries).

## Task Processors

### content_generation
- Read `payload.prompt_id` and `iteration.client_id` from AgentTask
- Look up `client.tenant_id` for tenantId
- Call `ContentAgentService.generateContent(tenantId, { clientId, contentType: 'faq_page', targetPromptId })`
- Store `{ contentOutputId: output.id }` in `AgentTask.output`

### schema_update
- Read client details from iteration
- Prompt Claude Haiku: generate JSON-LD `Organization`/`LocalBusiness` schema for the client
- Store raw schema JSON string in `AgentTask.output.schemaJson`

### social_post_draft
- Read `payload.description` + client brand name from iteration
- Prompt Claude Haiku: write one LinkedIn post (≤300 chars) and one Twitter/X post (≤280 chars)
- Store `{ linkedin, twitter }` in `AgentTask.output`

## Failure Handling

On any processor error:
1. Set `AgentTask.status = failed`
2. Call `NotificationsService.create()` with:
   - `type: NotificationType.AGENT_TASK_FAILED` (add `AGENT_TASK_FAILED = 'agent_task_failed'` to the enum in `notifications.types.ts`)
   - `severity: NotificationSeverity.high`
   - `title`: "Agent task failed: {type}"
   - `deepLink`: `/agent-tasks/{taskId}`

## No Auto-Publish Guarantee

- `content_generation` output lands as `ContentOutput` with `status: draft` — same approval workflow as F-09
- `schema_update` and `social_post_draft` outputs are stored in `AgentTask.output` — UI (TASK-018) will expose them for human review
- Nothing is published or posted to any external system

## Files

```
app/agent-implementor/
  agent-implementor.module.ts
  agent-implementor.controller.ts
  agent-implementor.service.ts
  agent-implementor.processor.ts
  __tests__/
    agent-implementor.service.spec.ts
    agent-implementor.processor.spec.ts
prisma/schema/migrations/YYYYMMDD_add_agent_task_output/migration.sql
```

`app/app.module.ts` — register `AgentImplementorModule`

## Dependencies

- `@nestjs/bull` + `bull` (already in package.json from billing module)
- `ContentAgentModule` — imported for `ContentAgentService`
- `NotificationsModule` — imported for `NotificationsService`
- `PrismaModule`
- Anthropic SDK (already installed) for schema_update and social_post_draft

## Tests

- `agent-implementor.service.spec.ts`: approve happy path, idempotency guard (already-running task), access denied
- `agent-implementor.processor.spec.ts`: each of 3 task types succeeds, failure path sets status=failed and notifies
