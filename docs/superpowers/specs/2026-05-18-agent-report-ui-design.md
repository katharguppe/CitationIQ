# TASK-019 — Agent Report UI Design
Date: 2026-05-18

## What This Page Does

After every agent run, this page shows the user the complete picture in one place:
overall performance summary, sources the agent checked, why competitors are ranking
higher, what the system will auto-fix, and what the user needs to do manually.

---

## Route

```
/dashboard/[clientId]/report
```

---

## Layout

Single scrollable page. Five sections stacked top to bottom.

```
┌─ Section 1: Overall Summary ────────────────────────────┐
│  Run #3 · 18 May 2026 · 10 prompts                      │
│  Your citations: 3   Competitor: Salesforce 9, HubSpot 6│
│  Engines: ChatGPT, Perplexity, Gemini                   │
├─ Section 2: Sources the Agent Looked At ────────────────┤
│  domain.com  DA: 72  FAQ schema: Yes                    │
│  competitor.io  DA: 55  FAQ schema: No                  │
├─ Section 3: Why Competitors Are on Top ─────────────────┤
│  • They have structured FAQ schema on key pages         │
│  • Higher domain authority from PR coverage             │
│  • Consistent LinkedIn presence with keyword-rich posts │
├─ Section 4: What the System Will Do Automatically ──────┤
│  ✦ Generate FAQ page      [Pending]  [Approve]          │
│  ✦ Update schema markup   [Running…]                    │
│  ✦ Draft LinkedIn post    [Done ✓]                      │
├─ Section 5: What YOU Need to Do ────────────────────────┤
│  (TodoCard list filtered to this iteration)             │
└─────────────────────────────────────────────────────────┘
```

---

## New Backend Endpoint

One new endpoint aggregates all data for the page:

```
GET /agent-report/clients/:clientId
```

Response shape:

```ts
{
  iteration: {
    id:               string;
    iteration_number: number;
    started_at:       string;
    status:           string;
  };
  summary: {
    total_prompts:   number;
    your_citations:  number;
    competitors:     { name: string; count: number }[];  // top 5, sorted desc
    engines:         string[];
  };
  sources: {
    url:                   string;
    domain:                string;
    domain_authority_score: number | null;
    has_faq_schema:        boolean;
  }[];
  why_competitors_rank: string[];   // deduplicated from all AgentRecoResult.why_they_rank
  agent_tasks: {
    id:      string;
    type:    string;
    status:  string;   // pending | running | done | failed
    payload: object;
  }[];
  user_todos: UserTodo[];           // pending only (is_done: false)
}
```

Logic:
1. Find the latest `PromptIteration` for `client_id` ordered by `iteration_number DESC`
2. Count `PromptRun` rows for that iteration → `total_prompts`
3. Count `BrandMention` rows grouped by `brand_name` for that iteration → `your_citations` + `competitors`
4. Collect distinct `engine` values from `PromptRun` rows → `engines`
5. Load `CitationSource` rows joined via `BrandMention.cited_url` for that iteration → `sources`
6. Load all `AgentRecoResult` for that iteration, flatten and deduplicate `why_they_rank` → `why_competitors_rank`
7. Load `AgentTask` for that iteration
8. Load `UserTodo` for `client_id` where `is_done: false` and `iteration_id` matches

New module: `app/agent-report/` with controller + service.

---

## Frontend Architecture

```
frontend/app/dashboard/[clientId]/report/page.tsx        (server component)
frontend/app/dashboard/[clientId]/report/ReportClient.tsx ('use client')
frontend/app/api/agent-report/[clientId]/route.ts        (GET proxy)
frontend/app/api/agent-implementor/tasks/[id]/approve/route.ts  (POST proxy)
frontend/lib/types.ts                                    (add AgentReport type)
frontend/components/layout/Sidebar.tsx                   (add nav link)
```

`page.tsx` SSR-fetches `/agent-report/clients/:clientId`, passes full data to
`ReportClient`. No SWR polling needed — user manually refreshes after running prompts.
Re-fetch on Approve click (mutate agent_tasks section only).

---

## Section Details

### Section 1 — Overall Summary
- Run number + date + total prompts
- Your citation count as a stat card
- Top 5 competitors as stat cards (name + count), sorted by count desc
- Engine pills (ChatGPT, Perplexity, Gemini etc.)
- If no iteration exists yet: "No agent runs yet — run prompts to generate a report"

### Section 2 — Sources the Agent Looked At
- Table/list: domain, DA score, FAQ schema yes/no
- Empty state: "No sources found for this run"

### Section 3 — Why Competitors Are on Top
- Bulleted list of deduplicated `why_they_rank` strings
- Empty state: "No analysis available yet"

### Section 4 — What the System Will Do Automatically
- One row per AgentTask: type label, status badge, Approve button (pending only)
- Approve button calls `POST /agent-implementor/tasks/:id/approve`
- After approve: re-fetch agent_tasks section to update status
- Status colours: pending=amber, running=blue, done=green, failed=red
- Empty state: "No automatic tasks for this run"

### Section 5 — What YOU Need to Do
- Reuses `TodoCard` component from TASK-018
- Shows `user_todos` from the report response
- Empty state: "No manual actions for this run"

---

## Sidebar Change

Add to `sections` array in `frontend/components/Sidebar.tsx`:

```ts
{ href: 'report', label: 'Agent Report', icon: ClipboardList }
```

Import `ClipboardList` from `lucide-react`.

---

## AgentTask Type Labels

```ts
const TASK_TYPE_LABEL: Record<string, string> = {
  content_generation: 'Generate content',
  schema_update:      'Update schema markup',
  social_post_draft:  'Draft social post',
};
```

---

## New Types (frontend/lib/types.ts)

```ts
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

---

## Constraints

- No new UI libraries — plain HTML + Tailwind
- Reuse `TodoCard` from `frontend/components/todos/TodoCard.tsx`
- No SWR polling — static load, re-fetch on Approve
- Backend: new `agent-report` NestJS module (controller + service)
- 0 tsc errors
