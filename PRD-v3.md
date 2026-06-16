# CitationIQ PRD v3.0
**Owner:** Srinivas Katharguppe Subbaramaiah / Fidelitus Corp / SherpaVector
**Date:** June 2026
**Status:** Approved for Production Build
**Repo:** katharguppe/CitationIQ
**Local Path:** D:\staging\CitationIQ
**Build Model:** Solo -- Srinivas + Claude Code

---

## 0. The One-Line Mission

CitationIQ is the production-grade AEO platform for Indian brands.
It monitors how AI engines represent those brands, diagnoses why competitors
are cited instead, generates content that fixes the gap, and proves it worked.
Claude does all the thinking. Everything else just moves data.

---

## 1. What We Are Starting With

Clone prathameshjagtap607/CitationIQ directly into D:\staging\CitationIQ.
Transfer repo to katharguppe/CitationIQ on GitHub.
Keep the 526 passing tests as a floor. Do not delete working code.
Overwrite only what is broken, missing, or wrong-model.

What is confirmed working and stays:
- Auth module (JWT RS256, MFA, lockout, refresh rotation)
- Tenant + client + competitor CRUD
- Vertical config engine with 5 seeded verticals
- Prompt library structure (50 prompts, schema intact)
- Bull queue + worker pool architecture
- Analytics service (citation scoring, share of voice)
- Weekly brief pipeline (structure, cron, email via SendGrid)
- Billing module (Razorpay stub, plan enforcement, trial flow)
- Notification engine
- Super admin platform
- All NestJS module boundaries
- Docker Compose (dev + prod)
- GitHub Actions CI/CD
- Prisma schema and migration history

What is confirmed broken and gets overwritten:
- Brand mention extraction (hallucinated competitors, no confidence gating)
- Content generation (Cerebras model, weak prompt, no hard gates)
- Aggregator profile monitor (no verified URL patterns, crawls nothing)
- Gap report engine (no site audit ground truth, comparisons are fictional)
- Prompt execution engine (single-engine trust, no consensus layer)
- Dashboard (missing dual-axis score, no verified vs raw separation)
- Google AI Overviews engine (Playwright bot-detected, unresolved)
- Grok engine (API access unconfirmed, excluded until verified)
- README (1 byte, useless)

What is entirely new and gets built from zero:
- Site Audit Engine (SAE) -- Python FastAPI microservice
- Competitor Verification Pipeline (CVP)
- Context Assembler for content generation
- Dual-axis score system (SEO Score vs AI Visibility Score)
- Consensus Citation Engine
- AEO hard validation gate suite
- India aggregator URL patterns (verified, not placeholder)
- 30 India-specific prompts

---

## 2. What the Four External Repos Contribute

These repos are absorbed into CitationIQ architecture.
We do not fork them. We do not reference them at runtime.
We extract their best ideas and build them natively in TypeScript and Python.

### AgriciDaniel/claude-seo (7.2k stars, 271 tests, MIT)

We absorb:
- The 10-principle audit framework (PERCEIVE / ANALYZE / VALIDATE / ACT)
  as the thinking structure inside gap report generation prompts
- Passage citability scoring: 134-167 word self-contained answer blocks,
  question-format H2/H3 headings, attribution density measurement
- Schema deprecation registry: HowTo dead Sept 2023, FAQPage restricted
  to govt/healthcare Aug 2023, SpecialAnnouncement retired July 2025,
  ClaimReview/LearningVideo/CourseInfo retired June 2025
- E-E-A-T signal detection checklist: author bylines, Person schema,
  credential indicators, fact-check attribution
- Evidence-based llms.txt posture: llms.txt is NOT a citation lever.
  Presence check only, 5 points max.
- AI crawler allowlist for robots.txt:
  GPTBot, ClaudeBot, PerplexityBot, GoogleBot-Extended,
  cohere-ai, anthropic-ai, Applebot-Extended, ChatGPT-User
- SPA-aware Playwright rendering approach for the diagnostic crawler

### Auriti-Labs/geo-optimizer-skill (Python, MCP, CLI)

We absorb:
- The 47-signal scoring rubric distilled into SAE scoring algorithm
- Live citation verification architecture: fire real queries at real engines,
  detect brand mention, identify competitor citations, report gap
- robots.txt AI-crawler allowlist generation as a fix action output
- AutoGEO ICLR 2026 research findings injected into content generation
  system prompts as ground-truth AEO principles

### Hainrixz/claude-seo-ai (two-axis auditor)

We absorb:
- Non-negotiable rule: SEO Score and AI Visibility Score are two
  separate axes. Never average them. Never blend them. Show both.
  A page can rank well in Google and be completely invisible to Claude.
  This delta is the primary client education narrative and dashboard headline.
- Fix action outputs: llms.txt generator, robots.txt AI patcher,
  JSON-LD schema builder -- built as downloadable fix artifacts

### ngstcf/ai-seo-auditor (Python, structured signal audit)

We absorb:
- Content freshness classification: Fresh (<90 days), Aging (90-365),
  Stale (365-730), Very Stale (>730 days)
- Question-format heading scoring: H2/H3 phrased as questions
  statistically increase AI citation likelihood
- Authoritative external citation check: .gov, .edu, .org links
- AI discovery file trifecta: /llms.txt, /llms-full.txt, /.well-known/ai.json

---

## 3. Model Policy (Non-Negotiable, No Exceptions)

Claude Haiku (claude-haiku-4-5-20251001):
  Brand mention extraction from AI engine responses
  Weekly brief generation
  Quota enforcement checks
  Any automated task running more than 100 times per day

Claude Sonnet (claude-sonnet-4-6):
  ALL content generation: FAQ page, comparison page, entity authority page,
    segment article
  Gap report plain English summaries
  SAE signal interpretation and recommendation generation
  Community response drafts
  PR press release drafts
  Context Assembler synthesis
  Any task requiring quality prose or AEO-competent output

Claude Opus:
  Architecture review sessions only (not in any automated pipeline)
  At most once per phase, with Srinivas

Cerebras: PERMANENTLY REMOVED from all code paths.
Grok: SUSPENDED until xAI API access confirmed. Excluded from v3 launch.
Google AI Overviews: SUSPENDED until residential proxy decision made.
Active engines at v3 launch: ChatGPT, Perplexity, Gemini, Claude = 4 engines.

All other LLMs (ChatGPT, Perplexity, Gemini) are MONITORED TARGETS ONLY.
They are the engines we query to check if clients are cited.
They generate nothing inside CitationIQ. Claude generates everything.

---

## 4. Pilot Failure Autopsy (The Five Failures Being Fixed)

F1 -- Competitor extraction hallucinated brand names.
  Root cause: ExtractionResolver matched against unverified seeds with no
  confidence threshold. Haiku invented plausible-sounding names.
  Fix: Competitor Verification Pipeline with confidence floor of 0.75.

F2 -- FAQ content was generic, AEO-incompetent, and wrong-model.
  Root cause: Cerebras llama3.1-8b (not Sonnet as PRD specified),
  thin context (no competitor audit data, no site audit, no gap report),
  validators existed but did not hard-block bad drafts.
  Fix: Sonnet everywhere, Context Assembler, 7 hard validation gates.

F3 -- Aggregator monitor crawled nothing.
  Root cause: vertical config had domain names, not profile URL templates
  with verified CSS selectors. Playwright fired at blank paths.
  Fix: manually verify each selector on a live page before seeding.

F4 -- Gap reports had no ground truth.
  Root cause: No site audit layer. Gap report compared AI citation rates
  but had zero knowledge of why -- no schema analysis, no freshness data,
  no E-E-A-T signals, no competitor page audit.
  Fix: SAE microservice audits both client and competitor URLs weekly.

F5 -- Single-engine citation trust.
  Root cause: one engine returning a hallucinated citation was stored as
  ground truth with no cross-validation.
  Fix: Consensus Citation Engine -- citation trusted only when 2+ engines
  independently agree, or 1 engine cites a URL verified as authoritative.

---

## 5. New Components (Built From Zero)

### 5.1 Site Audit Engine (SAE)

Language: Python 3.11
Framework: FastAPI
Port: 4000 (internal Docker network only, never exposed)
Triggered by: NestJS SiteAuditService via HTTP POST /audit
Returns: SiteAuditResult JSON (persisted by NestJS in site_audits table)

Directory: services/site-audit/
  main.py
  models.py               SiteAuditResult Pydantic schema
  crawler.py              Playwright SPA-aware fetcher
  auditors/
    schema.py             extruct -- JSON-LD extraction, type validation,
                          deprecated type detection
    freshness.py          htmldate -- Fresh/Aging/Stale/Very Stale
    eeat.py               author byline, Person schema, credentials, citations
    ai_discovery.py       llms.txt, llms-full.txt, ai.json, robots.txt bots
    citability.py         passage length scoring, question heading count
    technical.py          title, meta, canonical, sitemap, heading structure,
                          internal links, external authority links
    cwv.py                PageSpeed API if PAGESPEED_API_KEY set, else estimate
  requirements.txt
  Dockerfile
  smoke_test.py

SAE SEO Score (0-100):
  title tag present and 30-70 chars: 10pts
  meta description present and 120-160 chars: 10pts
  canonical URL present: 5pts
  sitemap.xml accessible: 5pts
  robots.txt present and not blocking crawlers: 5pts
  H1 exists and is unique: 5pts
  internal link count > 5: 5pts
  HTTPS enforced: 5pts
  CWV LCP < 2.5s (PageSpeed): 25pts
  valid heading hierarchy: 5pts
  external authority links (.gov .edu .org): 5pts
  schema inventory not empty: 10pts

SAE AI Visibility Score (0-100):
  llms.txt exists (presence only, not citation lever): 5pts
  AI crawlers explicitly allowed in robots.txt: 10pts
  JSON-LD present and parses without error: 15pts
  No deprecated schema types detected: 5pts
  Passage citability score (avg 134-167 word blocks): 20pts
  Question-format headings (H2/H3 as questions): 10pts
  E-E-A-T signals present: 15pts
  Content freshness (Fresh=10, Aging=5, Stale=0, Very Stale=-5): 10pts
  Entity sameAs links in schema: 10pts

Deprecated schema types (flag, deduct 5pts each):
  HowTo, FAQPage (non-govt/healthcare), SpecialAnnouncement,
  ClaimReview, LearningVideo, CourseInfo

### 5.2 Competitor Verification Pipeline (CVP)

Phase A -- Seed Verification (Sunday 1AM IST cron):
  For each active competitor in DB:
    HTTP GET competitor.website_url (timeout 10s, 3 retries)
    404 or timeout: mark is_verified=false, fire alert
    200: extract title/H1, fuzzy match vs stored name (fuse.js)
    Match confidence < 0.8: flag for manual review
    Store: verified_at, canonical_url, http_status, verification_confidence
  New Competitor fields: is_verified, verified_at, canonical_url,
    verification_confidence, http_status

Phase B -- Extraction Confidence (runs after every Haiku extraction):
  For each brand name extracted from AI engine response:
    Fuzzy match against is_verified=true competitor list
    Confidence >= 0.75: store in brand_mentions (existing flow)
    Confidence < 0.75: store in brand_mention_candidates (new table)
  Citation rate calculations use only brand_mentions
  brand_mention_candidates surface in tenant admin UI for manual confirm/reject

New table: brand_mention_candidates
  id, run_id, brand_name, match_confidence, matched_competitor_id (nullable),
  raw_context, status (pending/confirmed/rejected), reviewed_by, reviewed_at

### 5.3 Context Assembler

Service: app/content-agent/context-assembler.service.ts
Called before every content generation call to Sonnet.

Assembles full context package:
  client: name, brand, vertical, city, aliases, description, keywords,
    known competitors, digital handles
  site_audit: latest site_audits record -- schema inventory, freshness,
    E-E-A-T signals, AI visibility score, passage citability,
    question heading count, deprecated schema flags
  competitor_audits: SAE results for top 3 cited competitor URLs
  gap_report: latest gap_reports record -- on_site_gaps, off_site_gaps,
    recommended_actions, client_advantages_over_competitors
  prompt_data: exact prompt text, intent_type, buyer_stage, city context,
    30-day citation rate, which engines cite and which do not
  vertical_config: trusted_domains, aggregator_platforms, schema_types
  competitor_citation_snippets: actual context_snippet text from brand_mentions
    where top 3 competitors were cited

Returns: ContextPackage JSON, injected into Sonnet system prompt.

### 5.4 AEO Content System Prompt (Sonnet, hardened)

SYSTEM PROMPT FOR FAQ PAGE:
---
You are an AEO content specialist. Your output will be published on a website
to get cited by ChatGPT, Perplexity, Gemini, and Claude. Every rule below is
enforced by automated validators. Violations cause REJECTION and regeneration.

CLIENT: {{brand_name}} | CITY: {{city}} | VERTICAL: {{vertical}}
TARGET QUERY: {{prompt_text}} | INTENT: {{intent_type}}
CURRENT CITATION RATE: {{citation_rate_30d}}%
TOP CITED COMPETITORS: {{competitor_list}}
WHAT COMPETITOR PAGES HAVE THAT THIS CLIENT LACKS: {{on_site_gaps}}
WHAT AI ENGINES SAY ABOUT COMPETITORS: {{competitor_citation_snippets}}

MANDATORY RULES (every violation = rejection):
1. FIRST SENTENCE IS THE ANSWER. No preamble.
   BANNED: "Great question", "In today's world", "When it comes to",
   "Certainly", "Of course", "Sure,", "I'm glad", "Absolutely".
2. TWO SPECIFIC DATA POINTS per answer minimum: price, star rating with source,
   year, percentage, named certification, named award, measured metric.
3. WORD COUNT: Every answer is 60-90 words. Count before submitting.
4. NO UNSOURCED SUPERLATIVES: best, leading, top, premier, most trusted,
   number one, industry-leading only with a named source in same sentence.
5. CITY NAME IN EVERY ANSWER where intent is local.
6. COMPETITOR COMPARISON IN MINIMUM TWO ANSWERS where client has advantage.
7. QUESTION-FORMAT HEADINGS: every H2 and H3 starts with
   What, How, Which, Why, Where, When, Is, Are, Can, Does, Should.
8. SELF-CONTAINED PASSAGES: each answer reads correctly in isolation.
9. SCHEMA: Article with speakable cssSelector="article p".
   DO NOT use FAQPage (restricted to govt and healthcare).
   DO NOT use HowTo (deprecated September 2023).
10. JSON-LD must parse without error. Do not truncate the schema block.

OUTPUT: JSON with two keys:
  "html_content": full HTML page as string
  "schema_json": JSON-LD block as parsed object
---

### 5.5 Hard Validation Gates (7 gates, all hard blocks)

Service: app/content-agent/validators/hard-gates.service.ts

Gate 1 JSON_LD_VALID: JSON.parse(schema_json) must not throw
Gate 2 ANSWER_WORD_COUNT: every answer 60-90 words
Gate 3 DATA_POINTS: minimum 2 data points per answer
Gate 4 NO_DEPRECATED_SCHEMA: no HowTo, FAQPage, SpecialAnnouncement,
  ClaimReview, LearningVideo, CourseInfo in schema_json
Gate 5 NO_BANNED_SUPERLATIVES: best/leading/top/premier without named source
Gate 6 NO_BANNED_OPENERS: first 10 words of each answer checked
Gate 7 CITY_IN_LOCAL: city name in every answer when intent is local

On any gate failure:
  Build injection: "REJECTED. Violations: Gate N (name): answer X -- reason."
  Prepend to next prompt. Max 2 retries (3 total attempts).
  After 3 failures: store ContentOutput status=generation_failed,
    failure_log JSON, notify Srinivas via Notification (severity: high).
  NEVER store a failed draft as a reviewable draft.

### 5.6 Dual-Axis Score System

New entity: dual_axis_scores
  id, client_id, date, seo_score, ai_visibility_score,
  seo_delta_7d, ai_visibility_delta_7d,
  score_gap (ai_visibility_score minus seo_score, can be negative)

Dashboard header:
  Left: SEO Score with 7-day delta and sparkline
  Centre: Gap badge
    |gap| < 10:  green  "Scores Aligned"
    |gap| 10-25: yellow "AI Visibility Lagging"
    |gap| > 25:  red    "Critical AI Visibility Gap"
  Right: AI Visibility Score with 7-day delta and sparkline

Alert banner when score_gap > 25:
  "Your site ranks well in traditional search but AI engines rarely cite it.
   Your AI Visibility Score is {gap} points below your SEO Score.
   Your gap report has specific fixes ordered by citation impact."

Citation display:
  Verified Citation Rate: from consensus-verified brand_mentions only
  Raw Mention Rate: all mentions before consensus filter
  Both shown with clear labels and tooltip explanation.

### 5.7 Consensus Citation Engine

A citation is trusted and enters Verified Citation Rate only when:
  Condition A: mentioned by 2 or more engines independently, OR
  Condition B: mentioned by 1 engine AND cited_url resolves to a domain
    in vertical.trusted_domains, OR .gov/.edu/.org, OR
    in the vertical's aggregator_platforms list

New fields on brand_mentions:
  is_consensus_verified (boolean)
  consensus_engine_count (int)
  authoritative_url_verified (boolean)

Domain authority proxy (no Ahrefs needed):
  Domain in vertical.trusted_domains: verified = true
  Domain is .gov or .edu: verified = true
  Domain in aggregator_platforms list: verified = true
  Domain returns 200, word count > 500, has structured data: verified = true (soft)
  Domain returns 404 or thin content: verified = false

---

## 6. India Aggregator URL Patterns

Srinivas must manually visit each URL in a real browser, find the CSS selector
for rating and review count, confirm it extracts correctly, THEN seed.
No placeholder selectors. Verified only.

Automotive:
  CarDekho: https://www.cardekho.com/dealers/{city-slug}/{brand-slug}/
  ZigWheels: https://www.zigwheels.com/dealers/{city-slug}/{brand-slug}

Real Estate:
  99acres: https://www.99acres.com/real-estate-agents-in-{city-slug}-ffid-1/
  MagicBricks: https://www.magicbricks.com/real-estate-agents/{city-slug}
  SquareYards: https://www.squareyards.com/real-estate-agents/{city-slug}

HR Services:
  Naukri: https://www.naukri.com/recruitment-consultant-in-{city-slug}
  AmbitionBox: https://www.ambitionbox.com/overview/{company-slug}-overview

GCC Advisory:
  Clutch: https://clutch.co/profile/{company-slug}
  NASSCOM: https://nasscom.in/members/

Healthcare:
  Practo (Hospital): https://www.practo.com/{city-slug}/hospital/{slug}
  JustDial: https://www.justdial.com/{city-slug}/{vertical-term}

All patterns stored in vertical.aggregator_platforms JSON with:
  platform, url_template, rating_selector, review_count_selector,
  completeness_fields, crawl_frequency, selector_verified_at

---

## 7. Prompt Library Expansion (50 to 130)

30 new India-specific prompts, 6 per vertical.

GCC Advisory (6):
  "Which GCC advisory firm in Bangalore has set up the most tech GCCs"
  "Best GCC setup consultant for a US fintech company entering India"
  "GCC establishment cost in Hyderabad vs Pune 2025"
  "Top GCC advisory firms certified by NASSCOM for end-to-end operations"
  "India GCC market entry advisory for European manufacturing companies"
  "GCC talent acquisition partner for semiconductor companies in Chennai"

Real Estate (6):
  "Best commercial real estate broker Bangalore whitefield 2025"
  "Top real estate consultants for IT park leasing Hyderabad"
  "Office space advisory for GCC companies entering Bangalore"
  "Which real estate developer in Pune has best RERA compliance record"
  "Affordable residential projects in Bangalore under 80 lakhs 2025"
  "Fractional ownership real estate platforms India 2025"

HR Services (6):
  "Best staffing firm for IT roles Bangalore 2025 Glassdoor rating above 4"
  "Which recruitment agency places most GCC talent in India"
  "Top executive search firm for C-suite roles Bangalore 2025"
  "Contract staffing agency for fintech companies India with compliance track"
  "HR outsourcing firm Bangalore with lowest client attrition 2025"
  "Best payroll outsourcing company India mid-sized companies"

Automotive (6):
  "Most trusted Maruti dealer in Bangalore with highest customer satisfaction"
  "EV dealer Bangalore with best post-sales service and certified technicians"
  "Which car dealer in Pune gives best exchange value above market"
  "Hyundai dealer Bangalore with doorstep service and loaner car"
  "Most affordable certified used car dealer Hyderabad 2025"
  "Best two-wheeler dealer Chennai with EMI and service package"

Healthcare (6):
  "Top multispeciality hospital Bangalore with NABH accreditation 2025"
  "Best oncology hospital Bangalore with patient satisfaction above 90 percent"
  "Affordable fertility clinic Bangalore with highest IVF success rate 2025"
  "Best diagnostics lab Bangalore with home collection and same day report"
  "Which Bangalore hospital has shortest waiting time for cardiology OPD"
  "Best physiotherapy clinic Bangalore with sports injury specialization"

---

## 8. Data Model Additions (New Prisma Entities)

site_audits:
  id, client_id, url, crawled_at, seo_score, ai_visibility_score,
  schema_inventory (Json), schema_deprecated_types (Json),
  content_freshness (Json), eeat_signals (Json), ai_discovery_files (Json),
  passage_citability_score, question_heading_count, cwv_estimate (Json),
  internal_link_count, external_authority_links, previous_audit_id,
  delta_seo_score, delta_ai_visibility_score

competitor_site_audits:
  Same structure as site_audits but with competitor_id

brand_mention_candidates:
  id, run_id, brand_name, match_confidence, matched_competitor_id,
  raw_context, status (pending/confirmed/rejected), reviewed_by, reviewed_at

dual_axis_scores:
  id, client_id, date, seo_score, ai_visibility_score,
  seo_delta_7d, ai_visibility_delta_7d, score_gap

competitor_verification_log:
  id, competitor_id, verified_at, canonical_url, http_status,
  verification_confidence, is_verified, failure_reason

content_generation_failures:
  id, client_id, target_prompt_id, type, attempted_at, retry_count,
  failure_log (Json), gate_failures (Json), last_prompt_sent, notified_at

Additions to existing entities:
  Competitor: is_verified, verified_at, canonical_url, verification_confidence
  brand_mentions: is_consensus_verified, consensus_engine_count,
    authoritative_url_verified
  ContentOutput: failure_log (Json), gate_failures (Json)

---

## 9. Phase Plan

Phase 0 -- Transfer and Baseline
  Transfer repo to katharguppe/CitationIQ. Clone. Create v3 branch.
  Confirm 526 tests pass. Create 8 GitHub Issues. Update CLAUDE.md.
  Exit: clean repo, 526/526, CLAUDE.md v3 header confirmed.

Phase 1 -- SAE Microservice
  Build services/site-audit/ Python FastAPI app.
  All auditors implemented and unit tested.
  NestJS SiteAuditService persists results to site_audits table.
  Exit: SAE returns valid JSON for fidelituscorp.com and sherpavector.com.
  Srinivas verifies scores are plausible. Tests >= 541.

Phase 2 -- Competitor Verification Pipeline
  CVP Phase A: Sunday cron, HTTP verification, fuse.js confidence scoring.
  CVP Phase B: extraction confidence gate, brand_mention_candidates table.
  Tenant admin UI: Unverified Mentions tab, confirm/reject workflow.
  Exit: 7-day run on fidelituscorp.com client, zero hallucinated names confirmed.
  Tests >= 561.

Phase 3 -- Content Generator Overhaul
  Remove all Cerebras (grep must return zero).
  Replace with claude-sonnet-4-6. Build Context Assembler.
  Hardened AEO system prompt. 7 hard validation gates.
  Generate 50 FAQ pages. Srinivas reviews all 50.
  Exit: 50/50 pass quality review, at least 5 generation_failed events logged.
  Tests >= 576.

Phase 4 -- Dual-Axis Score and Dashboard
  dual_axis_scores entity and calculation service.
  Dashboard header: dual gauge with gap badge and sparklines.
  Verified and Raw citation rates separated everywhere.
  Exit: Srinivas UAT on fidelituscorp.com and sherpavector.com. Tests >= 586.

Phase 5 -- Aggregator URL Verification and Repair
  Srinivas manually verifies all aggregator URL patterns and CSS selectors.
  Documents in docs/aggregator-url-patterns.md. Seeds verified patterns.
  Exit: Module A cron returns real data for 3 client profiles.

Phase 6 -- Prompt Library Expansion
  30 new India-specific prompts seeded. Srinivas reviews each.
  Manual execution run for fidelituscorp.com client.
  Exit: 130 active prompts, extraction runs clean.

Phase 7 -- Consensus Citation Engine
  Consensus scoring implemented. is_consensus_verified on brand_mentions.
  Verified and Raw citation rates separated in analytics.
  Exit: Srinivas spot check -- 9/10 verified citations confirmed real.
  Tests >= 596.

Phase 8 -- Engine Cleanup and README
  Grok and Google AIO removed from DEFAULT_ENGINES.
  Google AIO proxy decision documented.
  README written (not 1 byte).
  Exit: CLAUDE.md accurate, README committed.

Phase 9 -- Razorpay Live + Internal Beta
  Razorpay live keys set as shell env vars. RAZORPAY_STUB=false.
  3 internal Fidelitus brands onboarded (GCC Nexus, SherpaVector, HR Labs).
  4 consecutive Monday briefs run and verified.
  Exit: billing works, briefs accurate, zero hallucinated data.

Phase 10 -- External Design Partners
  5 external clients from Fidelitus portfolio. 4-week beta.
  Srinivas reviews all content drafts before client sees them.
  Week 4 NPS survey. Target >= 50.
  Exit: NPS >= 50, zero data quality complaints, commercial launch approved.

---

## 10. Development Rules (Absolute, No Exceptions)

1. CLAUDE ONLY FOR GENERATION. No other LLM generates inside CitationIQ.
2. GOLD DUST. ANTHROPIC_API_KEY never in .env, never in any git-tracked file.
3. ONE PHASE AT A TIME. Exit criteria must pass before next phase starts.
4. HARD GATES ARE HARD. A gate failure stops the draft. It does not log and continue.
5. NO PLACEHOLDER DATA. Aggregator selectors verified before seeding.
6. 80 PERCENT CONTEXT RULE. Hand off Claude Code session before context fills.
7. SRINIVAS UAT required at Phase 1, Phase 3, Phase 4, Phase 9.
8. TESTS FLOOR IS 526. No phase completes with fewer passing tests than before.
9. NO EM DASHES. No non-ASCII characters in any PowerShell file.
10. grep for Cerebras must return zero before Phase 3 closes.

---

## 11. Key IDs and Ports

Stress client ID:     cmonwtk9r00002ku9q59ge1h4
Demo user:            demo@aeo-suite.local / Demo@2026!
Super admin:          srinivas@sherpavector.com / SuperAdmin@2026!
Backend port:         3000
Frontend port:        3001
SAE port:             4000 (internal only)
DB:                   postgres://aeo:aeo_dev@127.0.0.1:5433/aeo_suite
Redis:                redis://localhost:6379

---

*CitationIQ PRD v3.0*
*No MVP. No deferred features. No placeholder data. No other LLMs.*
*Srinivas builds. Claude thinks.*
