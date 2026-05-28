# ==============================================================================
# aeo-suite-v2-sessions.ps1  -  AEO Suite Phase 12-19 Session Launcher
# Modifications only -- extends existing platform, does NOT rewrite it.
# Usage:
#   .\aeo-suite-v2-sessions.ps1 -Session list
#   .\aeo-suite-v2-sessions.ps1 -Session task012
#   .\aeo-suite-v2-sessions.ps1 -Session audit
#   .\aeo-suite-v2-sessions.ps1 -Session debug
# ==============================================================================

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet(
        "task012","task013","task014","task015","task016","task017","task018","task019",
        "list","audit","debug"
    )]
    [string]$Session,
    [switch]$Force
)

# ---- CONSTANTS ---------------------------------------------------------------
$PROJECT_ROOT = "D:\staging\aeo-suite"
$STATE_FILE   = "$PROJECT_ROOT\.aeo-v2-state.json"
$PRD_FILE     = "$PROJECT_ROOT\PRD-v2.md"
$HAIKU        = "claude-haiku-4-5-20251001"
$SONNET       = "claude-sonnet-4-6"

$SESSION_ORDER = @(
    "task012","task013","task014","task015","task016","task017","task018","task019"
)

Write-Host ""
Write-Host "+============================================================+" -ForegroundColor Cyan
Write-Host "|  AEO Suite v2 -- Agent Intelligence Loop Launcher         |" -ForegroundColor Cyan
Write-Host "|  TASK-012 to TASK-019  *  Modifications to existing code  |" -ForegroundColor Cyan
Write-Host "+============================================================+" -ForegroundColor Cyan
Write-Host ""

# ---- BUILD-PROMPT ------------------------------------------------------------
function Build-Prompt($raw) {
    return $raw.Replace('<<ROOT>>', $PROJECT_ROOT).Replace('<<PRD>>', $PRD_FILE)
}

# ---- STATE MANAGEMENT --------------------------------------------------------
function Read-V2State {
    if (-not (Test-Path $STATE_FILE)) {
        $init = @{
            project        = "aeo-suite-v2"
            prd_version    = "2.1"
            current_session = $null
            sessions       = @{}
        }
        foreach ($id in $SESSION_ORDER) {
            $init.sessions[$id] = @{ status = "pending" }
        }
        $init | ConvertTo-Json -Depth 5 | Set-Content $STATE_FILE -Encoding UTF8
    }
    $raw = Get-Content $STATE_FILE -Raw -Encoding UTF8 | ConvertFrom-Json
    $state = @{
        project         = $raw.project
        prd_version     = $raw.prd_version
        current_session = $raw.current_session
        sessions        = @{}
    }
    foreach ($p in $raw.sessions.PSObject.Properties) {
        $state.sessions[$p.Name] = @{
            status       = $p.Value.status
            started_at   = $p.Value.started_at
            completed_at = $p.Value.completed_at
        }
    }
    return $state
}

function Write-V2State($state) {
    $state | ConvertTo-Json -Depth 5 | Set-Content $STATE_FILE -Encoding UTF8
}

function Get-StatusTag($status) {
    switch ($status) {
        "completed"   { return "[DONE]" }
        "in_progress" { return "[WIP] " }
        default       { return "[    ]" }
    }
}

function Get-NextSession($state) {
    foreach ($id in $SESSION_ORDER) {
        if ($state.sessions[$id].status -ne "completed") { return $id }
    }
    return $null
}

# ---- SESSION DEFINITIONS -----------------------------------------------------

$sessions = @{}

$sessions["task012"] = @{
    model = $HAIKU
    task  = "TASK-012"
    label = "Session 12 - Enhanced Client Onboarding"
    prd   = "PRD-v2.md F-02 (Client entity), onboarding form"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=clients --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.
  Do NOT write a single line of implementation until brainstorm is complete
  and the plan is approved.

=======================================================================
SESSION 12 * TASK-012 -- Enhanced Client Onboarding
AEO Suite v2 * MODIFICATION ONLY -- extend app/clients/, do NOT rewrite
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-02 Client entity section before planning)
STACK        : NestJS, TypeScript, Prisma 7, PostgreSQL 15, Next.js 14 App Router, shadcn/ui

SCOPE -- touch ONLY these paths:
  prisma/schema.prisma              (add fields to Client model -- additive only)
  prisma/migrations/                (new migration, no breaking changes)
  app/clients/clients.service.ts    (extend, do NOT rewrite)
  app/clients/dto/                  (add/extend DTOs for new fields)
  app/clients/clients.controller.ts (extend if needed)
  frontend client onboarding form   (add new fields to existing form)

NEW FIELDS to add to Client entity (all nullable -- no existing records break):
  digital_handles  Json?   -- { linkedin, twitter, instagram, youtube, website_secondary }
  brand_description String? -- what the brand does, USP, target audience
  brand_keywords   Json?   -- String[] of top keywords client wants to rank for
  competitors_known Json?  -- String[] of manually entered competitor names

KEY CONSTRAINTS:
  - Prisma 7: no url in schema.prisma -- use prisma.config.ts + PrismaPg adapter (already set up)
  - Migration must be additive only -- no column drops, no renames, no NOT NULL on existing rows
  - All new fields optional (nullable) in DTO and schema
  - Existing 204/204 jest tests must stay green after changes

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx prisma migrate dev --name add_client_brand_profile
  3. npx jest --testPathPattern=clients  (all green)
  4. npx tsc --noEmit  (0 errors)
  5. Commit: [TASK-012] feat: add brand profile + digital handles to Client entity
  6. git status shows clean working tree
'@
}

$sessions["task013"] = @{
    model = $SONNET
    task  = "TASK-013"
    label = "Session 13 - Agent Prompt Generator"
    prd   = "PRD-v2.md F-04 (Prompt Library), F-05 (Execution Engine)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=agent-prompt-generator --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 13 * TASK-013 -- Agent Prompt Generator
AEO Suite v2 * NEW SERVICE inside existing app/prompt-engine/ module
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-04 Prompt Library and F-05 Execution Engine)
STACK        : NestJS, TypeScript, Anthropic SDK (claude-sonnet-4-6), Prisma 7

SCOPE -- touch ONLY these paths:
  app/prompt-engine/agent-prompt-generator.service.ts   (NEW file)
  app/prompt-engine/prompt-engine.module.ts             (register new service)
  app/prompt-engine/prompt-engine.controller.ts         (add on-demand endpoint)
  prisma/schema.prisma                                  (add source field to Prompt)
  prisma/migrations/                                    (additive migration)

NEW service: AgentPromptGeneratorService
  - Input: clientId
  - Reads client.brand_description + brand_keywords + digital_handles (from TASK-012)
  - Calls Claude Sonnet to generate AGENT_PROMPT_COUNT (default 25) targeted prompts
  - Config: AGENT_PROMPT_COUNT env var, default 25
  - Stores as tenant custom prompts: is_custom=true, source='agent', vertical from client
  - Idempotent: if 25 agent prompts already exist for client this iteration, skip

SCHEMA CHANGE:
  Add to Prompt model: source  String  @default("platform")
  Values: platform | agent | custom
  Nullable migration -- existing rows default to 'platform'

KEY CONSTRAINTS:
  - Do NOT touch existing platform prompt seeding logic
  - Do NOT rewrite existing prompt-engine services
  - Context7: use for Anthropic SDK structured output API syntax
  - On-demand trigger: POST /prompt-engine/clients/:clientId/generate-prompts

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=agent-prompt-generator  (all green)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-013] feat: agent prompt generator service (25 prompts per client via LLM)
  5. git status shows clean working tree
'@
}

$sessions["task014"] = @{
    model = $SONNET
    task  = "TASK-014"
    label = "Session 14 - Iteration Engine"
    prd   = "PRD-v2.md F-05 (Execution Engine), F-06 (Extraction Pipeline)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=prompt-engine --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 14 * TASK-014 -- Iteration Engine
AEO Suite v2 * EXTEND existing scheduler + queue in app/prompt-engine/
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-05 Execution Engine in full)
STACK        : NestJS, TypeScript, Prisma 7, Bull queue, Redis 7

SCOPE -- touch ONLY these paths:
  prisma/schema.prisma                                    (add PromptIteration model + FK)
  prisma/migrations/                                      (additive migration)
  app/prompt-engine/scheduler/prompt-engine.scheduler.ts  (extend, do NOT rewrite)
  app/prompt-engine/queue/prompt-run.queue.ts             (extend, do NOT rewrite)
  app/prompt-engine/iteration/                            (NEW subfolder)

NEW model: PromptIteration
  id               String   @id @default(cuid())
  client_id        String
  iteration_number Int
  started_at       DateTime @default(now())
  completed_at     DateTime?
  status           String   @default("running")  -- running | completed | failed
  client           Client   @relation(fields: [client_id], references: [id])

CHANGE to PromptRun: add iteration_id String? (nullable FK to PromptIteration)
  -- nullable so all existing PromptRun rows are unaffected

ITERATION LOGIC:
  - On daily scheduler trigger: create PromptIteration record (n = last + 1 for client)
  - After all 25 agent prompts complete: set status=completed, completed_at=now()
  - Store current iteration in Redis during run: iteration:{clientId}:current -> iteration_id
  - On completion: clear Redis key, auto-trigger agent-reco stub (POST /agent-reco/:iterationId)
  - Iteration number auto-increments per client

KEY CONSTRAINTS:
  - Do NOT rewrite existing scheduler or queue -- extend only
  - Existing daily batch for non-agent prompts must continue to work unchanged
  - Context7: use for Bull queue chaining API if unsure

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=prompt-engine  (all green, no regressions)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-014] feat: prompt iteration engine with run tracking and Redis state
  5. git status shows clean working tree
'@
}

$sessions["task015"] = @{
    model = $SONNET
    task  = "TASK-015"
    label = "Session 15 - agent-reco (Competitive Intelligence)"
    prd   = "PRD-v2.md F-06 (Extraction), F-08 (Diagnostics)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=agent-reco --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 15 * TASK-015 -- agent-reco: Competitive Intelligence
AEO Suite v2 * NEW MODULE app/agent-reco/ -- reuses existing data, no re-crawl
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-06 Extraction Pipeline and F-08 Diagnostic Engine)
STACK        : NestJS, TypeScript, Prisma 7, Anthropic SDK (claude-sonnet-4-6)

SCOPE -- touch ONLY these paths:
  app/agent-reco/                   (NEW module, all new files here)
  prisma/schema.prisma              (add AgentRecoResult model)
  prisma/migrations/                (additive migration)
  app/app.module.ts                 (register AgentRecoModule)

agent-reco runs per prompt per iteration (i = 1..25):
  1. Read PromptRun answers for iteration n, prompt i from DB
  2. Ask Claude: why are these competitors cited? what sources are they using?
  3. Pull competitor BrandMentions from existing extraction data (app/extraction/)
  4. RAG: read competitor cited URLs already stored in existing GapReport crawl data (app/diagnostics/)
     -- do NOT re-crawl anything
  5. Analyse gaps: schema missing, content gaps, social signals, aggregator gaps
  6. Return structured recommendations JSON

NEW model: AgentRecoResult
  id                String   @id @default(cuid())
  iteration_id      String
  prompt_id         String
  competitors_found Json     -- String[]
  why_they_rank     Json     -- String[]
  why_we_are_low    Json     -- String[]
  recommendations   Json     -- Array of { type, priority, description, effort, expected_impact }
  sentiment_summary String
  created_at        DateTime @default(now())

TRIGGER: POST /agent-reco/:iterationId  (called by TASK-014 scheduler on iteration complete)

KEY CONSTRAINTS:
  - Reuse DiagnosticsService crawl data from app/diagnostics/ -- no new Playwright calls
  - Reuse BrandMention data from app/extraction/ -- read-only access
  - Context7: use for Anthropic SDK structured output syntax
  - One AgentRecoResult per (iteration_id, prompt_id) -- idempotent

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=agent-reco  (all green)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-015] feat: agent-reco competitive intelligence module
  5. git status shows clean working tree
'@
}

$sessions["task016"] = @{
    model = $SONNET
    task  = "TASK-016"
    label = "Session 16 - agent-actor (Classify Recommendations)"
    prd   = "PRD-v2.md F-08 (Diagnostics), F-09 (Content Agent)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=agent-actor --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 16 * TASK-016 -- agent-actor: Classify Recommendations
AEO Suite v2 * NEW MODULE app/agent-actor/ -- reads agent-reco output
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-08 Diagnostics and F-09 Content Agent)
STACK        : NestJS, TypeScript, Prisma 7

SCOPE -- touch ONLY these paths:
  app/agent-actor/              (NEW module, all new files here)
  prisma/schema.prisma          (add AgentTask + UserTodo models)
  prisma/migrations/            (additive migration)
  app/app.module.ts             (register AgentActorModule)

agent-actor runs after agent-reco completes for all 25 prompts in an iteration:
  1. Read all AgentRecoResult rows for iteration_id
  2. Classify each recommendation as: auto_executable | manual_todo
     auto_executable types: content_generation, schema_update, social_post_draft
     manual_todo types: press_coverage, talk_show, directory_submission, aggregator_profile
  3. For auto_executable: create AgentTask records (picked up by agent-implementor TASK-017)
  4. For manual_todo: create UserTodo records (displayed in TASK-018 UI)
  5. Classification rules in config object -- not hardcoded inline

NEW models:
  AgentTask:
    id           String   @id @default(cuid())
    iteration_id String
    type         String   -- content_generation | schema_update | social_post_draft
    payload      Json
    status       String   @default("pending")  -- pending | running | done | failed
    created_at   DateTime @default(now())

  UserTodo:
    id            String   @id @default(cuid())
    iteration_id  String
    client_id     String
    priority      Int      -- 1 (high) to 3 (low)
    category      String   -- social_media | pr | content | aggregator | other
    title         String
    action_text   String
    platform      String?  -- linkedin | twitter | google_business | etc
    sample_content String? -- ready-to-use post text, article pitch, etc
    is_done       Boolean  @default(false)
    created_at    DateTime @default(now())

TRIGGER: called automatically when agent-reco marks iteration complete

KEY CONSTRAINTS:
  - Pure orchestrator -- no LLM calls inside agent-actor
  - Classification config in a separate config file, not hardcoded
  - Idempotent per iteration_id

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=agent-actor  (all green)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-016] feat: agent-actor recommendation classifier (AgentTask + UserTodo)
  5. git status shows clean working tree
'@
}

$sessions["task017"] = @{
    model = $SONNET
    task  = "TASK-017"
    label = "Session 17 - agent-implementor (Auto-Execute Tasks)"
    prd   = "PRD-v2.md F-09 (Content Agent), F-11 (Notifications)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=agent-implementor --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 17 * TASK-017 -- agent-implementor: Auto-Execute Tasks
AEO Suite v2 * NEW MODULE app/agent-implementor/ -- REUSES existing services
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-09 Content Agent and F-11 Notifications)
STACK        : NestJS, TypeScript, Prisma 7, Bull queue, Anthropic SDK

SCOPE -- touch ONLY these paths:
  app/agent-implementor/   (NEW module, all new files here)
  app/app.module.ts        (register AgentImplementorModule)

agent-implementor processes AgentTask records from agent-actor (TASK-016):
  - content_generation: call existing ContentAgentService (app/content-agent/) -- do NOT duplicate
  - schema_update: generate schema JSON for client site (lightweight, new)
  - social_post_draft: generate ready-to-post LinkedIn/Twitter text via Claude Haiku

Each AgentTask is a Bull job in queue: agent-tasks
  On success: AgentTask.status = done, link output ids
  On failure: AgentTask.status = failed, notify user via existing NotificationsService (app/notifications/)

All auto-generated content requires human approval before publish
  -- same approval workflow as existing ContentOutput (is_approved field)

KEY CONSTRAINTS:
  - ContentAgentService at app/content-agent/ -- CALL IT, do not duplicate its logic
  - NotificationsService at app/notifications/ -- use it for task completion alerts
  - Context7: use for Bull queue job patterns
  - No auto-publish to any external system without explicit user approval

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=agent-implementor  (all green)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-017] feat: agent-implementor auto-executes content + schema + social draft tasks
  5. git status shows clean working tree
'@
}

$sessions["task018"] = @{
    model = $SONNET
    task  = "TASK-018"
    label = "Session 18 - To-Do List UI"
    prd   = "PRD-v2.md F-07 (Dashboard), UI conventions"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 18 * TASK-018 -- To-Do List UI
AEO Suite v2 * NEW frontend page -- backend UserTodo entity from TASK-016
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-07 Analytics Dashboard for UI conventions)
STACK        : Next.js 14 App Router, shadcn/ui, Tailwind, SWR

SCOPE -- touch ONLY these paths:
  app/frontend/app/dashboard/[clientId]/todos/page.tsx   (NEW page)
  app/frontend/app/dashboard/[clientId]/todos/           (NEW folder)
  app/frontend/components/todos/                         (NEW components)
  app/frontend/components/layout/Sidebar.tsx             (add Todos nav link)
  app/agent-actor/agent-actor.controller.ts              (add GET /todos + PATCH /todos/:id/complete)

UI requirements:
  - Route: /dashboard/[clientId]/todos
  - UserTodo items grouped by category: social_media | pr | content | aggregator | other
  - Each todo card: priority badge (High/Med/Low), platform icon, title, action_text
  - sample_content shown in expandable copy-ready box with "Copy" button
  - "Mark as done" button per card -- PATCH /agent-actor/todos/:id/complete
  - Filter bar: by category and by priority
  - SSR initial load (server component fetches unread todos count)
  - SWR polling every 60 seconds for new todos

KEY CONSTRAINTS:
  - Follow existing dashboard page patterns -- look at existing [clientId] pages first
  - shadcn/ui Card, Badge, Button -- reuse existing component imports
  - No new UI libraries -- use only what is already in package.json
  - Backend endpoint: GET /agent-actor/todos?clientId=xxx

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx tsc --noEmit  (0 errors)
  3. Visually verify page renders, filter works, copy button works
  4. Commit: [TASK-018] feat: actionable to-do list UI for agent recommendations
  5. git status shows clean working tree
'@
}

$sessions["task019"] = @{
    model = $SONNET
    task  = "TASK-019"
    label = "Session 19 - Prompt Evolution (n to n+1)"
    prd   = "PRD-v2.md F-04 (Prompt Library), F-05 (Execution Engine)"
    tests = @(
        "cd `"$PROJECT_ROOT`" && npx jest --testPathPattern=agent-prompt-generator --passWithNoTests",
        "cd `"$PROJECT_ROOT`" && npx tsc --noEmit"
    )
    prompt = @'
MANDATORY STEP 1 -- Before any code:
  Invoke the superpowers:brainstorming skill.

=======================================================================
SESSION 19 * TASK-019 -- Prompt Evolution: iteration n to n+1
AEO Suite v2 * EXTEND AgentPromptGeneratorService from TASK-013
=======================================================================

PROJECT ROOT : <<ROOT>>
PRD FILE     : <<PRD>>   (read F-04 Prompt Library and F-05 Execution Engine)
STACK        : NestJS, TypeScript, Prisma 7, Anthropic SDK (claude-sonnet-4-6)

SCOPE -- touch ONLY these paths:
  app/prompt-engine/agent-prompt-generator.service.ts  (EXTEND from TASK-013)
  prisma/schema.prisma                                 (add parent_prompt_id to Prompt)
  prisma/migrations/                                   (additive migration)

EVOLUTION LOGIC (runs after agent-actor completes an iteration):
  1. Read all AgentRecoResults for iteration n
  2. Score prompts: which had 0 citation (worst), which improved
  3. Call Claude Sonnet to generate 25 new prompts for iteration n+1:
       Keep top AGENT_KEEP_TOP (default 10) prompts that showed citation/improvement
       Drop worst AGENT_DROP_WORST (default 5) prompts (0 citation, no movement)
       Generate AGENT_NEW (default 10) new prompts targeting reco-identified gaps
       Generate AGENT_COMPETITOR (default 5) prompts targeting competitor weak spots
  4. Store new prompts tagged with iteration n+1, parent_prompt_id pointing to source
  5. Mark iteration n agent prompts as is_active=false (archived)

CONFIG ENV VARS (with defaults):
  AGENT_KEEP_TOP=10
  AGENT_DROP_WORST=5
  AGENT_NEW=10
  AGENT_COMPETITOR=5

SCHEMA CHANGE:
  Add to Prompt model: parent_prompt_id String?  (nullable self-relation for lineage)

KEY CONSTRAINTS:
  - Idempotent: if n+1 prompts already exist for client, skip
  - Triggered automatically after agent-actor pipeline completes
  - Evolution config via env vars -- not hardcoded

MANDATORY AFTER CODING:
  1. Invoke superpowers:requesting-code-review skill
  2. npx jest --testPathPattern=agent-prompt-generator  (all green)
  3. npx tsc --noEmit  (0 errors)
  4. Commit: [TASK-019] feat: prompt evolution engine (n to n+1 self-improving loop)
  5. git status shows clean working tree
'@
}

$sessions["debug"] = @{
    model = $SONNET
    task  = "TASK-???"
    label = "Debug Session - One error, one file, one session"
    prd   = "n/a"
    tests = @()
    prompt = @'
Stack: NestJS / Next.js 14 / Prisma 7 / Bull / Redis
Task: one error, one file, one session. No workflow gates.

Paste:
  1. Full error traceback / console output
  2. Only the function / component that threw it
  3. Relevant Prisma schema if applicable

Known AEO Suite gotchas:
  - Prisma 7: no url in schema.prisma -- use prisma.config.ts + PrismaPg adapter
  - JWT keys must be in .env (JWT_PRIVATE_KEY / JWT_PUBLIC_KEY) or sessions die on restart
  - dotenv.config({override:true}) at top of main.ts -- Windows user env vars shadow .env
  - PowerShell .ps1 files: ASCII only, no Unicode chars (no em dash, box-drawing, curly quotes)
  - Bull queue: always check Redis is running before debugging queue issues (redis-cli ping)
  - agent-reco / agent-actor / agent-implementor: NEW modules introduced in v2 (TASK-015/016/017)
  - Prompt source field: platform | agent | custom (added in TASK-013)
  - PromptIteration: new model from TASK-014, iteration_id nullable on legacy PromptRun rows
'@
}

# ---- LIST MODE ---------------------------------------------------------------
function Show-SessionList {
    $state = Read-V2State
    Write-Host ""
    Write-Host ("  {0,-10} {1,-42} {2,-8} {3}" -f "Session", "Label", "Model", "Status") -ForegroundColor Cyan
    Write-Host ("  " + ("-" * 74)) -ForegroundColor DarkGray
    foreach ($id in $SESSION_ORDER) {
        $s    = $sessions[$id]
        $st   = $state.sessions[$id]
        $tag  = Get-StatusTag $st.status
        $mTag = if ($s.model -like "*haiku*") { "Haiku " } else { "Sonnet" }
        $done = if ($st.completed_at) { "  ($($st.completed_at.Substring(0,10)))" } else { "" }
        Write-Host ("  {0,-10} {1,-42} {2,-8} {3} {4}{5}" -f `
            $id, $s.label, $mTag, $tag, $st.status, $done)
    }
    Write-Host ""
    Write-Host ("  {0,-10} {1,-42} {2,-8} {3}" -f "debug", "Debug Session", "Sonnet", "[DBG ] always available") -ForegroundColor DarkGray
    Write-Host ""
    $next = Get-NextSession $state
    if ($next) {
        Write-Host "  Next session : $next" -ForegroundColor Cyan
        Write-Host "  Run         : .\aeo-suite-v2-sessions.ps1 -Session $next" -ForegroundColor DarkGray
    } else {
        Write-Host "  All 8 sessions complete -- v2 agent loop shipped!" -ForegroundColor Green
    }
    Write-Host ""
}

# ---- AUDIT MODE --------------------------------------------------------------
function Show-Audit {
    $state = Read-V2State
    Write-Host ""
    Write-Host "  PRD Artifact Audit -- AEO Suite v2" -ForegroundColor Cyan
    Write-Host "  Root: $PROJECT_ROOT" -ForegroundColor DarkGray
    Write-Host ""
    $map = @{
        "task012" = @("app\clients\clients.service.ts", "app\clients\dto")
        "task013" = @("app\prompt-engine\agent-prompt-generator.service.ts")
        "task014" = @("app\prompt-engine\iteration", "app\prompt-engine\scheduler\prompt-engine.scheduler.ts")
        "task015" = @("app\agent-reco")
        "task016" = @("app\agent-actor")
        "task017" = @("app\agent-implementor")
        "task018" = @("app\frontend\app\dashboard")
        "task019" = @("app\prompt-engine\agent-prompt-generator.service.ts")
    }
    foreach ($id in $SESSION_ORDER) {
        $paths   = $map[$id]
        $found   = 0
        $missing = @()
        foreach ($rel in $paths) {
            if (Test-Path (Join-Path $PROJECT_ROOT $rel)) { $found++ } else { $missing += $rel }
        }
        $total = $paths.Count
        $tag   = Get-StatusTag $state.sessions[$id].status
        if ($found -eq $total) {
            Write-Host ("  $tag {0,-12} [OK] all $total artifacts present" -f $id) -ForegroundColor Green
        } elseif ($found -gt 0) {
            Write-Host ("  $tag {0,-12} [!!] $found/$total found" -f $id) -ForegroundColor Yellow
            foreach ($m in $missing) { Write-Host "         missing: $m" -ForegroundColor DarkGray }
        } else {
            Write-Host ("  $tag {0,-12} [--] 0/$total found" -f $id) -ForegroundColor Red
        }
    }
    Write-Host ""
}

# ---- GIT STATE CHECK ---------------------------------------------------------
function Test-GitState {
    if (-not (Test-Path "$PROJECT_ROOT\.git")) {
        Write-Host "  [WARN] No git repo at $PROJECT_ROOT" -ForegroundColor Yellow
        return
    }
    $dirty = git -C $PROJECT_ROOT status --porcelain 2>&1
    if ($dirty) {
        Write-Host "  [WARN] Uncommitted changes detected:" -ForegroundColor Yellow
        Write-Host $dirty -ForegroundColor DarkGray
    } else {
        Write-Host "  [OK]  Git working tree clean." -ForegroundColor Green
    }
}

# ---- TEST SUITE --------------------------------------------------------------
function Invoke-TestSuite($sessionId) {
    $s = $sessions[$sessionId]
    if ($s.tests.Count -eq 0) {
        Write-Host "  [INFO] No tests defined for this session -- skipping." -ForegroundColor DarkGray
        return $true
    }
    Write-Host "  Running regression test suite..." -ForegroundColor Cyan
    $ok = $true
    foreach ($cmd in $s.tests) {
        Write-Host "  > $cmd" -ForegroundColor DarkGray
        Invoke-Expression $cmd
        if ($LASTEXITCODE -ne 0) {
            Write-Host "  [FAIL] Test failed: $cmd" -ForegroundColor Red
            $ok = $false
        } else {
            Write-Host "  [PASS]" -ForegroundColor Green
        }
    }
    return $ok
}

# ---- PRE-PHASE ---------------------------------------------------------------
function Invoke-PrePhase($sessionId) {
    $state = Read-V2State
    $s     = $sessions[$sessionId]
    $next  = Get-NextSession $state
    if ($next -and ($next -ne $sessionId) -and (-not $Force)) {
        Write-Host ""
        Write-Host "  [WARN] '$sessionId' is not the next unlocked session." -ForegroundColor Yellow
        Write-Host "  Next: $next   (use -Force to override this gate)" -ForegroundColor DarkGray
        $ans = Read-Host "  Proceed anyway? (y/n)"
        if ($ans -ne "y") { exit 0 }
    }
    Test-GitState
    $ok = Invoke-TestSuite $sessionId
    if (-not $ok) {
        Write-Host ""
        Write-Host "  [FAIL] Existing tests are broken. Fix regressions before starting this session." -ForegroundColor Red
        Write-Host "         Run: .\aeo-suite-v2-sessions.ps1 -Session audit" -ForegroundColor DarkGray
        exit 1
    }
    Write-Host ""
    Write-Host "  +------------------------------------------------------------+" -ForegroundColor Cyan
    Write-Host ("  |  {0,-58}|" -f $s.label) -ForegroundColor Cyan
    Write-Host ("  |  Task  : {0,-52}|" -f $s.task) -ForegroundColor Cyan
    Write-Host ("  |  Model : {0,-52}|" -f $s.model) -ForegroundColor Cyan
    Write-Host ("  |  PRD   : {0,-52}|" -f $s.prd) -ForegroundColor Cyan
    Write-Host "  +------------------------------------------------------------+" -ForegroundColor Cyan
    Write-Host ""
    $ans = Read-Host "  Ready to start '$sessionId'? (y/n)"
    if ($ans -ne "y") { exit 0 }
    $state.sessions[$sessionId].status     = "in_progress"
    $state.sessions[$sessionId].started_at = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $state.current_session                 = $sessionId
    Write-V2State $state
}

# ---- LAUNCH PHASE ------------------------------------------------------------
function Invoke-LaunchPhase($sessionId) {
    $s      = $sessions[$sessionId]
    $prompt = Build-Prompt $s.prompt
    $prompt | Set-Clipboard
    Write-Host "  [OK]  Session prompt copied to clipboard." -ForegroundColor Green
    Write-Host "        Paste it as your FIRST message after Claude opens." -ForegroundColor DarkGray
    Write-Host ""
    Set-Location $PROJECT_ROOT
    $env:ANTHROPIC_MODEL = $s.model
    claude --model $s.model
}

# ---- POST-PHASE --------------------------------------------------------------
function Invoke-PostPhase($sessionId) {
    Write-Host ""
    Write-Host "  -- Post-Session Gate ------------------------------------------" -ForegroundColor Cyan
    $pass = Read-Host "  Did ALL tests pass inside this session? (y/n)"
    if ($pass -ne "y") {
        Write-Host "  [FAIL] Session NOT marked complete. Fix tests then re-run." -ForegroundColor Red
        return
    }
    Write-Host "  Checking for new commits (last 4 hours)..." -ForegroundColor Cyan
    $commits = git -C $PROJECT_ROOT log --oneline --since="4 hours ago" 2>&1
    if (-not $commits -or $LASTEXITCODE -ne 0) {
        Write-Host "  [WARN] No new commits found in last 4 hours." -ForegroundColor Yellow
        $ans = Read-Host "  Mark complete anyway? (y/n)"
        if ($ans -ne "y") {
            Write-Host "  Session stays [WIP]. Commit your work and re-run." -ForegroundColor DarkGray
            return
        }
    } else {
        Write-Host "  [OK]  New commits:" -ForegroundColor Green
        Write-Host $commits -ForegroundColor DarkGray
    }
    $state = Read-V2State
    $state.sessions[$sessionId].status       = "completed"
    $state.sessions[$sessionId].completed_at = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    Write-V2State $state
    Write-Host ""
    Write-Host "  [DONE] Session '$sessionId' marked complete." -ForegroundColor Green
    $next = Get-NextSession $state
    if ($next) {
        Write-Host "  Next : $next" -ForegroundColor Cyan
        Write-Host "  Run  : .\aeo-suite-v2-sessions.ps1 -Session $next" -ForegroundColor DarkGray
    } else {
        Write-Host "  All 8 v2 sessions complete -- agent intelligence loop is live!" -ForegroundColor Green
    }
    Write-Host ""
}

# ---- MAIN DISPATCH -----------------------------------------------------------
switch ($Session) {
    "list"  { Show-SessionList }
    "audit" { Show-Audit }
    "debug" {
        $s = $sessions["debug"]
        Write-Host ""
        Write-Host "  +------------------------------------------------------------+" -ForegroundColor Magenta
        Write-Host ("  |  {0,-58}|" -f $s.label) -ForegroundColor Magenta
        Write-Host "  |  Model: claude-sonnet-4-6                                  |" -ForegroundColor Magenta
        Write-Host "  |  No workflow gates -- one error, one file, one session      |" -ForegroundColor Magenta
        Write-Host "  +------------------------------------------------------------+" -ForegroundColor Magenta
        Write-Host ""
        $s.prompt | Set-Clipboard
        Write-Host "  [OK]  Debug prompt copied to clipboard." -ForegroundColor Green
        Set-Location $PROJECT_ROOT
        $env:ANTHROPIC_MODEL = $s.model
        claude --model $s.model
    }
    default {
        Invoke-PrePhase $Session
        Invoke-LaunchPhase $Session
        Invoke-PostPhase $Session
    }
}
