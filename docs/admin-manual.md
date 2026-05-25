# AEO Suite — Admin Manual
**Audience:** Super Admin (Srinivas / SherpaVector team)
**Version:** 1.0 — May 2026
**Platform Role Required:** `super_admin`

---

## Table of Contents

1. [Overview](#1-overview)
2. [Platform Access](#2-platform-access)
3. [Cross-Tenant Dashboard](#3-cross-tenant-dashboard)
4. [Tenant Detail](#4-tenant-detail)
5. [Vertical Management](#5-vertical-management)
6. [Prompt Library Management](#6-prompt-library-management)
7. [System Health](#7-system-health)
8. [Cost Monitor](#8-cost-monitor)
9. [Manual Controls](#9-manual-controls)
10. [Billing Overrides](#10-billing-overrides)
11. [Read-Only Impersonation](#11-read-only-impersonation)

---

## 1. Overview

AEO Suite is a multi-tenant SaaS platform that monitors, diagnoses, and improves how Indian brands are cited by AI engines (ChatGPT, Perplexity, Gemini, Claude, Grok, Google AI Overviews). As super admin, you have cross-tenant visibility and full operational control of the platform — you can manage tenants, configure verticals and prompts, monitor system health and costs, apply billing overrides, and view any tenant's workspace without modifying their data.

Super admin access is restricted to `srinivas@sherpavector.com` and any accounts explicitly granted the `super_admin` role in the database.

---

## 2. Platform Access

### Login

1. Navigate to the platform URL.
2. Enter your email: `srinivas@sherpavector.com`
3. Enter your password: `SuperAdmin@2026!`
4. On successful login, you are automatically redirected to `/admin` (the Super Admin Dashboard). Regular tenants are redirected to `/dashboard`.

### Session

- Access tokens are valid for 24 hours.
- Refresh tokens are valid for 30 days and rotate on every use.
- If you see a 401 error, your session has expired — log in again.

### Security Notes

- MFA (TOTP, Google Authenticator-compatible) can be enabled under Account Settings.
- 5 failed login attempts triggers a 15-minute lockout.
- All login events are logged with IP address and timestamp.

---

## 3. Cross-Tenant Dashboard

**URL:** `/admin`

The main admin landing page shows all tenants on the platform in a summary table.

### Columns

| Column | Description |
|--------|-------------|
| Tenant Name | Display name of the tenant |
| Plan | Current plan tier (Starter / Growth / Enterprise) |
| Status | Active, Trial, Suspended, or Cancelled |
| Clients | Number of active brand clients |
| Runs Today | Prompt runs executed in the last 24 hours |
| Cost Today | Estimated AI API cost in USD for today |
| Last Active | Timestamp of last API activity |
| MRR | Monthly recurring revenue contribution |

### Actions

- Click any tenant row to open the **Tenant Detail** page.
- The dashboard auto-refreshes every 30 seconds.

### Filters

- Filter by plan tier, status, or search by tenant name.

---

## 4. Tenant Detail

**URL:** `/admin/tenants/[tenantId]`

Full operational view for a single tenant.

### Tenant Info Panel

- Name, slug, billing email, plan tier, creation date.
- Trial end date (if on trial).
- Razorpay subscription ID.
- `is_active` status toggle (deactivating suspends all runs for this tenant immediately).

### Usage Summary

- Client count (active / total).
- Prompt runs: today, this week, this month.
- Daily quota usage vs limit (Starter: 500, Growth: 5,000, Enterprise: unlimited).
- Estimated cost breakdown by engine.

### Client List

- All brand clients for this tenant with their vertical, city, and last run timestamp.

### Actions Available

- Extend trial period (see [Billing Overrides](#10-billing-overrides)).
- Force plan change.
- Apply discount.
- Trigger manual controls (see [Manual Controls](#9-manual-controls)).

---

## 5. Vertical Management

**URL:** `/admin/verticals`

Verticals are database configuration — no code deployment is required to add or modify a vertical.

### Viewing Verticals

The verticals page lists all configured verticals:
- Automotive, Real Estate, HR Services, GCC Advisory, Healthcare (seeded at launch)
- Status: Active / Inactive
- Tenant count using each vertical

### Creating a New Vertical

1. Click **New Vertical**.
2. Fill in the required fields:

| Field | Description |
|-------|-------------|
| Name | Display name (e.g., "Education") |
| Slug | URL-safe identifier (e.g., "education") |
| Description | One-line description |
| Trusted Domains | Comma-separated domains AI engines trust for this vertical |
| Intent Categories | Valid intent types for prompts in this vertical |
| Aggregator Platforms | JSON config: URL pattern, CSS selectors, crawl frequency |
| Schema Types | schema.org types (e.g., FAQPage, EducationalOrganization) |
| Community Platforms | Subreddits and forums to monitor |
| Review Platforms | Platforms and their API/scrape config |
| Wikidata Entity Type | schema.org type for Wikidata entity creation |

3. Click **Save**. The vertical is immediately available for tenant use.

### Cloning a Vertical

To create a vertical similar to an existing one:
1. Open the existing vertical.
2. Click **Clone**.
3. Modify the cloned copy.

### Editing a Vertical

- All changes are versioned. A before/after JSON diff is logged with timestamp and editor identity.
- Changes to a vertical do not retroactively affect existing clients — they retain their configuration snapshot.

### Deactivating a Vertical

- Deactivated verticals are hidden from tenant onboarding.
- Existing clients using the vertical are not affected.

---

## 6. Prompt Library Management

**URL:** `/admin/prompts`

Platform prompts (tenant_id = null) are maintained here. They are available to all tenants using the associated vertical.

### Viewing Prompts

Filter by:
- Vertical
- Intent type (purchase_intent, comparison, feature_query, ownership, segment, local_discovery, trust_signal, price_query)
- Buyer stage (awareness, consideration, decision, retention)
- Status (active / inactive)

### Adding a Platform Prompt

1. Click **New Prompt**.
2. Fill in:
   - **Vertical** — which vertical this prompt belongs to
   - **Text** — the prompt template (use tokens: `{city}`, `{brand}`, `{model}`, `{price_range}`, `{category}`, `{use_case}`)
   - **Category** — free text grouping label
   - **Intent Type** — select from the 8 defined intent types
   - **Buyer Stage** — select from awareness, consideration, decision, retention
   - **Priority** — 1–10 (10 = highest, used in weekly brief action ranking)
3. Click **Save**.

### Editing a Prompt

- Edits are logged. Previously run prompt_runs retain the original prompt text for audit purposes.

### Deactivating a Prompt

- Deactivated prompts are excluded from new runs immediately.
- Historical data for the prompt is retained.

### Platform Prompt Quotas

- Starter tenants: 10 platform prompts per vertical are active by default.
- Tenants may add custom prompts (up to 100 on Growth, unlimited on Enterprise).

---

## 7. System Health

**URL:** `/admin/health`

Real-time platform health dashboard. Refreshes every 30 seconds.

### Monitored Components

| Component | What Is Shown |
|-----------|---------------|
| Database | Connection pool: active / idle / waiting. Query p95 latency. |
| Redis | Memory used (MB), connected clients, hit/miss ratio. |
| Bull Queue — prompt-runs | Queue depth, jobs completed today, failed jobs, dead-letter queue (DLQ) count. |
| Bull Queue — weekly-brief | Same metrics. |
| Bull Queue — billing | Same metrics. |
| API Key Health | Error rates per AI engine (OpenAI, Perplexity, Gemini, Claude, Grok). |
| Platform Uptime | Time since last restart. |

### Dead-Letter Queue (DLQ)

Jobs that failed 3 retry attempts land in the DLQ. The health page shows:
- Job count in DLQ
- Oldest job timestamp
- Error message for each job

**To reprocess a DLQ job:** Click the job row, then click **Retry**. Use [Manual Controls](#9-manual-controls) to trigger a full re-run if needed.

### BullBoard

For detailed queue inspection (job timelines, payloads, stack traces), access BullBoard directly at `/api/queues`. This is restricted to super_admin sessions.

### Alerts

Automatic notifications are sent to you (super_admin) when:
- Prompt run failure rate exceeds 20% in any 1-hour window
- Any queue DLQ count increases
- Any AI engine API error rate exceeds 10% in a 30-minute window

---

## 8. Cost Monitor

**URL:** `/admin/cost`

Full cost visibility across all tenants and AI engines.

### Summary View

- Total platform cost today (USD)
- Total platform cost this month (USD)
- Month-over-month trend chart (Recharts line chart)

### Per-Tenant Breakdown

Table of all tenants with:
- Cost today
- Cost this month
- Cost per engine (expandable row)
- Estimated margin (based on plan MRR vs AI cost)

### Per-Engine Breakdown

Bar chart showing cost split across:
- OpenAI (ChatGPT)
- Perplexity
- Google Gemini
- Anthropic (Claude)
- xAI (Grok)
- Google AI Overviews (Playwright — compute cost only)

### Cost Alerts

- A configurable threshold (`DAILY_COST_ALERT_THRESHOLD` env var) triggers an email to you when any tenant's daily AI cost exceeds it.
- Alert history is visible on the cost page.

---

## 9. Manual Controls

**URL:** `/admin/controls`

Direct operational controls for platform maintenance and support.

### Available Actions

| Action | Description |
|--------|-------------|
| Trigger Prompt Run | Fire all prompt runs for a specific tenant + client immediately (ignores schedule, counts against quota). |
| Regenerate Gap Report | Re-run the diagnostics pipeline for a specific client. |
| Flush Redis Cache | Clear citation cache for a specific client (forces recalculation on next dashboard load). |
| Force Send Weekly Brief | Immediately generate and email the weekly brief for a specific client (ignores Monday schedule). |
| Flush Quota Counter | Reset the daily prompt quota counter for a tenant (use if quota was incorrectly exhausted). |
| Retry DLQ Jobs | Move all jobs from the dead-letter queue back to the active queue for reprocessing. |

### How to Use

1. Select the **Action** from the dropdown.
2. Select the **Tenant** (required for all actions).
3. Select the **Client** (required for client-specific actions).
4. Click **Execute**.
5. A confirmation prompt will appear for destructive actions (Flush Cache, Flush Quota).
6. The result (success / error message) is shown inline.

All manual control executions are logged with your user ID, timestamp, and the action performed.

---

## 10. Billing Overrides

Billing overrides are accessible from the **Tenant Detail** page (`/admin/tenants/[tenantId]`).

### Extend Trial

1. Open the tenant detail page.
2. Click **Extend Trial**.
3. Select a new trial end date.
4. Click **Confirm**.

The tenant receives no email notification from this action (silent extension). Their dashboard will reflect the new trial end date immediately.

### Force Plan Change

1. Click **Change Plan**.
2. Select the new plan (Starter / Growth / Enterprise).
3. Select effective date (Immediately / Next billing cycle).
4. Click **Confirm**.

If changing immediately: proration is calculated and a billing event is logged. No Razorpay charge is triggered from this action — it changes the plan tier in the database only. Use this for manual overrides, comps, and partner deals.

### Apply Discount

1. Click **Apply Discount**.
2. Enter discount percentage (e.g., 20 for 20% off).
3. Enter expiry date.
4. Click **Confirm**.

Discounts are stored as a metadata field on the tenant and applied at next invoice generation.

### Unsuspend Tenant

If a tenant was suspended due to failed payment and has since resolved it manually:
1. Click **Unsuspend**.
2. Confirm.

This re-activates the tenant immediately and clears the billing_suspended flag.

---

## 11. Read-Only Impersonation

You can view the platform exactly as any tenant_admin sees it, without modifying any data.

### Starting Impersonation

1. From the **Tenant Detail** page, click **Impersonate**.
2. You are redirected to that tenant's dashboard with a persistent orange banner:

> **You are viewing this account as [tenant name] (read-only). All write actions are disabled.**

### What You Can Do While Impersonating

- View all dashboards, analytics, content, off-site, and reports as the tenant sees them.
- Identify UI issues or support problems the tenant is experiencing.

### What You Cannot Do While Impersonating

- Create, update, or delete any data.
- Trigger runs or generate content.
- All write endpoints return 403 while the `aeo_impersonate_token` cookie is active.

### Ending Impersonation

- Click **Exit Impersonation** in the orange banner.
- You are returned to the Super Admin Dashboard.
- The impersonation session expires automatically after 1 hour.

---

*AEO Suite Admin Manual v1.0 — May 2026*
*Owner: Srinivas / SherpaVector*
