# CitationIQ v3 -- Session Launcher
# Owner: Srinivas Katharguppe Subbaramaiah / SherpaVector
# Repo: katharguppe/CitationIQ
# Local: D:\staging\CitationIQ
# Build model: Solo -- Srinivas + Claude Code
#
# ============================================================
# STANDARD RIG (active in every session)
# ============================================================
#
# SUPERPOWERS (obra/superpowers -- install: /plugin install user):
#   superpowers brainstorm   -- clarify + explore + produce spec doc
#   superpowers write plan   -- spec to implementation plan with sub-agent tasks
#   superpowers execute plan -- sub-agents execute in isolated context windows
#   Each sub-agent: one task, one file scope, reports summary only to orchestrator
#
# MCP TOOLS:
#   Context7           -- ALWAYS run resolve-library-id before any library/API call
#                         eliminates hallucinated method signatures
#   Sequential Thinking -- architecture decisions, complex multi-step debugging
#   Memory MCP         -- persist decisions, schema, resolved questions across sessions
#   Filesystem MCP     -- read files directly, never paste entire files into chat
#
# GSD RULES:
#   Ship something working every session -- no orphaned code at session end
#   One feature, one file scope, one session
#   Blocked > 15 min: stop, checkpoint, re-plan next session
#   Never refactor and feature-add in same session
#   Working code > perfect code -- perfect it next session
#
# PDCA PER TASK:
#   Plan   -- write it out, present to Srinivas, wait for go-ahead
#   Do     -- execute only what was approved, nothing extra
#   Check  -- verify vs plan, run tests, confirm exit criteria
#   Act    -- commit if passed, re-plan if failed, write checkpoint
#   No scope creep. No "while I am at it". Every deviation = stop + re-plan.
#
# CONTEXT RULES (CRITICAL):
#   Monitor context pct at all times via status bar
#   At 50 pct: finish current unit, /clear, new session
#   NEVER use /compact -- poisoned context remains
#   NEVER mix concerns in one session (Docker + app + schema = 3 separate sessions)
#   80 pct rule: hand off before context fills, write checkpoint first
#
# FIRST RESPONSE RULE:
#   Claude Code first response must be:
#     1. Read CLAUDE.md
#     2. Read latest checkpoint
#     3. State current phase and what will be built this session
#     4. Wait for Srinivas go-ahead before writing any code
#
# REGRESSION RULE:
#   Before closing any session: run full test suite
#   Count must be >= floor for that phase
#   Never commit with fewer passing tests than session started with
#
# GOLD DUST: ANTHROPIC_API_KEY -- shell env var ONLY, never in .env, never in git
# MODEL:     Haiku for extraction/briefs  |  Sonnet for ALL content/prose/reports
# ENGINES:   4 active (ChatGPT, Perplexity, Gemini, Claude)
#            Cerebras REMOVED  |  Grok SUSPENDED  |  Google AIO SUSPENDED
#
# USAGE:
#   $Env:ANTHROPIC_API_KEY = "sk-ant-..."
#   .\citationiq-v3-sessions.ps1 -Phase status
#   .\citationiq-v3-sessions.ps1 -Phase phase1-sae-microservice
#   .\citationiq-v3-sessions.ps1 -Phase phase3-content-overhaul -CheckpointNote "hard gates done"

param(
    [ValidateSet(
        "status",
        "phase1-sae-microservice",
        "phase2-cvp-competitor-verify",
        "phase3-content-overhaul",
        "phase4-dual-axis-dashboard",
        "phase5-aggregator-repair",
        "phase6-prompt-expansion",
        "phase7-consensus-citation",
        "phase8-engine-cleanup",
        "phase9-razorpay-beta",
        "phase10-design-partners",
        "debug"
    )]
    [string]$Phase = "status",
    [string]$CheckpointNote = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ROOT     = "D:\staging\CitationIQ"
$CK_DIR   = "$ROOT\.checkpoints"
$LOG_DIR  = "$ROOT\.sessions"
$ENV_FILE = "$ROOT\.env"
$HAIKU    = "claude-haiku-4-5-20251001"
$SONNET   = "claude-sonnet-4-6"

function Write-Header([string]$T) {
    Write-Host ""; Write-Host ("=" * 64) -ForegroundColor Cyan
    Write-Host "  $T" -ForegroundColor Cyan; Write-Host ("=" * 64) -ForegroundColor Cyan; Write-Host ""
}
function Write-Step([string]$T) { Write-Host "[STEP] $T" -ForegroundColor Yellow }
function Write-OK([string]$T)   { Write-Host "[OK]   $T" -ForegroundColor Green }
function Write-Info([string]$T) { Write-Host "       $T" -ForegroundColor Gray }
function Write-Warn([string]$T) { Write-Host "[WARN] $T" -ForegroundColor Magenta }
function Write-Fail([string]$T) { Write-Host "[FAIL] $T" -ForegroundColor Red; exit 1 }

function Assert-GoldDust {
    Write-Step "Gold dust audit..."
    if (-not $Env:ANTHROPIC_API_KEY) {
        Write-Fail "ANTHROPIC_API_KEY not set.`nRun: `$Env:ANTHROPIC_API_KEY = 'sk-ant-...'"
    }
    if (Test-Path $ENV_FILE) {
        $e = Get-Content $ENV_FILE -Raw
        if ($e -match "ANTHROPIC_API_KEY\s*=\s*sk-") {
            Write-Fail "GOLD DUST VIOLATION: real key found in .env -- remove it immediately"
        }
    }
    Write-OK "Gold dust clean"
}

function Assert-NoCerebras {
    Write-Step "Cerebras check (must be zero)..."
    if (Test-Path "$ROOT\app") {
        $hits = Get-ChildItem "$ROOT\app" -Recurse -Include "*.ts" |
            Select-String -Pattern "cerebras|api\.cerebras|llama3\.1-8b" -CaseSensitive:$false
        if ($hits) {
            Write-Fail "Cerebras references found -- must be removed before this phase:`n$($hits | Out-String)"
        }
    }
    Write-OK "No Cerebras references"
}

function Assert-Docker {
    try { docker info 2>&1 | Out-Null; Write-OK "Docker running" }
    catch { Write-Fail "Docker not running. Start Docker Desktop." }
}

function Start-DevStack {
    Write-Step "Starting postgres + redis..."
    Set-Location $ROOT
    docker compose up -d postgres redis 2>&1 | Out-Null
    Start-Sleep -Seconds 4
    Write-OK "Dev stack up"
}

function Write-Checkpoint([string]$P, [string]$Note) {
    if (-not (Test-Path $CK_DIR)) { New-Item -ItemType Directory -Path $CK_DIR | Out-Null }
    $ts = Get-Date -Format "yyyy-MM-dd_HH-mm"
    @"
# Checkpoint: $P
Date: $ts
Note: $Note

## Exit Criteria
- [ ] All exit criteria met (see sessions file for this phase)
- [ ] Tests passing -- count >= floor for this phase
- [ ] TypeScript 0 errors (backend + frontend)
- [ ] Gold dust: ANTHROPIC_API_KEY not in any committed file
- [ ] No Cerebras references in app/

## Done This Session
(fill before closing Claude Code)

## Decisions Made
(fill before closing Claude Code)

## Problems / Open Items
(fill before closing Claude Code)

## Git Commit Hash
(paste here before closing)

## Next Session Opens With
(what to read first next session)
"@ | Out-File "$CK_DIR\ck-$P-$ts.md" -Encoding UTF8
    Write-OK "Checkpoint: $CK_DIR\ck-$P-$ts.md"
}


function Show-StandardRig {
    Write-Host ""
    Write-Host "  STANDARD RIG" -ForegroundColor Cyan
    Write-Host "  Superpowers  : brainstorm / write plan / execute plan" -ForegroundColor Gray
    Write-Host "  Context7     : resolve-library-id before every library call" -ForegroundColor Gray
    Write-Host "  Seq Thinking : architecture + complex debug" -ForegroundColor Gray
    Write-Host "  Memory MCP   : persist decisions across sessions" -ForegroundColor Gray
    Write-Host "  Filesystem   : read files directly, never paste whole files" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  GSD RULES" -ForegroundColor Cyan
    Write-Host "  Ship working code every session -- no orphaned code" -ForegroundColor Gray
    Write-Host "  One feature, one file, one session" -ForegroundColor Gray
    Write-Host "  Blocked > 15 min: stop, checkpoint, re-plan" -ForegroundColor Gray
    Write-Host "  Never refactor + feature-add in same session" -ForegroundColor Gray
    Write-Host ""
    Write-Host "  CONTEXT RULES" -ForegroundColor Cyan
    Write-Host "  50 pct context: /clear and new session" -ForegroundColor Gray
    Write-Host "  NEVER /compact -- poisoned context remains" -ForegroundColor Gray
    Write-Host "  One session = one module = one file scope" -ForegroundColor Gray
    Write-Host ""
}

# ============================================================
# STATUS
# ============================================================
function Show-Status {
    Write-Header "CitationIQ v3 -- Status"
    Assert-Docker

    if (Test-Path $ROOT) { Write-OK "Project root: $ROOT" }
    else { Write-Warn "Project root missing. Run bootstrap first." }

    if (Test-Path $ENV_FILE) {
        $e = Get-Content $ENV_FILE -Raw
        Write-OK ".env exists"
        if ($e -match "ANTHROPIC_API_KEY\s*=\s*sk-") { Write-Fail "GOLD DUST VIOLATION in .env" }
        if ($e -match "CEREBRAS")      { Write-Warn "Cerebras key in .env -- remove it" }
        if ($e -match "RAZORPAY_STUB\s*=\s*true")  { Write-Warn "Razorpay in stub mode" }
        if ($e -match "RAZORPAY_STUB\s*=\s*false") { Write-OK  "Razorpay live" }
    } else { Write-Warn ".env missing" }

    Write-Step "SAE microservice (port 4000)..."
    try { Invoke-RestMethod "http://localhost:4000/health" -TimeoutSec 3 | Out-Null; Write-OK "SAE running" }
    catch { Write-Warn "SAE not running (expected until Phase 1 complete)" }

    Write-Step "NestJS API (port 3000)..."
    try { Invoke-RestMethod "http://localhost:3000/health" -TimeoutSec 3 | Out-Null; Write-OK "API running" }
    catch { Write-Warn "API not running" }

    if (Test-Path $CK_DIR) {
        $ck = Get-ChildItem $CK_DIR -Filter "*.md" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($ck) { Write-OK "Latest checkpoint: $($ck.Name)" }
    }

    Show-StandardRig
    Write-Host ""
    Write-Host "  MODEL POLICY" -ForegroundColor Cyan
    Write-Info "$HAIKU -- extraction, briefs, quota, high-volume"
    Write-Info "$SONNET -- ALL content, gap reports, SAE interpretation, prose"
    Write-Info "Cerebras: PERMANENTLY REMOVED from all code paths"
    Write-Info "Grok: SUSPENDED | Google AIO: SUSPENDED"
    Write-Info "ChatGPT / Perplexity / Gemini: monitored targets only, generate nothing"
    Write-Host ""
    Write-Host "  PILOT FAILURES (fixed in v3)" -ForegroundColor Cyan
    Write-Info "F1 Hallucinated competitors  -> CVP 0.75 confidence floor (Phase 2)"
    Write-Info "F2 Cerebras + weak prompt    -> Sonnet + Context Assembler + 7 hard gates (Phase 3)"
    Write-Info "F3 Aggregator crawled nothing -> verify selectors manually (Phase 5)"
    Write-Info "F4 No site audit layer       -> SAE microservice (Phase 1)"
    Write-Info "F5 Single-engine trust       -> consensus scoring (Phase 7)"
    Write-Host ""
}

# ============================================================
# PHASE 1 -- SAE MICROSERVICE
# ============================================================
function Start-Phase1 {
    Write-Header "Phase 1 -- Site Audit Engine (SAE)"
    Assert-GoldDust; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are building the Site Audit Engine (SAE) for CitationIQ v3.
This fixes pilot failure F4: no site audit ground truth. Gap reports had no data about why competitors were cited.
Read CLAUDE.md first. Read PRD-v3.md Section 5.1 next.

SAE is a Python 3.11 FastAPI microservice at services/site-audit/
NestJS calls it via HTTP POST /audit. SAE never touches the DB.
NestJS receives SiteAuditResult JSON and persists to site_audits table.

BUILD THIS STRUCTURE:
services/site-audit/
  main.py           FastAPI app, GET /health, POST /audit
  models.py         SiteAuditResult Pydantic model (all fields typed)
  crawler.py        Playwright SPA-aware fetcher (auto-detect hydration, switch to Playwright)
  auditors/
    schema.py       extruct -- JSON-LD extraction, type validation, deprecated type detection
    freshness.py    htmldate -- Fresh(<90d) / Aging(90-365d) / Stale(365-730d) / Very Stale(>730d)
    eeat.py         author byline, Person schema, credential indicators, .gov/.edu links
    ai_discovery.py /llms.txt, /llms-full.txt, /.well-known/ai.json, robots.txt AI bot rules
    citability.py   passage length scoring (134-167 word blocks), question-format heading count
    technical.py    title, meta, canonical, sitemap, heading structure, internal/external links
    cwv.py          PageSpeed API if PAGESPEED_API_KEY set, else lab estimate
  requirements.txt
  Dockerfile
  smoke_test.py     5 real URLs, asserts non-null scores

SEO SCORE (0-100):
  title present and 30-70 chars: 10
  meta description 120-160 chars: 10
  canonical present: 5
  sitemap.xml accessible: 5
  robots.txt present, not blocking: 5
  H1 exists and unique: 5
  internal links > 5: 5
  HTTPS: 5
  CWV LCP < 2500ms: 25
  heading hierarchy valid: 5
  external authority links (.gov .edu .org): 5
  schema not empty: 10

AI VISIBILITY SCORE (0-100):
  llms.txt exists (presence only, NOT a citation lever): 5
  AI crawlers allowed in robots.txt: 10
  JSON-LD present and valid: 15
  no deprecated schema types: 5
  passage citability (pct of 134-167 word blocks, normalized to 20): 20
  question-format headings > 3: 10
  E-E-A-T signals present: 15
  content freshness (Fresh=10, Aging=5, Stale=0, Very Stale=-5): 10
  entity sameAs links in schema: 10

DEPRECATED SCHEMA (flag + deduct 5pts each):
  HowTo (Sept 2023), FAQPage non-govt (Aug 2023), SpecialAnnouncement (July 2025),
  ClaimReview (June 2025), LearningVideo (June 2025), CourseInfo (June 2025)

AI CRAWLER ALLOWLIST (check robots.txt):
  GPTBot, ClaudeBot, PerplexityBot, GoogleBot-Extended,
  cohere-ai, anthropic-ai, Applebot-Extended, ChatGPT-User

SMOKE TEST URLs:
  fidelituscorp.com, sherpavector.com, 99acres.com, naukri.com, cardekho.com

NESTJS INTEGRATION:
  app/site-audit/site-audit.service.ts -- HTTP client to http://sae:4000/audit
  Prisma migration: site_audits table and competitor_site_audits table
  Cron: weekly Sunday 3AM IST for all active clients
  On-demand: POST /site-audit/:clientId (tenant_admin role)

EXIT CRITERIA (do not close session until all pass):
  smoke_test.py passes all 5 URLs
  fidelituscorp.com audit stored in site_audits table via NestJS
  Scores are plausible (not all zeros, not all 100)
  15+ new unit tests for auditors, all passing
  Total test count >= 541
  TypeScript 0 errors
--------------------------------------------------
"@
    Write-Checkpoint -P "phase1" -Note $CheckpointNote
}

# ============================================================
# PHASE 2 -- COMPETITOR VERIFICATION PIPELINE
# ============================================================
function Start-Phase2 {
    Write-Header "Phase 2 -- Competitor Verification Pipeline (CVP)"
    Assert-GoldDust; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are fixing pilot failure F1: competitor extraction hallucination.
Read CLAUDE.md. Read PRD-v3.md Section 5.2.

The existing ExtractionResolver matches against unverified seeds with no confidence gating.
Claude Haiku invented brand names that sounded plausible but did not exist.
Fix: two-phase Competitor Verification Pipeline.

CVP PHASE A -- Seed Verification (app/competitors/competitor-verifier.service.ts):
  Sunday 1AM IST cron
  For each active Competitor in DB:
    HTTP GET competitor.website_url (httpx, 10s timeout, 3 retries)
    On 404 or failure: is_verified=false, store failure_reason
    On 200: extract title + H1 via cheerio, fuzzy match vs competitor.name (fuse.js)
    Match >= 0.8: is_verified=true, store canonical_url, verified_at, verification_confidence
    Match < 0.8: is_verified=false, store verification_confidence, flag for review

  Prisma migration -- add to Competitor model:
    is_verified           Boolean  @default(false)
    verified_at           DateTime?
    canonical_url         String?
    verification_confidence Float?
    http_status           Int?

  New table competitor_verification_log:
    id, competitor_id, verified_at, canonical_url, http_status,
    verification_confidence, is_verified, failure_reason

CVP PHASE B -- Extraction Confidence Gate (app/extraction/extraction.service.ts):
  After Haiku returns brand mention JSON for each PromptRun:
    For each extracted brand name:
      Normalize: lowercase, trim, remove punctuation
      Fuse.js match against all is_verified=true competitors for this tenant+vertical
      Score >= 0.75: store in brand_mentions (existing table), set matched_competitor_id
      Score < 0.75: store in brand_mention_candidates (new table), status=pending

  New table brand_mention_candidates:
    id, run_id, brand_name, match_confidence, matched_competitor_id (nullable),
    raw_context, status (pending/confirmed/rejected), reviewed_by, reviewed_at

TENANT ADMIN UI (frontend/app/dashboard/[clientId]/mentions/):
  New tab: Unverified Mentions
  Table: brand_name, match_confidence, raw_context, engine, detected_at
  Actions: Confirm (creates brand_mentions record) / Reject (marks rejected)
  Sidebar badge: count of pending brand_mention_candidates

EXIT CRITERIA:
  CVP Phase A cron verifies all 50 seeded competitors on first Sunday run
  CVP Phase B routes low-confidence extractions to candidates table
  Run 7 days of 2AM cron on fidelituscorp.com client
  brand_mentions table: zero hallucinated brand names (Srinivas spot checks 20 random)
  Unverified Mentions UI renders and Confirm/Reject actions work
  20+ new unit tests, all passing. Total >= 561. TypeScript 0 errors.
--------------------------------------------------
"@
    Write-Checkpoint -P "phase2" -Note $CheckpointNote
}

# ============================================================
# PHASE 3 -- CONTENT GENERATOR OVERHAUL
# ============================================================
function Start-Phase3 {
    Write-Header "Phase 3 -- Content Generator Overhaul"
    Assert-GoldDust; Assert-NoCerebras; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are fixing pilot failure F2: generic, AEO-incompetent content.
Read CLAUDE.md. Read PRD-v3.md Sections 5.3, 5.4, 5.5.
Three changes: replace model, build Context Assembler, enforce hard gates.

CHANGE 1 -- REMOVE CEREBRAS (do this first, commit before anything else):
  grep -r "cerebras\|llama3\|api\.cerebras" app/ --include="*.ts"
  For every file found: replace Cerebras API call with Anthropic SDK
  Model: claude-sonnet-4-6
  Existing ANTHROPIC_API_KEY in environment -- no new keys needed
  Commit: "[PHASE-3a] Remove Cerebras, replace with claude-sonnet-4-6"
  Verify: grep must return zero results

CHANGE 2 -- CONTEXT ASSEMBLER (app/content-agent/context-assembler.service.ts):
  Input: { clientId, promptId, contentType, tenantId }
  Output: ContextPackage (typed interface)

  ContextPackage contains:
    client: name, brand_name, vertical_slug, city, state, aliases,
      description, brand_keywords, digital_handles, website_url
    site_audit: latest site_audits record for clientId
      (seo_score, ai_visibility_score, schema_inventory, schema_deprecated_types,
       content_freshness, eeat_signals, passage_citability_score, question_heading_count)
    competitor_audits: SAE results for top 3 cited competitor URLs
      (competitor_name, competitor_url, seo_score, ai_visibility_score,
       schema_inventory, what competitor has that client lacks)
    gap_report: latest gap_reports record
      (on_site_gaps, off_site_gaps, recommended_actions, plain_english_summary,
       client_advantages_over_competitors)
    prompt_data: prompt_text, intent_type, buyer_stage, city_context,
      citation_rate_30d, citation_rate_7d, engines_citing, engines_not_citing
    vertical_config: trusted_domains, schema_types, aggregator_platforms
    competitor_citation_snippets: actual context_snippet text from brand_mentions
      where top 3 competitors were cited (what AI engines said about them)

  If site_audit is null: trigger SAE run synchronously, wait 30s, proceed with partial.

CHANGE 3 -- HARDENED AEO SYSTEM PROMPT (app/content-agent/prompts/faq-page.prompt.ts):

  Use this exact system prompt for FAQ page generation. No changes without approval.
  Inject ContextPackage values at {{tokens}}:

  ---
  You are an AEO content specialist. Your output will be published to get
  {{brand_name}} cited by ChatGPT, Perplexity, Gemini, and Claude.
  All rules below are enforced by automated validators.
  Violations cause REJECTION and regeneration. Follow every rule exactly.

  CLIENT: {{brand_name}} | CITY: {{city}} | VERTICAL: {{vertical}}
  TARGET QUERY: {{prompt_text}} | INTENT: {{intent_type}}
  CURRENT CITATION RATE: {{citation_rate_30d}}%
  TOP CITED COMPETITORS: {{competitor_list}}
  WHAT COMPETITOR PAGES HAVE THAT THIS CLIENT LACKS: {{on_site_gaps}}
  WHAT AI ENGINES SAY ABOUT COMPETITORS: {{competitor_citation_snippets}}
  CLIENT SITE FRESHNESS: {{content_freshness}}
  CLIENT SCHEMA TYPES FOUND: {{schema_inventory}}

  MANDATORY RULES (every violation = rejection):
  1. FIRST SENTENCE IS THE ANSWER. No preamble.
     BANNED: "Great question", "In today's world", "When it comes to",
     "Certainly", "Of course", "Sure,", "I'm glad", "Absolutely".
  2. TWO SPECIFIC DATA POINTS per answer minimum: price, star rating with source,
     year, percentage, named certification, named award, measured metric.
     "High quality" is not a data point. "4.7 stars on Google (2025)" is.
  3. WORD COUNT: Every answer is 60-90 words. Count before submitting.
  4. NO UNSOURCED SUPERLATIVES: best, leading, top, premier, most trusted,
     number one, industry-leading -- only with a named source in same sentence.
  5. CITY NAME IN EVERY ANSWER where intent is local.
  6. COMPETITOR COMPARISON IN MINIMUM TWO ANSWERS where client has advantage.
  7. QUESTION-FORMAT HEADINGS: every H2 and H3 starts with
     What, How, Which, Why, Where, When, Is, Are, Can, Does, Should.
  8. SELF-CONTAINED PASSAGES: each answer reads correctly in isolation.
  9. SCHEMA: Article with speakable cssSelector="article p".
     DO NOT use FAQPage (restricted). DO NOT use HowTo (deprecated Sept 2023).
  10. JSON-LD must parse without error. Do not truncate the schema block.

  OUTPUT: JSON with two keys:
    "html_content": full HTML page as string
    "schema_json": JSON-LD block as parsed object
  ---

CHANGE 4 -- HARD VALIDATION GATES (app/content-agent/validators/hard-gates.service.ts):
  7 gates, all hard blocks. No logging-and-continuing. Block or retry.

  Gate 1 JSON_LD_VALID: JSON.parse(schema_json) must not throw
  Gate 2 ANSWER_WORD_COUNT: every answer 60-90 words (count words, not chars)
  Gate 3 DATA_POINTS: minimum 2 data points per answer
    (regex: numbers, years 19xx/20xx, ratings N.N, percentages, named certs)
  Gate 4 NO_DEPRECATED_SCHEMA: no HowTo, FAQPage, SpecialAnnouncement,
    ClaimReview, LearningVideo, CourseInfo in schema_json
  Gate 5 NO_BANNED_SUPERLATIVES: best/leading/top/premier without named source
  Gate 6 NO_BANNED_OPENERS: check first 10 words of each answer
  Gate 7 CITY_IN_LOCAL: city name in every answer when intent is local

  On failure:
    Build injection: "REJECTED. Violations: Gate N (name): answer X -- reason."
    Prepend to next prompt. Max 2 retries (3 total attempts).
    After 3 failures: store ContentOutput status=generation_failed,
      failure_log JSON, notify Srinivas via Notification (severity: high).
    NEVER store a failed draft as a reviewable draft.

GENERATE 50 FAQ PAGES on stress client cmonwtk9r00002ku9q59ge1h4:
  Mix of intent types. Mix of verticals.
  Srinivas reviews all 50 -- check for no preamble, specific data, correct length.
  At least 5 generation_failed events must appear in logs (proves gates work).

EXIT CRITERIA:
  grep for Cerebras returns zero results
  50 FAQ pages generated via claude-sonnet-4-6
  Srinivas reviews and approves quality of 50 pieces
  At least 5 generation_failed events in logs
  15+ new unit tests for hard-gates.service.ts, all passing
  Total tests >= 576. TypeScript 0 errors.
--------------------------------------------------
"@
    Write-Checkpoint -P "phase3" -Note $CheckpointNote
}

# ============================================================
# PHASE 4 -- DUAL-AXIS DASHBOARD
# ============================================================
function Start-Phase4 {
    Write-Header "Phase 4 -- Dual-Axis Score and Dashboard"
    Assert-GoldDust; Assert-NoCerebras; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are building the dual-axis scoring system and updating the dashboard.
Read CLAUDE.md. Read PRD-v3.md Section 5.6.

CORE PRINCIPLE (from Hainrixz/claude-seo-ai, absorbed into CitationIQ):
  SEO Score and AI Visibility Score are TWO SEPARATE AXES.
  Never average them. Never blend them. Never combine them.
  The gap between them IS the story. A high SEO score with a low AI Visibility
  score means: your site ranks for humans but AI engines ignore you.
  Show both. Explain the gap. The gap drives the client's action.

PRISMA MIGRATION -- new model DualAxisScore:
  id                     String   @id @default(cuid())
  client_id              String
  date                   DateTime @default(now())
  seo_score              Int
  ai_visibility_score    Int
  score_gap              Int      (ai_visibility_score minus seo_score, can be negative)
  seo_delta_7d           Int?
  ai_visibility_delta_7d Int?
  seo_trend_30d          Json?    (array of {date, score} for sparkline chart)
  ai_trend_30d           Json?
  client                 Client   @relation(fields: [client_id], references: [id])

CALCULATION SERVICE (app/analytics/dual-axis.service.ts):
  calculateAndStore(clientId): Promise<DualAxisScore>
    1. Fetch latest site_audits record for clientId
    2. If no record: trigger SAE run, wait up to 30s
    3. Fetch site_audit from 7 days ago for deltas
    4. Build 30-day arrays from site_audits history
    5. Store DualAxisScore
    6. If |score_gap| > 25: create Notification severity=high
       "AI Visibility gap: your score is {gap} points below SEO score"
  Called: after every SAE crawl for a client
  On-demand: POST /analytics/:clientId/dual-axis

DASHBOARD HEADER (replace single citation gauge):
  Left:   SEO Score gauge (blue) with 7-day delta arrow + sparkline
  Centre: Gap badge
    |gap| < 10:  green  "Scores Aligned"
    |gap| 10-25: yellow "AI Visibility Lagging"
    |gap| > 25:  red    "Critical AI Visibility Gap"
  Right:  AI Visibility Score gauge (orange) with 7-day delta + sparkline

ALERT BANNER (show when score_gap > 25, above all dashboard content):
  "Your site ranks well in traditional search but AI engines rarely cite it.
   Your AI Visibility Score is {gap} points below your SEO Score.
   Your gap report has specific fixes ordered by citation impact."

CITATION RATE SEPARATION (all citation views):
  Show two numbers, clearly labelled:
    Verified Citation Rate: brand_mentions where is_consensus_verified=true
    Raw Mention Rate: all brand_mentions
  Tooltip: "Verified counts only citations confirmed by 2+ engines or authoritative URL."

NEW API ENDPOINTS:
  GET /analytics/:clientId/dual-axis        latest DualAxisScore
  GET /analytics/:clientId/dual-axis/trend  30-day array for chart

EXIT CRITERIA:
  DualAxisScore populates after every SAE crawl
  Dashboard header shows both scores with gap badge
  Alert banner appears when gap > 25
  Verified and Raw citation rates shown separately in all citation views
  Srinivas UAT: run against fidelituscorp.com and sherpavector.com
  Both sets of scores plausible and readable
  10+ new unit tests for dual-axis.service.ts. Total >= 586. TS 0 errors.
--------------------------------------------------
"@
    Write-Checkpoint -P "phase4" -Note $CheckpointNote
}

# ============================================================
# PHASE 5 -- AGGREGATOR URL REPAIR
# ============================================================
function Start-Phase5 {
    Write-Header "Phase 5 -- Aggregator URL Verification and Repair"
    Assert-GoldDust; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are fixing pilot failure F3: Module A (Aggregator Profile Monitor) crawled nothing.
Read CLAUDE.md. Read PRD-v3.md Section 6.

ROOT CAUSE: vertical config had domain names, not verified URL patterns with CSS selectors.
Playwright fired at incomplete paths and found nothing to extract.

MANUAL RESEARCH REQUIRED BEFORE ANY CODE:
  Open a real browser. For each platform below, find a real competitor profile.
  Record the exact URL pattern and CSS selectors that return rating and review count.
  Document everything in docs/aggregator-url-patterns.md before touching any seed files.
  Do not seed any selector you have not personally verified returns a value.

PLATFORMS TO VERIFY:
  Automotive:   CarDekho, ZigWheels
  Real Estate:  99acres, MagicBricks
  HR Services:  Naukri, AmbitionBox
  GCC Advisory: Clutch, NASSCOM member directory
  Healthcare:   Practo, JustDial

docs/aggregator-url-patterns.md format per platform:
  Platform: cardekho
  Test URL used: https://www.cardekho.com/dealers/bangalore/[actual-dealer-slug]/
  Rating selector: (CSS selector you found that returns the number)
  Review count selector: (CSS selector you found that returns the count)
  Completeness fields: (what fields appear on a profile page)
  Verified at: 2026-06-XX
  Notes: any quirks

CODING TASK (only after docs file is complete):
  Update prisma/seed/verticals.seed.ts aggregator_platforms JSON
  Each entry must include:
    platform, url_template, rating_selector, review_count_selector,
    completeness_fields (array), crawl_frequency, selector_verified_at
  Re-run seed: npx ts-node prisma/seed/verticals.seed.ts
  Trigger Module A manually: POST /offsite/aggregator/run-all
  Verify: aggregator_profiles table has records with non-null completeness_score

EXIT CRITERIA:
  docs/aggregator-url-patterns.md complete with all platforms documented
  All selectors verified in browser before seeding
  Module A cron returns structured data for at least 3 real client profiles
  aggregator_profiles table has non-null completeness_score values
--------------------------------------------------
"@
    Write-Checkpoint -P "phase5" -Note $CheckpointNote
}

# ============================================================
# PHASE 6 -- PROMPT EXPANSION
# ============================================================
function Start-Phase6 {
    Write-Header "Phase 6 -- Prompt Library Expansion (50 to 130)"
    Assert-GoldDust; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are expanding the prompt library from 50 to 130 prompts.
Read CLAUDE.md. Read PRD-v3.md Section 7 for the full list of 30 new prompts.

QUALITY CHECKLIST per prompt before seeding:
  1. Phrased as a real Indian user or B2B buyer would type it (not keyword-stuffed)
  2. Includes location where local intent applies
  3. Buyer stage is correct: awareness / consideration / decision / retention
  4. Intent type is correct: purchase_intent / comparison / feature_query /
     ownership / segment / local_discovery / trust_signal / price_query
  5. A realistic client in this vertical could plausibly be cited for this query

SEED TASK:
  Update prisma/seed/prompts.seed.ts with 30 new prompts (6 per vertical)
  Update skip guard to >= 130
  Run: npx ts-node prisma/seed/prompts.seed.ts

VERIFICATION:
  After seeding: trigger manual prompt execution for fidelituscorp.com client
  Command: POST /prompt-engine/clients/{clientId}/run-all
  Wait for extraction to complete
  Check brand_mentions: any going to brand_mention_candidates?
  If more than 20% going to candidates: review CVP threshold with Srinivas

EXIT CRITERIA:
  130 active prompts in DB across all 5 verticals
  All 30 new prompts pass quality checklist (Srinivas reviews)
  Manual execution completes without errors
  CVP Phase B active and filtering correctly
--------------------------------------------------
"@
    Write-Checkpoint -P "phase6" -Note $CheckpointNote
}

# ============================================================
# PHASE 7 -- CONSENSUS CITATION ENGINE
# ============================================================
function Start-Phase7 {
    Write-Header "Phase 7 -- Consensus Citation Engine"
    Assert-GoldDust; Assert-NoCerebras; Assert-Docker; Start-DevStack

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are fixing pilot failure F5: single-engine citation trust.
Read CLAUDE.md. Read PRD-v3.md Section 5.7.

RULE: a citation is consensus-verified when either:
  A: mentioned by 2+ engines independently for the same (prompt_id, day), OR
  B: mentioned by 1 engine AND cited_url is authoritative
     (in vertical.trusted_domains, OR .gov/.edu/.org, OR in aggregator list,
      OR HTTP 200 with word_count > 500 and JSON-LD present)

PRISMA MIGRATION -- add to brand_mentions:
  is_consensus_verified  Boolean @default(false)
  consensus_engine_count Int     @default(1)
  authoritative_url_verified Boolean @default(false)

CONSENSUS SCORER (app/analytics/consensus-scorer.service.ts):
  scoreConsensus(clientId, date): Promise<void>
    1. Group brand_mentions by (prompt_id, client_id, same-day bucket)
    2. For each group: count distinct engines
    3. Count >= 2: set is_consensus_verified=true, consensus_engine_count=count on all records
    4. Count == 1: check cited_url against authority rules
       - In vertical.trusted_domains: authoritative_url_verified=true
       - Domain .gov or .edu or .org: authoritative_url_verified=true
       - In aggregator_platforms URL patterns: authoritative_url_verified=true
       - Else: HTTP GET, check 200 + word_count > 500 + JSON-LD present
       - If any match: is_consensus_verified=true
  Called: after daily extraction cycle completes
  On-demand: POST /analytics/:clientId/consensus

CITATION RATE UPDATE (app/analytics/analytics.service.ts):
  Verified Citation Rate = (is_consensus_verified=true records / total prompt_runs) x 100
  Raw Mention Rate       = (all brand_mentions / total prompt_runs) x 100
  Store both in citation_scores with type field: 'verified' | 'raw'

SPOT CHECK (Srinivas runs this as exit criterion):
  Pick 10 random brand_mentions where is_consensus_verified=true
  For each: manually ask ChatGPT or Perplexity the original prompt_text
  Does the response actually mention the client brand?
  Expected: >= 9 out of 10 confirmed. If below 9: lower threshold and rerun.

EXIT CRITERIA:
  Consensus scorer runs after daily extraction cycle
  is_consensus_verified flags correctly set
  Verified Citation Rate lower than Raw Mention Rate (proves filter active)
  Srinivas spot check: >= 9/10 verified citations are real
  10+ new unit tests. Total >= 596. TypeScript 0 errors.
--------------------------------------------------
"@
    Write-Checkpoint -P "phase7" -Note $CheckpointNote
}

# ============================================================
# PHASE 8 -- ENGINE CLEANUP AND README
# ============================================================
function Start-Phase8 {
    Write-Header "Phase 8 -- Engine Cleanup, Decisions, README"
    Assert-GoldDust

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
This is a cleanup and decision phase. Read CLAUDE.md. Read PRD-v3.md Section 3.

ITEM 1 -- Remove suspended engines from active pipeline:
  In app/prompt-engine/: remove Grok and Google AIO from DEFAULT_ENGINES
    and SCHEDULED_ENGINES arrays
  Update .env.example:
    XAI_API_KEY -- mark as: "# SUSPENDED -- Grok excluded from v3 launch"
    PAGESPEED comments -- note Google AIO suspended
  Active at v3 launch: ChatGPT (gpt-4o), Perplexity (sonar-large), Gemini (gemini-1.5-pro),
    Claude (claude-sonnet-4-6) = 4 engines
  Update CLAUDE.md active engine list

ITEM 2 -- Google AI Overviews proxy decision (Srinivas decides, then code follows):
  Option A: Brightdata India residential proxy
    Set BRIGHTDATA_USERNAME, BRIGHTDATA_PASSWORD as shell env vars (never in git)
    Configure Playwright proxy in google-aio.engine.ts
    Rate limit: 1 request per 5 minutes per tenant
    Risk: Google ToS on automated queries
  Option B (recommended for v3): Exclude Google AIO, document as known limitation
    Add to README Known Limitations section
    Add to v3.1 roadmap in CLAUDE.md
  Document decision in CLAUDE.md before closing this phase.

ITEM 3 -- Write the README (currently 1 byte):
  README.md must cover:
    What CitationIQ is (2 paragraphs, clear value prop for Indian brands)
    Architecture overview (text diagram is fine)
    Docker local setup (step by step, copy-paste commands)
    Environment variables reference (all vars with descriptions)
    Model routing table (Haiku / Sonnet / Opus / what is removed)
    Active engines (4) and suspended engines (2) with reasons
    Known limitations (Google AIO, Grok)
    Running tests
    Phase status and what is next

EXIT CRITERIA:
  Grok and Google AIO removed from DEFAULT_ENGINES and SCHEDULED_ENGINES
  Google AIO proxy decision documented in CLAUDE.md
  README.md written, committed, not 1 byte
  CLAUDE.md active engine list accurate
--------------------------------------------------
"@
    Write-Checkpoint -P "phase8" -Note $CheckpointNote
}

# ============================================================
# PHASE 9 -- RAZORPAY LIVE + BETA
# ============================================================
function Start-Phase9 {
    Write-Header "Phase 9 -- Razorpay Live + Internal Beta"

    Write-Host @"

RAZORPAY LIVE KEYS (manual -- do before opening Claude Code):
  1. https://dashboard.razorpay.com > Settings > API Keys > Generate Live Key
  2. Complete KYC if not done (required for live INR transactions)
  3. Set as SHELL ENV VARS (not in .env, not in git):
       `$Env:RAZORPAY_KEY_ID = "rzp_live_..."
       `$Env:RAZORPAY_KEY_SECRET = "..."
       `$Env:RAZORPAY_WEBHOOK_SECRET = "..."
  4. In .env: RAZORPAY_STUB=false
  5. Test card: 4111 1111 1111 1111, any future date, any CVV
  6. Run: npm run test:e2e -- --testPathPattern billing
  7. Verify invoice PDF generated and emailed correctly

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
You are setting up the internal beta for CitationIQ v3.
Read CLAUDE.md. Razorpay live keys are set in shell environment.

VERIFY BILLING:
  RAZORPAY_STUB=false must be in .env
  Run: npm run test:e2e -- --testPathPattern billing
  Full billing cycle must pass: subscribe, webhook, invoice, cancel

INTERNAL BETA -- ONBOARD 3 INTERNAL BRANDS:
  Brand 1: Fidelitus GCC Nexus
    website: fidelituscorp.com
    vertical: gcc_advisory
    city: Bangalore
    competitors: seed 5 real GCC advisory firms (not Cerebras-invented ones)
  Brand 2: SherpaVector
    website: sherpavector.com
    vertical: gcc_advisory
    city: Bangalore
    competitors: seed 5 real AI strategy consulting firms
  Brand 3: Fidelitus HR Labs
    website: (confirm URL with Srinivas)
    vertical: hr_services
    city: Bangalore
    competitors: seed 5 real HR staffing firms in Bangalore

  Onboard on Growth plan trial (14-day)
  After onboarding: trigger SAE audit manually for each brand
  After SAE: trigger first prompt run manually (do not wait for 2AM cron)
  Run 4 consecutive Monday briefs

BRIEF REVIEW CHECKLIST (Srinivas checks each brief before email sends):
  [ ] Citation rates are non-zero and plausible
  [ ] All competitor names in brief are real, verified companies
  [ ] Recommended actions are specific and actionable
  [ ] Content drafts (if any) pass visual quality check
  [ ] No Cerebras-style generic output anywhere

EXIT CRITERIA:
  Billing cycle passes in test mode
  3 internal brands active and running
  4 Monday briefs generated, Srinivas reviews and approves each
  All citation data verified: zero hallucinated competitor names
  Srinivas issues green light for external clients
--------------------------------------------------
"@
    Write-Checkpoint -P "phase9" -Note $CheckpointNote
}

# ============================================================
# PHASE 10 -- DESIGN PARTNERS
# ============================================================
function Start-Phase10 {
    Write-Header "Phase 10 -- External Design Partners"

    Write-Host @"

PASTE THIS INTO CLAUDE CODE TO START THE SESSION:
--------------------------------------------------
  STANDARD SESSION SYSTEM PROMPT (paste this at the top of every Claude Code session):
  -----------------------------------------------------------------------
  SUPERPOWERS ACTIVE. WORKFLOW: brainstorm then write plan then execute plan.
  PDCA PER TASK: Plan (write + get approval) Do (approved scope only)
  Check (tests + exit criteria) Act (commit + checkpoint).
  GSD: ship working code this session, no orphaned code, one file scope.
  REGRESSION: run full test suite before closing, count must not drop.
  CONTEXT: monitor pct, at 50pct finish unit then /clear, NEVER /compact.
  MCP: Context7 resolve-library-id before any library call.
       Sequential Thinking for architecture decisions.
       Memory MCP to persist decisions. Filesystem MCP to read files.
  FIRST RESPONSE: read CLAUDE.md, read latest checkpoint,
  state phase and what you will build, wait for go-ahead before any code.
  GOLD DUST: ANTHROPIC_API_KEY never in .env or git -- shell var only.
  -----------------------------------------------------------------------
CitationIQ v3 is ready for external clients. Read CLAUDE.md.

ONBOARD 5 EXTERNAL CLIENTS FROM FIDELITUS PORTFOLIO:
  Preferred verticals: GCC Advisory, HR Services, Real Estate
  Per client:
    30-minute onboarding call (Srinivas leads)
    Select vertical
    Confirm and seed 5-8 real competitors (CVP Phase A verifies them on Sunday)
    Trigger SAE audit after onboarding
    Trigger first prompt run manually
    Show client dashboard with dual-axis scores explained
    Set expectation: full brief on next Monday

MONITORING DURING 4-WEEK BETA:
  Super admin dashboard: check all 5 clients daily
  Anomaly alerts: respond within 4 hours
  Content drafts: Srinivas reviews every generated draft before client can approve it
    (add reviewer gate: Srinivas must approve before client_manager is notified)
  Weekly spot check: manually query ChatGPT/Perplexity for each client's top 3 prompts
    Compare to Verified Citation Rate in platform

WEEK 4 NPS (send to client point of contact):
  "On a scale of 0-10, how likely are you to recommend CitationIQ?"
  "What was most valuable?"
  "What was most frustrating?"
  "What should we fix before public launch?"

EXIT CRITERIA:
  5 external clients active for 4 consecutive weeks
  NPS >= 50
  Zero complaints about hallucinated competitor names
  Zero complaints about poor content quality
  All content approved by Srinivas before external clients saw it
  Srinivas issues commercial launch green light
--------------------------------------------------
"@
    Write-Checkpoint -P "phase10" -Note $CheckpointNote
}

# ============================================================
# DEBUG
# ============================================================
function Start-Debug {
    Write-Header "Debug Session"
    Assert-GoldDust; Assert-Docker; Start-DevStack
    Write-Info "One error per session. One file per session."
    Write-Info "Read latest checkpoint first. Write checkpoint before closing."
    Write-Checkpoint -P "debug" -Note $CheckpointNote
}

# ============================================================
# MAIN
# ============================================================
if (-not (Test-Path $LOG_DIR)) { New-Item -ItemType Directory -Path $LOG_DIR -Force | Out-Null }
$log = "$LOG_DIR\session-$(Get-Date -Format 'yyyy-MM-dd_HH-mm').log"
Start-Transcript -Path $log -Append | Out-Null

Write-Header "CitationIQ v3 -- $Phase"
Write-Info "$(Get-Date -Format 'yyyy-MM-dd HH:mm') IST"
Write-Info "Repo: katharguppe/CitationIQ"
Write-Info "Local: $ROOT"

switch ($Phase) {
    "phase1-sae-microservice"      { Start-Phase1 }
    "phase2-cvp-competitor-verify" { Start-Phase2 }
    "phase3-content-overhaul"      { Start-Phase3 }
    "phase4-dual-axis-dashboard"   { Start-Phase4 }
    "phase5-aggregator-repair"     { Start-Phase5 }
    "phase6-prompt-expansion"      { Start-Phase6 }
    "phase7-consensus-citation"    { Start-Phase7 }
    "phase8-engine-cleanup"        { Start-Phase8 }
    "phase9-razorpay-beta"         { Start-Phase9 }
    "phase10-design-partners"      { Start-Phase10 }
    "debug"                        { Start-Debug }
    "status"                       { Show-Status }
}

Write-Host ""
Write-Host "  PDCA" -ForegroundColor Cyan
Write-Info "Plan   : write it out, get Srinivas go-ahead, then code"
Write-Info "Do     : approved scope only -- nothing extra"
Write-Info "Check  : tests pass, exit criteria met, no regressions"
Write-Info "Act    : commit, fill checkpoint, update CLAUDE.md phase"
Write-Host ""
Write-Host "  GSD" -ForegroundColor Cyan
Write-Info "Ship working code this session -- no orphaned code at close"
Write-Info "Blocked 15 min: stop, checkpoint, re-plan next session"
Write-Info "Never refactor + feature-add in same session"
Write-Host ""
Write-Host "  STANDARD RIG" -ForegroundColor Cyan
Write-Info "Superpowers  : brainstorm then write plan then execute plan"
Write-Info "Context7     : resolve-library-id before every library call"
Write-Info "Sequential T : architecture decisions and complex debugging"
Write-Info "Memory MCP   : persist decisions across sessions"
Write-Info "Filesystem   : read files -- never paste whole files to chat"
Write-Host ""
Write-Host "  CONTEXT" -ForegroundColor Cyan
Write-Info "50 pct: finish unit, /clear, new session"
Write-Info "NEVER /compact -- use /clear only"
Write-Info "80 pct rule: checkpoint and hand off before context fills"
Write-Host ""
Write-Host "  HARD RULES" -ForegroundColor Cyan
Write-Info "Gold dust    : ANTHROPIC_API_KEY never in .env or git"
Write-Info "Tests floor  : 526 + new tests, never go below"
Write-Info "One phase    : exit criteria pass before next phase starts"
Write-Info "First response: read CLAUDE.md + checkpoint, state plan, wait"
Write-Host ""

Stop-Transcript | Out-Null
