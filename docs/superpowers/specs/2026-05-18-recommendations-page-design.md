# Recommendations Page Design
Date: 2026-05-18
Task: TASK-020

## Goal

Replace the existing `/dashboard/[clientId]/report` page with a full Recommendations page. The page reads from the 75 prompt-run answers already stored in DB, synthesizes competitive intelligence via agent-reco, and presents it in a tabbed UI with clear auto vs manual action split.

## User Flow

1. User creates a client with brand details (already done — TASK-012)
2. User clicks **Run Agent** on the report page
3. 25 agent prompts × 3 engines = 75 runs fire and store to DB
4. On completion: agent-reco → agent-actor fire automatically
5. Report page populates with Insights, Actions, To-Dos, History

## Page: `/dashboard/[clientId]/report`

### Header Bar
- Client brand name
- Iteration badge: `Iteration #N  •  Completed Xh ago`
- `[Run Agent]` button — triggers `POST /prompt-engine/clients/:id/run-agent`
- Status indicator: `running` (spinner) | `completed` | `no runs yet`

### Tabs: Insights | Actions | To-Dos | History

---

## Tab 1: Insights

Data source: `AgentRecoResult` rows for the latest completed iteration.

### Why They Rank Top (red card)
- Deduplicated `why_they_rank[]` strings across all prompt reco results
- Bullet list, icon: red alert circle

### Why You're Not Cited (yellow card)
- Deduplicated `why_we_are_low[]` strings across all prompt reco results
- Bullet list, icon: yellow warning

### Keywords to Target (chips)
- Extract from `recommendations[].description` where type = `content_gap` or `content_generation`
- Display as blue chip badges

### Competitors Found (badges)
- From `AgentRecoResult.competitors_found[]` deduplicated across all results
- Display as brand name badges with citation count from `BrandMention`

### Per-Prompt Breakdown (expandable rows)
- One row per `AgentRecoResult` (one per prompt)
- Collapsed: prompt text (from `Prompt.text`) + top competitor cited
- Expanded: full `why_they_rank`, `why_we_are_low`, `sentiment_summary`, all competitors found for that prompt

---

## Tab 2: Actions (Agent Tasks — needs approval)

Data source: `AgentTask` rows for the latest iteration (status: pending | running | done | failed).

### Each card shows:
- Task type icon + human label:
  - `content_generation` → "Generate FAQ page"
  - `schema_update` → "Add schema markup"
  - `social_post_draft` → "Draft social post"
- Description from `payload.description`
- Impact badge (from `payload.expected_impact`): High | Medium | Low
- Effort badge: Low | Medium | High
- Status pill
- `[Approve & Run]` button (only when status = pending) → `POST /agent-implementor/tasks/:id/approve`
- `[Dismiss]` button (only when status = pending) → sets status to dismissed (new status)

### Empty state: "No automatic actions for this run"

---

## Tab 3: To-Dos (Manual — user does themselves)

Data source: `UserTodo` rows for the latest iteration (`is_done: false`).

### Filters
- Category tabs: All | Social | PR | Content | Aggregator | Other
- Priority filter: All | High | Medium | Low

### Each card (existing `TodoCard` component):
- Priority badge (High/Medium/Low)
- Platform badge (LinkedIn, etc.)
- Title + action_text
- **Sample content** (expandable + copy button) — `sample_content` field
- [Mark done] button

### Fix: populate `sample_content`
Currently `AgentActorService` sets `sample_content: null` always.
Fix: for `social_media_post` and `social_post_draft` todos, pass `reco.description` as `sample_content`. Agent-reco must also be updated to include post text in the description for these types.

---

## Tab 4: History

Data source: `PromptIteration` rows for this client, ordered by `iteration_number desc`.

### Table columns:
- Run # 
- Date
- Status (completed / running / failed)
- Prompts run (count of PromptRun rows)
- Top competitor (brand with most BrandMentions for that iteration)
- Your citations (BrandMention count for client brand)

### Row click: loads that iteration's data into Insights/Actions/To-Dos tabs

---

## Backend Changes Required

### 1. `AgentReportService.getReport()` — extend response shape

Add to response:
```typescript
{
  // existing fields...
  why_we_are_low:     string[];       // deduplicated from AgentRecoResult
  keywords:           string[];       // extracted from content_gap/content_generation recommendations
  competitors_found:  string[];       // deduplicated from AgentRecoResult.competitors_found
  per_prompt: {
    prompt_id:         string;
    prompt_text:       string;
    competitors_found: string[];
    why_they_rank:     string[];
    why_we_are_low:    string[];
    sentiment_summary: string;
    top_competitor:    string | null;
  }[];
  iteration_history: {
    id:              string;
    iteration_number: number;
    started_at:      Date;
    status:          string;
    prompt_run_count: number;
    top_competitor:  string | null;
    your_citations:  number;
  }[];
}
```

### 2. `AgentReportService` — add `getForIteration(iterationId, clientId)` method

Used when user clicks a row in History tab to load a past iteration.

### 3. `AgentActorService` — populate `sample_content`

For `social_media_post` and `social_post_draft` types, set `sample_content` to the recommendation description (the LLM already writes post text there).

### 4. `AgentTask` — add `dismissed` status

Prisma migration: add `dismissed` to `AgentTaskStatus` enum.
Controller: `PATCH /agent-implementor/tasks/:id/dismiss` endpoint.

### 5. Frontend API route `/api/agent-report/[clientId]/route.ts`

- `GET ?iterationId=<id>` — load specific iteration
- `GET` (no param) — load latest iteration

---

## Frontend Files

### Modified
- `frontend/app/dashboard/[clientId]/report/page.tsx` — server component, fetch latest report
- `frontend/app/dashboard/[clientId]/report/ReportClient.tsx` — full rebuild with tabs

### New
- `frontend/components/report/InsightsTab.tsx`
- `frontend/components/report/ActionsTab.tsx`
- `frontend/components/report/HistoryTab.tsx`
- `frontend/lib/types.ts` — extend `AgentReport` type

### Reused
- `frontend/components/todos/TodoCard.tsx` — used in To-Dos tab as-is
- `frontend/components/todos/TodosClient.tsx` — retired (merged into report page)

---

## Auto vs Manual Summary

| What | Who Does It | Trigger |
|------|------------|---------|
| Run 75 prompts | Agent (automatic) | User clicks Run Agent |
| Analyze answers → AgentRecoResult | Agent (automatic) | After iteration completes |
| Classify → AgentTasks + UserTodos | Agent (automatic) | After reco completes |
| content_generation task | Agent | User clicks Approve |
| schema_update task | Agent | User clicks Approve |
| social_post_draft task | Agent | User clicks Approve |
| LinkedIn post | User manually | To-Do card with copy text |
| Press coverage / PR | User manually | To-Do card with instructions |
| Directory submission | User manually | To-Do card with instructions |
| Aggregator profile update | User manually | To-Do card with instructions |

---

## Out of Scope (TASK-020)
- Prompt evolution (Step 11) — deferred
- Email notifications on iteration complete — use existing notifications module
- Exporting report as PDF
