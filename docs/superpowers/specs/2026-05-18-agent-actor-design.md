# TASK-016 — agent-actor: Classify Recommendations
**Date:** 2026-05-18  
**Status:** Approved  
**Scope:** New NestJS module `app/agent-actor/` + two new Prisma models

---

## 1. Purpose

After `agent-reco` (TASK-015) analyses competitor data and produces `AgentRecoResult` rows, `agent-actor` reads those rows and classifies each recommendation into one of two buckets:

- **auto_executable** — the system can act on it without human input → stored as `AgentTask`, picked up by `agent-implementor` (TASK-017)
- **manual_todo** — requires a human action → stored as `UserTodo`, displayed in the To-Do UI (TASK-018)

No LLM calls. Pure classification orchestrator.

---

## 2. Data Models

### AgentTask
```prisma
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
```

### UserTodo
```prisma
model UserTodo {
  id             String   @id @default(cuid())
  iteration_id   String
  client_id      String
  priority       Int      // 1 = high, 2 = medium, 3 = low
  category       String   // social_media | pr | content | aggregator | other
  title          String
  action_text    String
  platform       String?  // linkedin | twitter | google_business | etc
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

Both migrations are additive. No existing rows are affected.

---

## 3. Classification Config

Stored in `app/agent-actor/agent-actor.config.ts` — not inline in the service.

```ts
export const AUTO_EXECUTABLE_TYPES = [
  'content_generation',
  'schema_update',
  'social_post_draft',
];

export const MANUAL_TODO_TYPES = [
  'press_coverage',
  'talk_show',
  'directory_submission',
  'aggregator_profile',
];

// category map: recommendation type → UserTodo category
export const TYPE_TO_CATEGORY: Record<string, string> = {
  press_coverage:       'pr',
  talk_show:            'pr',
  directory_submission: 'aggregator',
  aggregator_profile:   'aggregator',
};

// Default for any type not in either list → manual_todo / category: other
```

---

## 4. Service Logic (`AgentActorService.classifyIteration`)

1. Load all `AgentRecoResult` rows for `iteration_id` (including `client_id` via `iteration.client_id`)
2. For each result, loop over its `recommendations` array
3. For each recommendation:
   - If `type` ∈ `AUTO_EXECUTABLE_TYPES` → upsert `AgentTask` (idempotent: skip if same `iteration_id` + `type` + `payload` hash already exists — use `@@unique` on `iteration_id + type + JSON payload` is impractical; instead check existence by `iteration_id` + `type` only if `status = pending/running` — simpler: just insert, let duplicates be handled by task processor)
   - Otherwise → create `UserTodo` with derived `category`, `title` from `description`, `action_text` from `description`, `priority` from `priority` field, `platform` from recommendation `type` mapping
4. Return `{ agent_tasks: number; user_todos: number }`

**Idempotency:** Before inserting, check if any `AgentTask`/`UserTodo` rows already exist for this `iteration_id`. If count > 0, skip entirely and return existing counts.

---

## 5. Controller Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/agent-actor/:iterationId` | Trigger classification (called by TASK-014 scheduler) |
| `GET`  | `/agent-actor/todos?clientId=xxx` | List UserTodo items for a client (used by TASK-018 UI) |
| `PATCH`| `/agent-actor/todos/:id/complete` | Mark a UserTodo as done |

All endpoints protected by `JwtAuthGuard` + tenant scoping.

---

## 6. Module Files

```
app/agent-actor/
  agent-actor.module.ts
  agent-actor.service.ts
  agent-actor.controller.ts
  agent-actor.config.ts
  __tests__/
    agent-actor.service.spec.ts
```

Registered in `app/app.module.ts`.

---

## 7. Tests

Unit tests in `agent-actor.service.spec.ts`:
- Classifies `content_generation` → `AgentTask`
- Classifies `press_coverage` → `UserTodo` with category `pr`
- Unknown type → `UserTodo` with category `other`
- Idempotency: second call on same iteration returns early
- Tenant isolation: throws `ForbiddenException` for wrong tenant

---

## 8. Out of Scope

- No LLM calls
- No Bull queue (agent-implementor handles execution)
- No frontend (TASK-018)
- No changes to existing modules
