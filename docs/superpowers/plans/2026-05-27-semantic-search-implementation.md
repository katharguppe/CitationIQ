# Semantic Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a semantic search bar to the Prompts page that finds related prompts by meaning using pgvector and local embeddings — zero external API keys, zero changes to existing functionality.

**Architecture:** Enable pgvector in PostgreSQL, add a nullable `embedding` column to prompts, run a local `all-MiniLM-L6-v2` model via `@xenova/transformers` to convert text to 384-dim vectors, and expose a `GET /prompts/search` endpoint. The frontend adds a debounced search bar above the existing prompts table in `PromptsClient.tsx`.

**Tech Stack:** NestJS, Prisma, PostgreSQL 15 + pgvector, `@xenova/transformers`, Next.js 14, TypeScript

---

## Task 1: Enable pgvector and add embedding column

**Files:**
- Modify: `prisma/schema/schema.prisma` (Prompt model)
- Create: migration via `prisma migrate dev`

- [ ] **Step 1: Enable pgvector in the database**

Run in psql (connect to `postgres://aeo:aeo_dev@127.0.0.1:5433/aeo_suite`):
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

- [ ] **Step 2: Add embedding field to Prompt model in schema.prisma**

Find the `model Prompt` block (line ~359) and add the `embedding` field before `@@index` lines:

```prisma
model Prompt {
  id          String     @id @default(cuid())
  vertical_id String?
  tenant_id   String?
  client_id   String?
  text        String
  category    String
  intent_type IntentType
  buyer_stage BuyerStage
  is_active   Boolean    @default(true)
  is_custom   Boolean    @default(false)
  source      String     @default("platform")
  priority    Int        @default(0)
  embedding   Unsupported("vector(384)")?
  created_at  DateTime   @default(now())
  updated_at  DateTime   @updatedAt

  vertical           Vertical?         @relation(fields: [vertical_id], references: [id])
  tenant             Tenant?           @relation(fields: [tenant_id], references: [id])
  client             Client?           @relation(fields: [client_id], references: [id])
  prompt_runs        PromptRun[]
  content_outputs    ContentOutput[]
  agent_reco_results AgentRecoResult[]

  @@index([vertical_id])
  @@index([tenant_id])
  @@index([client_id])
  @@index([vertical_id, is_active])
  @@map("prompts")
}
```

- [ ] **Step 3: Run migration**

```bash
npx prisma migrate dev --name add_prompt_embedding
```

Expected: migration file created, DB column added with no errors.

- [ ] **Step 4: Verify column exists**

```bash
npx prisma db pull --print | grep embedding
```

Expected: line containing `embedding`.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema/schema.prisma prisma/migrations/
git commit -m "feat: add pgvector embedding column to prompts table"
```

---

## Task 2: Install @xenova/transformers

**Files:**
- Modify: `package.json` (root backend)

- [ ] **Step 1: Install the package**

From the project root (where the NestJS `package.json` lives at `D:\staging\aeo-suite\package.json`):

```bash
npm install @xenova/transformers
```

Expected: package added to `node_modules`, `package.json` updated.

- [ ] **Step 2: Verify install**

```bash
node -e "const { pipeline } = require('@xenova/transformers'); console.log('ok');"
```

Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: install @xenova/transformers for local embeddings"
```

---

## Task 3: Create EmbeddingService

**Files:**
- Create: `app/prompts/embedding.service.ts`

- [ ] **Step 1: Create the file**

```typescript
// app/prompts/embedding.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingService.name);
  private extractor: ((texts: string[], opts: object) => Promise<{ data: Float32Array }[]>) | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      // Dynamic import so the heavy model loads after app starts
      const { pipeline } = await import('@xenova/transformers') as {
        pipeline: (task: string, model: string) => Promise<(texts: string[], opts: object) => Promise<{ data: Float32Array }[]>>;
      };
      this.extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
      this.logger.log('Embedding model loaded');
      await this.backfillMissing();
    } catch (err) {
      this.logger.warn(`Embedding model failed to load: ${String(err)} — semantic search disabled`);
    }
  }

  async embed(text: string): Promise<number[] | null> {
    if (!this.extractor) return null;
    try {
      const output = await this.extractor([text], { pooling: 'mean', normalize: true });
      return Array.from(output[0].data);
    } catch {
      return null;
    }
  }

  async backfillMissing(): Promise<void> {
    const prompts = await this.prisma.$queryRaw<{ id: string; text: string }[]>`
      SELECT id, text FROM prompts WHERE embedding IS NULL AND is_active = true LIMIT 200
    `;
    this.logger.log(`Backfilling embeddings for ${prompts.length} prompts`);
    for (const p of prompts) {
      const vec = await this.embed(p.text);
      if (vec) {
        await this.prisma.$executeRaw`
          UPDATE prompts SET embedding = ${`[${vec.join(',')}]`}::vector WHERE id = ${p.id}
        `;
      }
    }
    this.logger.log('Backfill complete');
  }
}
```

- [ ] **Step 2: Register EmbeddingService in PromptsModule**

Edit `app/prompts/prompts.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaModule } from '../prisma/prisma.module';
import { PromptsController } from './prompts.controller';
import { PromptsService } from './prompts.service';
import { QuotaService, REDIS_CLIENT } from './quota.service';
import { QuotaGuard } from './quota.guard';
import { EmbeddingService } from './embedding.service';

@Module({
  imports: [PrismaModule],
  controllers: [PromptsController],
  providers: [
    PromptsService,
    QuotaService,
    QuotaGuard,
    EmbeddingService,
    {
      provide: REDIS_CLIENT,
      useFactory: () => new Redis(process.env['REDIS_URL'] ?? 'redis://localhost:6379'),
    },
  ],
  exports: [PromptsService, QuotaService, QuotaGuard, EmbeddingService],
})
export class PromptsModule {}
```

- [ ] **Step 3: Compile check**

```bash
npx tsc --noEmit -p tsconfig.json
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add app/prompts/embedding.service.ts app/prompts/prompts.module.ts
git commit -m "feat: add EmbeddingService with local all-MiniLM-L6-v2 model"
```

---

## Task 4: Add search DTO and search method to PromptsService

**Files:**
- Create: `app/prompts/dto/search-prompts.dto.ts`
- Modify: `app/prompts/prompts.service.ts`

- [ ] **Step 1: Create search DTO**

```typescript
// app/prompts/dto/search-prompts.dto.ts
import { IsString, MinLength } from 'class-validator';

export class SearchPromptsDto {
  @IsString()
  @MinLength(2)
  q: string;
}
```

- [ ] **Step 2: Add search method to PromptsService**

Add import at the top of `app/prompts/prompts.service.ts`:

```typescript
import { EmbeddingService } from './embedding.service';
import { SearchPromptsDto } from './dto/search-prompts.dto';
```

Update constructor to inject EmbeddingService:

```typescript
constructor(
  private readonly prisma: PrismaService,
  private readonly quotaService: QuotaService,
  private readonly embeddingService: EmbeddingService,
) {}
```

Add `search` method at the end of the class (before closing `}`):

```typescript
async search(dto: SearchPromptsDto, user: RequestUser): Promise<{
  id: string;
  text: string;
  intent_type: string;
  buyer_stage: string;
  category: string;
  score: number;
}[]> {
  const vec = await this.embeddingService.embed(dto.q);
  if (!vec) return [];

  const vectorLiteral = `[${vec.join(',')}]`;
  const isSuperAdmin = user.role === UserRole.super_admin;

  type Row = { id: string; text: string; intent_type: string; buyer_stage: string; category: string; score: number };

  if (isSuperAdmin) {
    return this.prisma.$queryRaw<Row[]>`
      SELECT id, text, intent_type, buyer_stage, category,
             CAST(1 - (embedding <=> ${vectorLiteral}::vector) AS float) AS score
      FROM prompts
      WHERE embedding IS NOT NULL AND is_active = true
      ORDER BY embedding <=> ${vectorLiteral}::vector
      LIMIT 10
    `;
  }

  return this.prisma.$queryRaw<Row[]>`
    SELECT id, text, intent_type, buyer_stage, category,
           CAST(1 - (embedding <=> ${vectorLiteral}::vector) AS float) AS score
    FROM prompts
    WHERE embedding IS NOT NULL
      AND is_active = true
      AND (tenant_id IS NULL OR tenant_id = ${user.tenantId})
    ORDER BY embedding <=> ${vectorLiteral}::vector
    LIMIT 10
  `;
}
```

- [ ] **Step 3: Compile check**

```bash
npx tsc --noEmit -p tsconfig.json
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add app/prompts/dto/search-prompts.dto.ts app/prompts/prompts.service.ts
git commit -m "feat: add semantic search method to PromptsService"
```

---

## Task 5: Add search endpoint to PromptsController

**Files:**
- Modify: `app/prompts/prompts.controller.ts`

- [ ] **Step 1: Add search route**

Add import for `SearchPromptsDto` at the top of `app/prompts/prompts.controller.ts`:

```typescript
import { SearchPromptsDto } from './dto/search-prompts.dto';
```

Add the search route **before** the `@Get(':id')` route (static routes must come before param routes):

```typescript
@Get('search')
@Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
search(@Query() dto: SearchPromptsDto, @Req() req: Request) {
  return this.promptsService.search(dto, req.user as RequestUser);
}
```

Full updated controller for reference:

```typescript
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreatePromptDto } from './dto/create-prompt.dto';
import { UpdatePromptDto } from './dto/update-prompt.dto';
import { QueryPromptsDto } from './dto/query-prompts.dto';
import { SearchPromptsDto } from './dto/search-prompts.dto';
import { PromptsService } from './prompts.service';

@Controller('prompts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PromptsController {
  constructor(private readonly promptsService: PromptsService) {}

  @Get()
  @Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
  findAll(@Query() query: QueryPromptsDto, @Req() req: Request) {
    return this.promptsService.findAll(query, req.user as RequestUser);
  }

  @Get('platform')
  @Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
  findPlatform(@Query() query: QueryPromptsDto) {
    return this.promptsService.findPlatform(query);
  }

  @Get('quota')
  @Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
  getQuota(@Req() req: Request) {
    return this.promptsService.getQuota(req.user as RequestUser);
  }

  @Get('search')
  @Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
  search(@Query() dto: SearchPromptsDto, @Req() req: Request) {
    return this.promptsService.search(dto, req.user as RequestUser);
  }

  @Get(':id')
  @Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager, UserRole.client_viewer)
  findOne(@Param('id') id: string, @Req() req: Request) {
    return this.promptsService.findOne(id, req.user as RequestUser);
  }

  @Post()
  @Roles(UserRole.super_admin, UserRole.tenant_admin)
  create(@Body() dto: CreatePromptDto, @Req() req: Request) {
    return this.promptsService.create(dto, req.user as RequestUser);
  }

  @Patch(':id')
  @Roles(UserRole.super_admin, UserRole.tenant_admin)
  update(@Param('id') id: string, @Body() dto: UpdatePromptDto, @Req() req: Request) {
    return this.promptsService.update(id, dto, req.user as RequestUser);
  }

  @Delete(':id')
  @Roles(UserRole.super_admin, UserRole.tenant_admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  deactivate(@Param('id') id: string, @Req() req: Request) {
    return this.promptsService.deactivate(id, req.user as RequestUser);
  }
}
```

- [ ] **Step 2: Compile check**

```bash
npx tsc --noEmit -p tsconfig.json
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add app/prompts/prompts.controller.ts
git commit -m "feat: add GET /prompts/search endpoint"
```

---

## Task 6: Add frontend API proxy route

**Files:**
- Create: `frontend/app/api/prompts/search/route.ts`

- [ ] **Step 1: Create the proxy route**

```typescript
// frontend/app/api/prompts/search/route.ts
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export async function GET(request: Request) {
  const token = cookies().get('aeo_access_token')?.value;
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') ?? '';
  if (!q) return NextResponse.json([]);

  const res = await fetch(`${API_URL}/prompts/search?q=${encodeURIComponent(q)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) return NextResponse.json([], { status: res.status });
  return NextResponse.json(await res.json());
}
```

- [ ] **Step 2: Compile check**

```bash
cd frontend && npx tsc --noEmit && cd ..
```

Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add frontend/app/api/prompts/search/route.ts
git commit -m "feat: add frontend proxy for GET /prompts/search"
```

---

## Task 7: Add semantic search UI to PromptsClient

**Files:**
- Modify: `frontend/app/dashboard/[clientId]/prompts/PromptsClient.tsx`

- [ ] **Step 1: Add search state and logic**

Add these imports at the top of `PromptsClient.tsx` (after existing imports):

```typescript
import { Search, X } from 'lucide-react';
```

Add these state variables after the existing `useState` declarations (around line 48):

```typescript
const [searchQuery, setSearchQuery] = useState('');
const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
const [searchLoading, setSearchLoading] = useState(false);
```

Add this type definition before the `Props` interface:

```typescript
interface SearchResult {
  id: string;
  text: string;
  intent_type: string;
  score: number;
}
```

Add this search handler function after the existing `handleRunPrompts` function:

```typescript
const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

function handleSearchChange(value: string) {
  setSearchQuery(value);
  if (searchTimeout.current) clearTimeout(searchTimeout.current);
  if (!value.trim()) {
    setSearchResults([]);
    return;
  }
  searchTimeout.current = setTimeout(async () => {
    setSearchLoading(true);
    try {
      const res = await fetch(`/api/prompts/search?q=${encodeURIComponent(value)}`);
      if (res.ok) {
        const data = await res.json() as SearchResult[];
        setSearchResults(data);
      }
    } finally {
      setSearchLoading(false);
    }
  }, 300);
}
```

Add `useRef` to the React import line:

```typescript
import { useState, useRef, FormEvent } from 'react';
```

Wait — `FormEvent` is not used. The existing import is:
```typescript
import { useState } from 'react';
```

Change it to:
```typescript
import { useState, useRef } from 'react';
```

- [ ] **Step 2: Add search bar + results UI**

In the JSX, add the search bar block **after the opening `<div className="space-y-6">` and before the `<div className="flex items-start justify-between...">` header block**:

```tsx
{/* Semantic Search */}
<div className="relative">
  <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 bg-white focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
    {searchLoading
      ? <Loader2 size={15} className="text-slate-400 animate-spin shrink-0" />
      : <Search size={15} className="text-slate-400 shrink-0" />}
    <input
      type="text"
      value={searchQuery}
      onChange={e => handleSearchChange(e.target.value)}
      placeholder="Search prompts by meaning… e.g. 'customer trust'"
      className="flex-1 text-sm text-slate-700 placeholder-slate-400 outline-none bg-transparent"
    />
    {searchQuery && (
      <button onClick={() => { setSearchQuery(''); setSearchResults([]); }}>
        <X size={14} className="text-slate-400 hover:text-slate-600" />
      </button>
    )}
  </div>

  {searchResults.length > 0 && (
    <div className="mt-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-100">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
          {searchResults.length} related prompts found
        </p>
      </div>
      <ul className="divide-y divide-slate-100">
        {searchResults.map(r => (
          <li key={r.id} className="px-4 py-3 flex items-center justify-between gap-4">
            <p className="text-sm text-slate-700 flex-1">{r.text}</p>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${INTENT_BADGE[r.intent_type] ?? 'bg-slate-100 text-slate-600'}`}>
                {r.intent_type.replace(/_/g, ' ')}
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                {Math.round(r.score * 100)}% match
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )}

  {searchQuery && !searchLoading && searchResults.length === 0 && (
    <div className="mt-2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-400">
      No related prompts found for &quot;{searchQuery}&quot;
    </div>
  )}
</div>
```

- [ ] **Step 3: Frontend compile check**

```bash
cd frontend && npx tsc --noEmit && cd ..
```

Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/app/dashboard/[clientId]/prompts/PromptsClient.tsx
git commit -m "feat: add semantic search bar to PromptsClient"
```

---

## Task 8: Write unit tests for EmbeddingService

**Files:**
- Create: `app/prompts/__tests__/embedding.service.spec.ts`

- [ ] **Step 1: Write the tests**

```typescript
// app/prompts/__tests__/embedding.service.spec.ts
import { Test } from '@nestjs/testing';
import { EmbeddingService } from '../embedding.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPrisma = {
  $queryRaw: jest.fn().mockResolvedValue([]),
  $executeRaw: jest.fn().mockResolvedValue(1),
};

jest.mock('@xenova/transformers', () => ({
  pipeline: jest.fn().mockResolvedValue(
    jest.fn().mockResolvedValue([{ data: new Float32Array(384).fill(0.1) }])
  ),
}));

describe('EmbeddingService', () => {
  let service: EmbeddingService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        EmbeddingService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(EmbeddingService);
  });

  it('returns null when extractor not loaded', async () => {
    // extractor not loaded (onModuleInit not called)
    const result = await service.embed('test');
    expect(result).toBeNull();
  });

  it('embed returns 384-dim array after init', async () => {
    await service.onModuleInit();
    const result = await service.embed('running shoes');
    expect(result).toHaveLength(384);
    expect(typeof result![0]).toBe('number');
  });

  it('backfillMissing calls executeRaw for each prompt', async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 'p1', text: 'best CRM software' },
      { id: 'p2', text: 'HubSpot vs Salesforce' },
    ]);
    await service.onModuleInit();
    await service.backfillMissing();
    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run the tests**

```bash
npx jest app/prompts/__tests__/embedding.service.spec.ts --no-coverage
```

Expected: 3 tests pass.

- [ ] **Step 3: Commit**

```bash
git add app/prompts/__tests__/embedding.service.spec.ts
git commit -m "test: add EmbeddingService unit tests"
```

---

## Task 9: Write unit tests for search method in PromptsService

**Files:**
- Modify: `app/prompts/__tests__/prompts.service.spec.ts` (add search tests to existing file)

- [ ] **Step 1: Check existing test file location**

```bash
ls app/prompts/__tests__/
```

If `prompts.service.spec.ts` exists, add the following `describe` block at the end of the file. If it doesn't exist, create the file with the block below.

- [ ] **Step 2: Add search tests**

```typescript
// Add to existing prompts.service.spec.ts or create new file

describe('PromptsService.search', () => {
  const mockEmbeddingService = {
    embed: jest.fn(),
  };

  const mockPrisma = {
    $queryRaw: jest.fn(),
  };

  let service: PromptsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PromptsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: QuotaService, useValue: {} },
        { provide: EmbeddingService, useValue: mockEmbeddingService },
      ],
    }).compile();
    service = module.get(PromptsService);
    jest.clearAllMocks();
  });

  it('returns empty array when embedding unavailable', async () => {
    mockEmbeddingService.embed.mockResolvedValue(null);
    const user = { role: 'tenant_admin', tenantId: 't1' } as RequestUser;
    const result = await service.search({ q: 'shoes' }, user);
    expect(result).toEqual([]);
    expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('returns results from pgvector query for tenant user', async () => {
    const fakeVec = new Array(384).fill(0.1);
    mockEmbeddingService.embed.mockResolvedValue(fakeVec);
    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'p1', text: 'best running shoes', intent_type: 'purchase_intent', buyer_stage: 'decision', category: 'purchase_intent', score: 0.94 },
    ]);
    const user = { role: 'tenant_admin', tenantId: 't1' } as RequestUser;
    const result = await service.search({ q: 'shoes' }, user);
    expect(result).toHaveLength(1);
    expect(result[0].score).toBe(0.94);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('uses unrestricted query for super_admin', async () => {
    const fakeVec = new Array(384).fill(0.1);
    mockEmbeddingService.embed.mockResolvedValue(fakeVec);
    mockPrisma.$queryRaw.mockResolvedValue([]);
    const user = { role: 'super_admin', tenantId: null } as unknown as RequestUser;
    await service.search({ q: 'crm' }, user);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run tests**

```bash
npx jest app/prompts/__tests__/ --no-coverage
```

Expected: all tests pass including the 3 new search tests.

- [ ] **Step 4: Commit**

```bash
git add app/prompts/__tests__/
git commit -m "test: add PromptsService.search unit tests"
```

---

## Task 10: Final verification and push

- [ ] **Step 1: Run full test suite**

```bash
npx jest --no-coverage --passWithNoTests
```

Expected: all existing tests pass, 0 regressions.

- [ ] **Step 2: Backend compile check**

```bash
npx tsc --noEmit -p tsconfig.json
```

Expected: 0 errors.

- [ ] **Step 3: Frontend compile check**

```bash
cd frontend && npx tsc --noEmit && cd ..
```

Expected: 0 errors.

- [ ] **Step 4: Start backend and manually test endpoint**

```bash
npm run start:dev
```

Then in a new terminal:
```bash
curl -H "Authorization: Bearer <token>" "http://localhost:3000/prompts/search?q=shoes"
```

Expected: JSON array of up to 10 results each with `id`, `text`, `intent_type`, `score`.

- [ ] **Step 5: Push to origin**

```bash
git push origin main
```

Expected: pushed cleanly with no conflicts.
