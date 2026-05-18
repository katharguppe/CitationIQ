# Agent Reco — Competitive Intelligence Module
# TASK-015 Design Spec
# Date: 2026-05-18

## Purpose

After each prompt iteration completes, analyse all AI engine responses to explain
why competitors are being cited and the client is not. Produce structured, prioritised
recommendations the client can act on to improve their citation rate.

No new crawling. No new prompt runs. Reads existing DB data only.

---

## Trigger

POST /agent-reco/:iterationId — called by TASK-014 scheduler when an iteration completes.

---

## Architecture

app/agent-reco/
  agent-reco.service.ts       — core logic
  agent-reco.controller.ts    — POST + GET endpoints
  agent-reco.module.ts        — module registration
  agent-reco.types.ts         — interfaces
  __tests__/
    agent-reco.service.spec.ts
    agent-reco.integration.spec.ts

New Prisma model: AgentRecoResult (see Data Model section)
Imports: PrismaModule, DiagnosticsModule (read-only)

---

## Data Flow

1. POST /agent-reco/:iterationId received
2. Load iteration + client (brand_name, vertical)
3. Load all PromptRuns for iteration (grouped by prompt_id)
4. Load BrandMentions for each run (competitor, position, sentiment, cited_url, context_snippet)
5. Load CitationSource rows for competitor cited URLs (schema_types_found, has_faq_schema, word_count)
6. Load latest GapReport for client (plain_english_summary, recommended_actions)
7. Build one Claude Sonnet prompt with all of the above
8. Parse structured JSON response — one result object per prompt_id
9. For each prompt: upsert AgentRecoResult (skip if already exists)
10. Return count of results saved

---

## Claude Prompt Input

System: "You are a competitive intelligence analyst for AI engine optimisation.
Analyse the AI engine responses and competitor data provided. For each prompt,
explain why competitors are being cited and return structured recommendations
the client can act on. Return valid JSON only."

User message includes:
- Client brand name + vertical
- Per prompt: all raw_response answers from all engines this iteration
- BrandMentions: competitor name, position, sentiment, cited_url, context_snippet
- CitationSource data for competitor URLs: schema types found, FAQ schema, word count
- Latest GapReport summary (or "no gap report available" if none exists)

Expected output: JSON array, one object per prompt_id:
[
  {
    "prompt_id": "...",
    "competitors_found": ["Brand A", "Brand B"],
    "why_they_rank": ["Has FAQPage schema", "Higher entity density"],
    "why_we_are_low": ["No FAQ schema", "Thin content on this topic"],
    "recommendations": [
      {
        "type": "schema",
        "priority": 1,
        "description": "Add FAQPage JSON-LD to service pages",
        "effort": "low",
        "expected_impact": "high"
      }
    ],
    "sentiment_summary": "Client cited positively in 2 of 10 runs"
  }
]

---

## Data Model

model AgentRecoResult {
  id                String   @id @default(cuid())
  iteration_id      String
  prompt_id         String
  competitors_found Json     // String[]
  why_they_rank     Json     // String[]
  why_we_are_low    Json     // String[]
  recommendations   Json     // { type, priority, description, effort, expected_impact }[]
  sentiment_summary String
  created_at        DateTime @default(now())

  @@unique([iteration_id, prompt_id])
  @@index([iteration_id])
  @@map("agent_reco_results")
}

---

## Endpoints

POST /agent-reco/:iterationId
  — Triggers analysis for the iteration
  — Returns: { saved: number }
  — Idempotent: skips prompts that already have a result

GET /agent-reco/:iterationId
  — Returns all AgentRecoResult rows for the iteration
  — Returns: AgentRecoResult[]

---

## Error Handling

- No PromptRuns for iteration: return early, save 0 results, no error thrown
- No GapReport for client: proceed, send "no gap report available" to Claude
- Missing BrandMentions for a prompt: proceed, Claude works with what's available
- Claude API failure: log error, throw — caller (scheduler) handles retry
- Already exists (iteration_id, prompt_id): skip silently, do not overwrite

---

## Token Estimate

25 prompts × 4 engines × ~200 word responses = ~30,000 input tokens
BrandMentions + CitationSource data = ~4,000 tokens
GapReport summary = ~1,000 tokens
System prompt = ~500 tokens
Total input ≈ 35,000 tokens (~$0.10 per iteration at Sonnet pricing)
Output ≈ 2,000 tokens

---

## Tests

Unit (agent-reco.service.spec.ts):
- Returns early when iteration has no PromptRuns
- Skips save when AgentRecoResult already exists for (iteration_id, prompt_id)
- Builds correct context and calls Claude SDK once
- Saves one AgentRecoResult per prompt on success
- Throws on Claude API failure

Integration (agent-reco.integration.spec.ts):
- POST /agent-reco/:iterationId creates AgentRecoResult rows in DB
- POST /agent-reco/:iterationId is idempotent on second call
- GET /agent-reco/:iterationId returns all results for iteration

---

## Constraints

- Do NOT call DiagnosticsCrawlerService — read GapReport + CitationSource from DB only
- Do NOT trigger new PromptRuns
- One AgentRecoResult per (iteration_id, prompt_id) — unique constraint enforced at DB level
- Claude model: claude-sonnet-4-6 (consistent with rest of codebase)
- Module scope: app/agent-reco/ only — no changes to extraction or diagnostics internals
