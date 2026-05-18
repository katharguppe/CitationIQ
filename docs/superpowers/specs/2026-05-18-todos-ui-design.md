# TASK-018 — To-Do List UI Design
Date: 2026-05-18

## What This Page Does

After the agent analyses brand performance and classifies recommendations, it creates
UserTodo records — manual actions the human user must complete (post on LinkedIn,
submit to a directory, pitch a PR outlet, etc.). This page displays those todos as an
actionable checklist. Auto-executed actions (AgentTask) are handled by the system and
do not appear here.

---

## Route

```
/dashboard/[clientId]/todos
```

---

## Architecture

Same server-component + client-component split used by every other [clientId] page.

```
page.tsx              (server component — SSR fetch, passes initial data)
└── TodosClient.tsx   ('use client' — SWR polling, tabs, filter, card list)
      └── TodoCard.tsx  (single card — expand/copy/done)
```

Two new Next.js API proxy routes (same pattern as existing proxies):
- `app/api/agent-actor/todos/route.ts`              → GET  /agent-actor/todos?clientId=xxx
- `app/api/agent-actor/todos/[id]/complete/route.ts` → PATCH /agent-actor/todos/:id/complete

No backend changes — both endpoints exist and are live.

---

## Data Model (UserTodo)

```
id             String
iteration_id   String
client_id      String
priority       Int      // 1 = High, 2 = Medium, 3 = Low
category       String   // social_media | pr | content | aggregator | other
title          String
action_text    String
platform       String?  // e.g. "linkedin" — nullable
sample_content String?  // ready-to-use copy — nullable
is_done        Boolean
created_at     DateTime
```

---

## UI Layout

```
/dashboard/[clientId]/todos

┌─ Category Tabs ──────────────────────────────────────────────┐
│  All | Social Media | PR | Content | Aggregator | Other      │
├─ Priority Filter Chips ──────────────────────────────────────┤
│  [All]  [High]  [Medium]  [Low]                              │
├─ Todo Cards ─────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────┐   │
│  │ [High] [linkedin]  Title                  [Mark done] │   │
│  │ action_text                                           │   │
│  │ ▶ Show sample content                                 │   │
│  └───────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────┘
```

### Card Details
- **Priority badge**: High = red, Medium = amber, Low = slate
- **Platform badge**: small text badge, only rendered when `platform` is not null
- **title**: headline of the action
- **action_text**: one-line description of what to do
- **sample_content**: collapsed by default; "Show sample content" expands a
  pre-formatted box with a "Copy" button (copies to clipboard via navigator.clipboard)
- **Mark as done**: optimistic remove from list → PATCH fires in background →
  on error SWR revalidates to restore

### Empty State
"No pending to-dos for this category" with a CheckCircle icon.

---

## Filtering Logic

Client-side only — no extra API calls.

1. Category tab selects which `category` values to show (All = no filter)
2. Priority chips further filter within the tab result
3. Filters are independent — changing tab resets priority to All

---

## Data Flow

1. `page.tsx` reads `aeo_access_token` cookie → calls `GET /api/agent-actor/todos?clientId=xxx`
2. On error, passes empty array (SWR will retry)
3. `TodosClient` mounts with `fallbackData: initial`, `refreshInterval: 60_000`
4. "Mark as done":
   - Optimistic: `mutate(data.filter(t => t.id !== id), false)`
   - Fire: `PATCH /api/agent-actor/todos/:id/complete`
   - On error: `mutate()` (revalidate from server)

---

## Sidebar Change

Add one entry to the `sections` array in `frontend/components/layout/Sidebar.tsx`:

```ts
{ href: 'todos', label: 'Action Items', icon: CheckSquare }
```

Import `CheckSquare` from `lucide-react`.

---

## New Files

| File | Purpose |
|------|---------|
| `frontend/app/dashboard/[clientId]/todos/page.tsx` | Server component, SSR fetch |
| `frontend/app/dashboard/[clientId]/todos/TodosClient.tsx` | Client component, SWR, tabs, filter |
| `frontend/components/todos/TodoCard.tsx` | Single todo card |
| `frontend/app/api/agent-actor/todos/route.ts` | GET proxy |
| `frontend/app/api/agent-actor/todos/[id]/complete/route.ts` | PATCH proxy |
| `frontend/lib/types.ts` | Add `UserTodo` type |
| `frontend/components/layout/Sidebar.tsx` | Add Action Items nav link |

---

## Types to Add (frontend/lib/types.ts)

```ts
export type TodoCategory = 'social_media' | 'pr' | 'content' | 'aggregator' | 'other';
export type TodoPriority = 1 | 2 | 3;

export interface UserTodo {
  id:             string;
  iteration_id:   string;
  client_id:      string;
  priority:       TodoPriority;
  category:       TodoCategory;
  title:          string;
  action_text:    string;
  platform:       string | null;
  sample_content: string | null;
  is_done:        boolean;
  created_at:     string;
}
```

---

## Constraints

- shadcn/ui Card, Badge, Button only — no new UI libraries
- No backend changes
- Follow existing [clientId] page patterns exactly
- SSR initial load + SWR 60s polling
