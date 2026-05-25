# F-14: Super Admin Platform — Design Spec
**Date:** 2026-05-25
**Task:** TASK-012 Phase 12
**PRD Section:** F-14
**Status:** Awaiting user approval

---

## 1. Objective

Full operational visibility and control for Srinivas / SherpaVector. Not client-facing — operational backbone for commercial operation. Access restricted to `super_admin` role only; all other roles receive 403.

### Health Status Enum
- `healthy` — no DLQ jobs, billing active, trial not expiring within 3 days
- `warning` — DLQ jobs > 0 OR trial expiring within 3 days
- `suspended` — `billing_suspended: true` on tenant

---

## 2. Architecture

### Backend — `app/admin/`

**`SuperAdminGuard`** — extends `JwtAuthGuard`, checks `req.user.role === 'super_admin'`, throws `ForbiddenException` otherwise. Applied via `@UseGuards(SuperAdminGuard)` on `AdminController`.

**`AdminService`** — all read operations:
- Cross-tenant tenant list with plan, MRR, health status, runs today, cost today
- Tenant detail: client count, runs today, cost today, last active
- System health: Bull queue depths, DLQ contents, Redis memory, DB pool, API key error rates
- Cost aggregation: per engine per day (30 days), per tenant per day (30 days), margin = MRR − cost

**`AdminControlsService`** — all write/action operations:
- Manual trigger: prompt run, weekly brief, report regeneration, cache flush
- Billing overrides: extend trial, apply discount, force plan change
- Impersonation token generation

**`AdminModule`** imports: `PrismaModule`, `BillingModule`, `VerticalsModule`, `PromptsModule`, `PromptEngineModule`, `WeeklyBriefModule`, `BullModule` (queue inspection).

### Frontend — `frontend/app/admin/`

Standalone SSR route tree. Layout checks `role === 'super_admin'` server-side; redirects to `/dashboard` if not. Top-nav: Tenants | Health | Cost | Controls | Verticals | Prompts.

---

## 3. API Endpoints

All endpoints under `/admin` require `SuperAdminGuard`.

### Tenant Dashboard
| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/tenants` | All tenants: plan, MRR, health_status, runs_today, cost_today_usd, client_count |
| GET | `/admin/tenants/:tenantId` | Tenant detail: client list, runs today, cost today, last active, trial end |

### System Health
| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/health` | Queue depths, DLQ (count + last 10 payloads), Redis memory, DB pool, API key error rates per engine (last 24h) |

### Cost Monitor
| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/cost` | Per-engine cost per day (30d), per-tenant cost per day (30d), margin table (MRR − cost per tenant) |

### Manual Controls
| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/admin/controls/run` | `{ clientId }` | Trigger prompt run for any client |
| POST | `/admin/controls/report` | `{ tenantId }` | Regenerate weekly brief for any tenant |
| POST | `/admin/controls/flush-cache` | `{ tenantId }` | Flush Redis keys for a tenant |
| POST | `/admin/controls/weekly-brief` | `{ tenantId }` | Force send weekly brief |

### Billing Overrides
| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/admin/billing/extend-trial` | `{ tenantId, days }` | Extend trial by N days |
| POST | `/admin/billing/apply-discount` | `{ tenantId, percent }` | Apply discount percentage |
| POST | `/admin/billing/force-plan` | `{ tenantId, plan }` | Force plan change |

### Impersonation
| Method | Path | Description |
|--------|------|-------------|
| POST | `/admin/impersonate/:tenantId` | Returns short-lived JWT (1h) with `role: tenant_admin`, `impersonated: true` |

### Vertical & Prompt Management
| Method | Path | Description |
|--------|------|-------------|
| GET/POST | `/admin/verticals` | List all / create vertical |
| PATCH/DELETE | `/admin/verticals/:id` | Update / deactivate vertical |
| GET/POST | `/admin/prompts` | List platform prompts / create prompt |
| PATCH | `/admin/prompts/:id` | Edit or deactivate platform prompt |

---

## 4. Frontend Pages

| Route | Type | Data Source | Notes |
|-------|------|-------------|-------|
| `/admin` | SSR | `GET /admin/tenants` | Table: health badge, MRR, plan chip, runs today |
| `/admin/tenants/[tenantId]` | SSR | `GET /admin/tenants/:tenantId` | Client list + stats cards |
| `/admin/health` | SSR + 30s refresh | `GET /admin/health` | Queue bars, DLQ accordion, Redis/DB stats |
| `/admin/cost` | SSR | `GET /admin/cost` | Two Recharts LineCharts + margin table |
| `/admin/controls` | Client component | POST endpoints | Forms + sonner toast on success/error |
| `/admin/verticals` | SSR + client modal | CRUD endpoints | Inline edit/deactivate |
| `/admin/prompts` | SSR + client modal | CRUD endpoints | Inline edit/deactivate |

---

## 5. Impersonation Mechanism

1. `POST /admin/impersonate/:tenantId` signs a new RS256 JWT: `{ sub: adminUserId, tenant_id: tenantId, role: 'tenant_admin', impersonated: true, exp: now+1h }`
2. Frontend stores it in `aeo_impersonate_token` cookie (separate from `aeo_access_token`)
3. All `apiFetch` calls check `aeo_impersonate_token` first — if present, use it
4. Persistent banner shown: "Viewing as [tenant name] — read only"
5. All write endpoints check `impersonated: true` in JWT and reject with 403
6. Impersonation ended by clearing the cookie

---

## 6. Testing Plan

| Test | Type | Assertion |
|------|------|-----------|
| `SuperAdminGuard` — `super_admin` passes | Unit | 200 |
| `SuperAdminGuard` — `tenant_admin` blocked | Unit | 403 |
| `SuperAdminGuard` — `client_manager` blocked | Unit | 403 |
| `SuperAdminGuard` — no token blocked | Unit | 401 |
| `AdminService.getTenants` — shape correct | Unit | Returns plan, MRR, health_status per tenant |
| `AdminService.getHealth` — shape correct | Unit | Returns queue depths, DLQ, Redis, DB pool |
| `AdminService.getCost` — margin calc | Unit | margin = MRR − cost_usd |
| `AdminControlsService` — each action delegates | Unit | Correct underlying service called |
| Impersonation token — claims correct | Unit | `impersonated: true`, `role: tenant_admin`, exp 1h |
| Impersonation token — write endpoints reject | Unit | 403 on any write with `impersonated: true` |

No automated E2E suite — Srinivas UAT sign-off serves as acceptance gate (per TASK-012 exit criteria).

---

## 7. Exit Criteria (from TASK-012)

- [ ] Cross-tenant dashboard: all tenants visible with plan, usage, MRR, health status
- [ ] Tenant detail: client count, runs today, cost today, last active
- [ ] Vertical management: full CRUD for all verticals and config
- [ ] Prompt library management: add/edit/deactivate platform prompts
- [ ] System health: queue depths, failed jobs, DLQ contents, Redis memory, DB pool, API key error rates per engine
- [ ] Cost monitor: total cost per engine per day, per tenant, trend chart, margin analysis
- [ ] Manual controls: trigger run, regenerate report, flush cache, force weekly brief
- [ ] Billing overrides: extend trial, apply discount, force plan change
- [ ] Read-only impersonation: view as any tenant_admin (no write actions possible)
- [ ] All super_admin endpoints return 403 for other roles (tested)
- [ ] Srinivas UAT sign-off
