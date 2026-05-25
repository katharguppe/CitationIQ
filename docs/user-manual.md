# AEO Suite — User Manual
**Audience:** Tenant Admin, Client Manager, Client Viewer
**Version:** 1.0 — May 2026

---

## Table of Contents

1. [What Is AEO Suite](#1-what-is-aeo-suite)
2. [Roles and Permissions](#2-roles-and-permissions)
3. [Getting Started](#3-getting-started)
4. [Managing Clients](#4-managing-clients)
5. [Running Prompts](#5-running-prompts)
6. [Analytics Dashboard](#6-analytics-dashboard)
7. [Diagnostics and Gap Reports](#7-diagnostics-and-gap-reports)
8. [Content Agent](#8-content-agent)
9. [Off-Site Authority Builder](#9-off-site-authority-builder)
10. [Weekly Brief](#10-weekly-brief)
11. [Notifications and Alerts](#11-notifications-and-alerts)
12. [Billing and Plans](#12-billing-and-plans)
13. [Account Settings](#13-account-settings)

---

## 1. What Is AEO Suite

AEO Suite monitors, diagnoses, and improves how your brand is cited by AI engines — ChatGPT, Perplexity, Gemini, Claude, Grok, and Google AI Overviews.

When a potential customer asks an AI engine "best HR staffing firm in Bangalore" or "top real estate developer in Pune under 1 crore", whether your brand is mentioned (and how) is determined by the quality of signals AI engines have about you — not by your Google rank.

AEO Suite gives you:
- **Monitoring:** Real-time tracking of how often each AI engine cites your brand vs competitors.
- **Diagnostics:** Specific analysis of why competitors get cited and you do not.
- **Execution:** AI-generated content and off-site signals that close the gap.

---

## 2. Roles and Permissions

| Role | Who | What They Can Do |
|------|-----|-----------------|
| `tenant_admin` | Agency owner, account head | Full access: clients, settings, billing, user management, all features |
| `client_manager` | Account manager, strategist | Manage specific clients, trigger runs, generate and approve content |
| `client_viewer` | Client stakeholder, brand team | Read-only access to dashboards and reports |

All data is scoped to your workspace. You cannot see data from other tenants.

---

## 3. Getting Started

### 3.1 Registration

1. Go to the platform URL and click **Sign Up**.
2. Enter your name, work email address, and a password (minimum 8 characters).
3. Click **Create Account**.
4. Check your email for a verification link. Click it to activate your account.
5. You are redirected to your dashboard.

**Note:** Your 14-day free trial starts immediately on registration. No credit card is required. You get full Growth plan features during the trial.

### 3.2 Login

1. Go to the platform URL.
2. Enter your email and password.
3. Click **Sign In**.

If you have MFA enabled, you will be prompted for your authenticator code after entering your password.

### 3.3 Setting Up MFA (Recommended)

1. Go to **Account Settings** (top-right menu).
2. Click **Enable Two-Factor Authentication**.
3. Scan the QR code with Google Authenticator or any TOTP app.
4. Enter the 6-digit code to confirm.
5. MFA is now active on your account.

### 3.4 Password Reset

1. On the login page, click **Forgot Password**.
2. Enter your email address.
3. Check your email for a reset link (valid for 1 hour).
4. Set a new password.

### 3.5 Inviting Team Members

*(tenant_admin only)*

1. Go to **Settings > Team**.
2. Click **Invite Member**.
3. Enter their email and select their role (client_manager or client_viewer).
4. Click **Send Invite**.

They will receive an email with a link to set their password and join your workspace.

---

## 4. Managing Clients

A "client" is one brand whose AEO performance you are tracking. If you are an agency, each brand you manage is a separate client.

### 4.1 Adding a New Client

1. From the dashboard, click **+ New Client**.
2. Fill in the **Basic Info**:
   - **Brand Name** — the name as it should appear in AI responses (e.g., "Nandi Toyota")
   - **Aliases** — alternative names AI engines might use (e.g., "Toyota Nandi", "Nandi Motors") — these improve extraction accuracy
   - **Vertical** — the industry category (Automotive, Real Estate, HR Services, GCC Advisory, Healthcare)
   - **City / State** — primary operating location
   - **Website URL** — the brand's main website
   - **Description** — one paragraph about the brand (used in content generation)

3. Fill in the **Brand Profile** (optional but improves content quality):
   - **Digital Handles** — social media handles (Twitter, LinkedIn, Instagram)
   - **Brand Description** — detailed description for content generation context
   - **Brand Keywords** — key terms associated with the brand
   - **Known Competitors** — brands the client directly competes with

4. Click **Create Client**.

### 4.2 Configuring Competitors

Competitors are defined at the vertical level for your workspace and apply to all clients in that vertical.

1. Go to **Settings > Competitors** (or from the client detail page, click **Manage Competitors**).
2. Click **Add Competitor**.
3. Enter the competitor's name, aliases, and website URL.
4. Click **Save**.

Growth plan: up to 10 active competitors per vertical. Enterprise: unlimited.

### 4.3 Editing Client Details

1. Go to your **Dashboard** and select the client.
2. Click **Edit Client** (top-right of the client page).
3. Update the fields and click **Save**.

### 4.4 Deactivating a Client

1. Go to **Edit Client**.
2. Toggle **Active** to off.
3. Click **Save**.

Deactivated clients stop generating prompt runs. Their historical data is retained. Reactivating them resumes scheduled runs from the next cycle.

---

## 5. Running Prompts

Prompts are the questions fired at AI engines on behalf of your brand. They are drawn from the platform's pre-built library for your vertical, plus any custom prompts you create.

### 5.1 Scheduled Runs (Automatic)

The platform runs all active prompts for all your clients every night at **2:00 AM IST**. No action is required from you — results are available on your dashboard by the time you start your day.

### 5.2 On-Demand Runs

To run prompts immediately for a specific client:

1. Open the client's dashboard.
2. Go to the **Prompts** tab.
3. Click **Run Prompts Now**.
4. A toast notification will confirm the jobs have been queued.

Results appear on the dashboard within a few minutes depending on queue depth. On-demand runs count against your daily quota.

### 5.3 Viewing Prompt Results

In the **Prompts** tab for any client, you can see:
- Each prompt text
- Citation rate (% of engines that mentioned your brand for this prompt)
- Per-engine breakdown
- Last run timestamp
- 30-day trend

### 5.4 Custom Prompts

*(tenant_admin only)*

1. Go to **Settings > Prompts**.
2. Click **New Custom Prompt**.
3. Enter the prompt text. You can use tokens: `{city}`, `{brand}`, `{category}`, `{price_range}`, `{use_case}`, `{model}`.
4. Select vertical, intent type, and buyer stage.
5. Click **Save**.

Custom prompts are immediately added to the next scheduled run cycle. Growth plan: up to 100 custom prompts. Enterprise: unlimited.

### 5.5 Daily Quota

| Plan | Prompt Runs Per Day |
|------|---------------------|
| Starter | 500 |
| Growth | 5,000 |
| Enterprise | Unlimited (fair use) |

If you hit your quota, further on-demand runs will return a 429 error with the reset time. Scheduled runs resume at midnight IST.

---

## 6. Analytics Dashboard

The analytics dashboard is the central view of your brand's AI citation performance. It auto-refreshes every 5 minutes while open.

**URL:** `/dashboard/[clientId]/overview`

### 6.1 Citation Overview

- **Current citation rate** — percentage of prompt runs in the last 7 days where your brand was mentioned by at least one AI engine. Shown as a gauge.
- **30-day trend** — line chart showing citation rate per engine over the past 30 days.
- **Delta** — change vs the previous 7-day period (green = improvement, red = decline).

### 6.2 Share of Voice

- Stacked bar chart showing your brand's citation rate vs your top 5 competitors.
- Filter by: intent type, engine, time window (7 / 30 / 90 days).
- Hover over bars to see exact percentage per brand.

**What to look for:** If a competitor's bar is consistently higher on "purchase_intent" prompts, their content is better optimised for buying-stage queries — check the Gap Report for specific reasons.

### 6.3 Sentiment Analysis

- Donut chart: Positive / Neutral / Negative breakdown of how your brand is mentioned.
- 30-day trend line.
- Context snippets: sample text from AI responses showing how your brand was described.

**Note:** Sentiment is extracted by AI analysis of the raw AI engine response. Occasional misclassification is normal.

### 6.4 Prompt-Level Analysis

Table of every active prompt with:
- Citation rate (%)
- Engine breakdown (which engines cite you for this prompt)
- 30-day trend (sparkline)
- Last run timestamp

Sort by citation rate ascending to identify your weakest prompts — these are the best candidates for content generation.

### 6.5 Engine Breakdown

Side-by-side comparison of your citation rate on each of the 6 AI engines:
- ChatGPT
- Perplexity
- Gemini
- Claude
- Grok
- Google AI Overviews

If you score well on Perplexity but poorly on ChatGPT, it typically indicates a difference in how the two engines retrieve and weight sources.

### 6.6 Citation Source Analysis

URLs that AI engines cite when mentioning your competitors — and whether your website or listings appear.

- Domain list with citation count
- Schema types found on each domain
- Whether you have a presence on that domain

**Use this to prioritise off-site work:** high-citation domains you are absent from are the highest-impact targets.

### 6.7 Geographic Segmentation

Citation rate broken down by city (for clients with multi-city presence). Useful for identifying which markets have stronger AI citation and which need more location-specific content.

---

## 7. Diagnostics and Gap Reports

Gap reports answer the question: **"Why does my competitor get cited and I do not?"**

**URL:** `/dashboard/[clientId]/diagnostics`

### 7.1 What a Gap Report Contains

| Section | What It Shows |
|---------|---------------|
| On-site gaps | Missing schema types, FAQ coverage score, content freshness, entity density, internal link structure vs top-cited competitor pages |
| Off-site gaps | Aggregator presence score, review volume gap, community presence, knowledge graph status, PR coverage |
| Plain English summary | 400–600 word readable summary of the most impactful gaps |
| Recommended actions | Ordered list of actions ranked by estimated citation impact |
| Delta vs previous report | How gaps have changed since the last report was generated |

### 7.2 How Reports Are Generated

- **Automatic:** Every Monday alongside your Weekly Brief. Also triggered automatically if your citation rate drops more than 10 points in 24 hours.
- **On-demand:** Click **Generate Report** to run immediately. Takes 2–5 minutes.

### 7.3 Reading the Report

The recommended actions section is the most actionable part. Actions are ranked by estimated citation impact — work through them top to bottom. Each action has a direct link to the relevant part of the platform (e.g., a Content Agent task or Off-Site module).

### 7.4 Report History

Click **View History** to compare the current report against previous versions. The delta column shows whether each gap has improved, worsened, or remained the same.

---

## 8. Content Agent

The content agent generates production-ready HTML pages optimised for AI citation. Every piece of content must be approved by a `client_manager` or `tenant_admin` before it can be published. The platform never auto-publishes to any CMS.

**URL:** `/dashboard/[clientId]/content`

### 8.1 Content Types

| Type | Description | Length |
|------|-------------|--------|
| FAQ Page | 6–8 Q&A pairs targeting a specific prompt or prompt cluster | ~1,000 words |
| Comparison Page | Head-to-head: your brand vs one competitor, with spec table and schema | ~1,200 words |
| Entity Authority Page | Structured page for AI entity recognition; includes Organization schema | ~800 words |
| Segment Article | Category authority article where your brand is mentioned naturally | 1,200–1,800 words |

### 8.2 Generating Content

1. Go to the **Content** tab for your client.
2. Click **Generate Content**.
3. Select:
   - **Content Type** (FAQ Page, Comparison, Entity, Segment Article)
   - **Target Prompt** — which prompt this content is designed to improve citation for
4. Click **Generate**.

The platform will:
- Load your client details, vertical config, latest gap report, and competitor data
- Scrape your website for existing factual claims
- Call Claude Sonnet with an AEO-optimised system prompt
- Validate the output (schema validity, answer length, no blocked phrases)
- Save a draft and notify you

Generation takes up to 45 seconds. You will receive a notification when the draft is ready.

### 8.3 Content Quality Rules

Every generated piece is automatically validated before it is saved as a draft:

- All answers are between 50–100 words
- Every answer contains at least one specific number (price, date, rating, measurement)
- No superlatives ("best", "leading") without a supporting data citation
- No blocked promotional phrases
- JSON-LD schema parses without errors
- HTML validates (no broken tags)
- Title is under 70 characters

Pieces that fail validation are flagged with specific violations noted inline.

### 8.4 Reviewing and Approving Content

When a draft is ready:

1. Open the content item from the **Content** tab.
2. Click **Preview** to see the full HTML render.
3. Review the content. You have three options:

| Action | What Happens |
|--------|-------------|
| **Approve** | Status changes to `approved`. Download HTML button becomes available. |
| **Request Revision** | Enter revision notes. The platform regenerates with your notes injected into the prompt. |
| **Reject** | Content is archived. No further action needed. |

### 8.5 Publishing Content

1. After approving, click **Download HTML**.
2. Upload the HTML file to your website CMS (WordPress, Webflow, etc.) as a new page.
3. Return to the platform, open the content item, and click **Mark as Published**.
4. Enter the live URL.

The platform records the publication date and schedules a 60-day follow-up check to measure the citation rate improvement after publish.

### 8.6 Automated Content Generation (Weekly Brief)

Every Monday, the platform automatically generates content drafts for your 3 lowest-performing prompts (by citation rate, past 30 days). These appear in your content list with status `draft` and are linked from your Weekly Brief action items.

---

## 9. Off-Site Authority Builder

On-site content alone is not enough. AI engines weigh third-party signals — aggregator profiles, review volume, community presence, knowledge graph entries, and news coverage. The Off-Site Authority Builder monitors all these signals and provides ready-to-use outputs.

**URL:** `/dashboard/[clientId]/offsite`

### 9.1 Aggregator Profile Monitor (Module A)

**What it does:** Checks your brand's profiles on vertical aggregators (CarDekho, 99acres, Naukri, Practo, etc.) weekly. Compares your profile completeness against your top 3 competitors.

**What you get:**
- Completeness score (0–100) per platform
- Specific incomplete fields
- Ready-to-use optimised copy for every incomplete field
- Photo upload checklist
- Alert when a competitor updates their profile

**Action:** When you see an incomplete field with a score below 60, use the generated copy to update your profile directly on the aggregator platform.

### 9.2 Review Velocity Manager (Module B)

**What it does:** Monitors your review count, ratings, and response rate across Google Business Profile and vertical-specific platforms. Compares against competitors.

**What you get:**
- Rating and review count per platform
- Response rate (% of reviews with owner reply)
- Review request kit: WhatsApp template, SMS template, email template, and a QR code (HTML) for in-store display
- Draft responses for every unanswered review
- Immediate alert for negative reviews with a de-escalation response draft

**Action:** Use the review request kit to increase inbound review volume. Respond to reviews using the platform's drafts — edit to personalise before posting.

### 9.3 Community Presence Monitor (Module C)

**What it does:** Monitors Reddit and relevant forums for questions that are equivalent to your tracked prompts — where a competitor was recommended and your brand was absent.

**What you get:**
- Threads where competitors were recommended without your brand
- AI citation frequency for each thread (how often Perplexity/ChatGPT cites this URL)
- A helpful response draft (factual, non-promotional, geographically specific)

**Action:** Review the response draft, personalise it, and post it on the thread. Mark the thread as **Responded** in the platform.

**Important:** Post only authentic, helpful responses. Never post promotional language. The draft is designed to be factually helpful first.

### 9.4 Knowledge Graph Entity Manager (Module D)

**What it does:** Checks whether your brand has a Wikidata entity and a Google Knowledge Panel. Runs monthly.

**What you get:**
- Wikidata status (found / not found)
- Google Knowledge Panel status
- If missing: a complete Wikidata item submission draft with all required fields filled in
- Wikipedia notability flag if threshold is potentially met

**Action:** If your brand is missing from Wikidata, submit the generated draft at wikidata.org. Knowledge graph presence is a strong AI citation signal.

### 9.5 PR Signal Generator (Module E)

**What it does:** Monitors industry news RSS feeds every 6 hours for news hooks relevant to your brand's vertical. When a relevant hook is detected, it generates a PR angle and a press release draft.

**What you get:**
- News hooks with relevance explanation
- Full press release draft (inverted pyramid format, factual, with a principal quote placeholder)
- Distribution checklist with specific journalist and outlet contacts for your vertical
- Wire service options (PRNewswire India, BusinessWire India, PRLog India)
- Pickup tracker: monitors whether your release gets indexed by AI-trusted domains

**Action:** Review and personalise the press release. Add a real quote from a principal. Distribute via the recommended channels.

---

## 10. Weekly Brief

Every **Monday at 6:00 AM IST**, you receive a Weekly Brief for each of your clients by email and as a dashboard notification.

**URL:** `/dashboard/[clientId]/report`

### What the Brief Contains

The brief is designed to be readable in 90 seconds and actionable within the week.

**Citation Score:** Your current citation rate and the change vs last week (delta).

**Top 3 Actions:** The three highest-impact actions for this week. Each action includes:
- What to do (specific and clear)
- Estimated citation impact
- Time required (all actions under 30 minutes)
- Pre-generated draft ready to use

**Platform-Handled Section:** What the platform did automatically this week (prompt runs, extraction, monitoring) — so you can see the value being delivered without any effort from you.

### Action Types

| Type | What It Means |
|------|---------------|
| `content_approval` | A content draft is ready for your review |
| `reddit_reply` | A community thread needs a response |
| `review_request` | Deploy the review request kit to a list of recent customers |
| `pr_approval` | A PR draft is ready for distribution |
| `profile_update` | An aggregator profile has incomplete fields with low score |

### Marking Actions Complete

In the Brief view, each action has a **Mark Done** checkbox. Checking it records completion and updates your brief history.

### Brief History

Click **History** to see all past briefs, citation scores, and completed actions. Useful for demonstrating ROI progress over time.

---

## 11. Notifications and Alerts

Notifications appear as a badge on the bell icon in the top navigation bar. Critical and high-severity notifications are also sent by email.

**Severity Levels**

| Level | Delivery | Examples |
|-------|----------|---------|
| Critical | Immediate email + in-app | Citation rate drops >10 points in 24 hours; competitor citation spike >15 points; negative review unanswered >24 hours; payment failed |
| High | Daily digest email + in-app | Content draft ready; gap report generated; new competitor citation domain detected; community thread cited by AI with your brand absent |
| Medium | Weekly Brief only | Aggregator profile score below 60; review backlog >20; PR opportunity detected |

### Managing Notifications

- Click the bell icon to open the notification panel.
- Click any notification to go directly to the relevant section.
- Click **Mark all as read** to clear the badge.

### Rate Limiting

The same notification type for the same client is sent at most once every 4 hours, preventing alert fatigue during volatile periods.

---

## 12. Billing and Plans

**URL:** `/dashboard/settings/billing`

*(tenant_admin only)*

### Plans

| | Starter | Growth | Enterprise |
|--|---------|--------|------------|
| Price | Rs 5,000/month | Rs 15,000/month | Rs 45,000/month |
| Clients | 1 | Up to 10 | Unlimited |
| Verticals | 1 | All | All |
| Prompt runs/day | 500 | 5,000 | Unlimited |
| AI Engines | 4 | All 6 | All 6 |
| Content generations/month | 10 | Unlimited | Unlimited |
| Off-site builder | No | Yes | Yes |
| White-label | No | No | Yes |
| Support | Email | Priority email | Dedicated Slack + monthly call |

### Trial

- 14-day free trial with full Growth features.
- No credit card required to start.
- Email reminders at Day 7, Day 12, and Day 14.
- After trial ends, the account moves to Starter plan.

### Subscribing

1. Go to **Settings > Billing**.
2. Click **Subscribe**.
3. Select a plan.
4. Complete payment via Razorpay (cards, UPI, net banking, international cards supported).
5. An invoice PDF is emailed to your billing email address immediately.

### Upgrading

1. Click **Upgrade Plan**.
2. Select the new plan.
3. Confirm — the upgrade takes effect immediately.
4. Prorated billing for the remainder of the current month is calculated automatically.

### Downgrading

1. Click **Change Plan**.
2. Select a lower plan.
3. Confirm — the downgrade takes effect at the start of your next billing cycle.

### Cancelling

1. Click **Cancel Subscription**.
2. Confirm cancellation.
3. Your account remains active until the end of your current paid period.
4. Your data is retained for 90 days after cancellation, then permanently deleted.

### Failed Payments

- If a payment fails, Razorpay retries automatically on Day +1, Day +3, and Day +7.
- You receive an email notification on each failure.
- If payment is not resolved by Day +7, your account is suspended (data retained, no new runs).
- To reactivate, go to **Settings > Billing** and update your payment method.

### Invoices

All invoices are available under **Settings > Billing > Invoice History**. Each invoice is a downloadable PDF.

---

## 13. Account Settings

**URL:** `/dashboard/settings`

### Profile

- Update your name and email address.
- Change your password.
- Enable or disable MFA.

### Team Members

*(tenant_admin only)*

- View all workspace members and their roles.
- Invite new members.
- Change a member's role.
- Remove a member (their access is revoked immediately; their historical actions are retained).

### Workspace Settings

*(tenant_admin only)*

- Workspace name and billing email.
- Notification preferences (which email address receives alerts).

---

## Quick Reference

### Key URLs

| Page | URL |
|------|-----|
| Login | `/login` |
| Dashboard (client list) | `/dashboard` |
| New client | `/dashboard/new-client` |
| Client overview | `/dashboard/[clientId]/overview` |
| Prompts | `/dashboard/[clientId]/prompts` |
| Content | `/dashboard/[clientId]/content` |
| Diagnostics | `/dashboard/[clientId]/diagnostics` |
| Off-site | `/dashboard/[clientId]/offsite` |
| Weekly Brief | `/dashboard/[clientId]/report` |
| Todos / Actions | `/dashboard/[clientId]/todos` |
| Billing | `/dashboard/settings/billing` |

### Support

For issues, contact support via the email address associated with your plan tier, or reach out to the SherpaVector team directly.

---

*AEO Suite User Manual v1.0 — May 2026*
*Platform: AEO Suite by SherpaVector / Fidelitus Corp*
