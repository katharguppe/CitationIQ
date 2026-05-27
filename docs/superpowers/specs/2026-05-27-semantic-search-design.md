# Semantic Search — Design Spec
**Date:** 2026-05-27
**Feature:** Prompt Semantic Search
**Location:** `/dashboard/[clientId]/prompts`
**Approach:** pgvector + local embeddings (no API key, zero cost)

---

## 1. Overview

Add a semantic search bar to the existing Prompts page that lets clients type any topic and instantly find related prompts by meaning — not just exact words. Entirely additive; zero changes to existing prompt tracking, Generate Prompts, or Run Prompts functionality.

---

## 2. Architecture

### 2.1 Database
- Enable `pgvector` extension: `CREATE EXTENSION IF NOT EXISTS vector;`
- Add nullable `embedding vector(384)` column to `prompts` table via Prisma migration
- On app startup, a one-time backfill job embeds any prompts where `embedding IS NULL`
- Similarity search uses cosine distance: `1 - (embedding <=> query_vector)`

### 2.2 Backend
**New: `EmbeddingService`** (`app/prompts/embedding.service.ts`)
- Uses `@xenova/transformers` with model `Xenova/all-MiniLM-L6-v2` (384-dim, runs locally, no API key)
- `embed(text: string): Promise<number[]>` — converts text to vector
- Singleton pipeline loaded once on module init

**New endpoint:** `GET /prompts/search?q=<query>&clientId=<id>`
- Generates query embedding
- Runs pgvector cosine similarity against prompts table
- Scopes results to: platform prompts + tenant prompts (same scoping as existing `findAll`)
- Returns top 10 results with similarity score (0–1)
- Added to existing `PromptsController` as a new route — no changes to existing routes

**No changes to:**
- `PromptsService.findAll()`
- `PromptsService.generateForClient()`
- `PromptEngineService`
- Any other existing service

### 2.3 Frontend
**Modified: `PromptsClient.tsx`** — search bar added above existing table
- Search input with debounce (300ms)
- While typing: shows spinner
- Results: separate card above the existing table showing top matches
- Each result row: prompt text + intent badge + similarity % pill
- When search is cleared: results card disappears, existing table shows normally
- No changes to existing table, Generate Prompts button, or Run Prompts button

---

## 3. Data Flow

```
Client types "running shoes"
        ↓
Frontend debounces 300ms → GET /prompts/search?q=running+shoes&clientId=xxx
        ↓
PromptsController → EmbeddingService.embed("running shoes") → [0.12, 0.87, ...]
        ↓
Raw SQL via Prisma: SELECT id, text, intent_type, 1-(embedding <=> $1) AS score
                   FROM prompts WHERE embedding IS NOT NULL
                   ORDER BY embedding <=> $1 LIMIT 10
        ↓
Returns: [{ id, text, intent_type, score: 0.94 }, ...]
        ↓
Frontend renders results card above existing table
```

---

## 4. Migration Plan

1. `prisma migrate dev` — adds `embedding vector(384)` nullable column
2. On `PromptsModule` init — `EmbeddingService.backfillMissing()` embeds all 50 existing prompts
3. When new prompts are created — `PromptsService.create()` calls `EmbeddingService.embed()` and saves alongside prompt (additive change only)

---

## 5. New Files

| File | Purpose |
|------|---------|
| `app/prompts/embedding.service.ts` | Local embedding generation + backfill |
| `app/prompts/dto/search-prompts.dto.ts` | DTO for search query params |
| `prisma/migrations/YYYYMMDD_add_prompt_embedding/` | DB migration |

## 6. Modified Files

| File | Change |
|------|--------|
| `app/prompts/prompts.controller.ts` | Add `GET /search` route |
| `app/prompts/prompts.service.ts` | Add `search()` method + embed on create |
| `app/prompts/prompts.module.ts` | Register EmbeddingService |
| `frontend/app/dashboard/[clientId]/prompts/PromptsClient.tsx` | Add search bar + results card |

---

## 7. What Is NOT Changed

- Existing prompt CRUD endpoints
- Generate Prompts button / endpoint
- Run Prompts button / endpoint
- Prompts table display
- Analytics, extraction, SOV, diagnostics
- Any other module

---

## 8. Success Criteria

- Client types a topic → sees semantically related prompts within 1–2 seconds
- Existing prompts page looks and works identically when search bar is empty
- All existing tests pass with zero modifications
- No new API key required
- No external service dependency
