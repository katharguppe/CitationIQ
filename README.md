# CitationIQ

CitationIQ is an AI-powered Answer Engine Optimisation (AEO) platform built for agencies and consultants who manage multiple clients. It helps businesses track, analyse, and improve how their brand appears in AI-generated answers across major AI engines like ChatGPT, Gemini, Perplexity, and Claude.

---

## Who It Is For

- Digital marketing agencies managing multiple client brands
- SEO/AEO consultants tracking brand visibility in AI search
- Businesses wanting to improve how AI engines cite and recommend them

---

## Key Features

| Module | Description |
|---|---|
| **Authentication** | Register, email verification, login, forgot/reset password |
| **Client Management** | Add and manage multiple clients under one account |
| **Prompt Engine** | Generate and run AI prompts to test brand visibility across engines |
| **Analytics** | Overview, share of voice, sentiment, sources, geo, and engine-level insights |
| **Diagnostics** | Automated gap report — crawls competitors and identifies where the brand is missing |
| **Content Agent** | AI-generated content drafts to fill identified gaps, with approval workflow |
| **Offsite Modules** | Monitors aggregator profiles, reviews, community mentions, knowledge graph, and PR signals |
| **Agent Recommendations** | AI agent analyses data and recommends specific actions to improve brand citation |
| **Action Items** | Approved recommendations automatically create content tasks |
| **Notifications** | Real-time alerts for important events across all modules |
| **Weekly Brief** | Automated daily report generated every morning at 2AM IST |
| **Billing** | Subscription plans, trial management, and payment handling |
| **Super Admin** | Platform-level dashboard for managing all tenants, verticals, and prompts |

---

## How It Works

### Step 1 — Register and Login
Create an account, verify your email, and log in to access the dashboard.

### Step 2 — Add a Client
From the dashboard, click **New Client** and fill in the client details including brand name, vertical, website, and brand keywords. Save to create the client.

### Step 3 — Generate and Run Prompts
Navigate to the client's **Prompts** page. Click **Generate Prompts** to create AI prompts tailored to the client's vertical and brand. Then click **Run Prompts** — this sends the prompts to multiple AI engines (ChatGPT, Gemini, Perplexity, Cerebras) and collects the responses. This process takes a few minutes.

### Step 4 — View Analytics
Once prompts have run, the analytics pages populate automatically:
- **Overview** — high-level brand citation score
- **Share of Voice** — how often the brand is cited vs competitors
- **Sentiment** — positive, neutral, or negative brand mentions
- **Sources** — which websites AI engines are citing
- **Geo** — geographic distribution of mentions
- **Engines** — performance breakdown per AI engine

### Step 5 — Run Diagnostics
Go to the **Diagnostics** page and click **Generate Gap Report**. The system crawls competitor websites, analyses the content, and identifies gaps where the client brand is missing or underrepresented in AI answers.

### Step 6 — Run Agent Recommendations
Go to the **Recommendations** page and click **Run Agent**. The AI agent analyses all collected data and generates specific recommendations to improve brand visibility. Results appear in the **Insights** and **Actions** tabs.

### Step 7 — Approve Actions
In the **Actions** tab, review each recommended action. Click **Approve** to accept a recommendation — it automatically creates a content task in the Content tab.

### Step 8 — Review and Approve Content
Go to the **Content** tab to see AI-generated content drafts created from approved actions. For each draft you can:
- **Preview** — see the full HTML content
- **Approve** — mark as ready to publish
- **Request Revision** — send back for changes
- **Reject** — discard the draft
- **Regenerate** — generate a fresh version
- **Publish** — mark as published

### Step 9 — Monitor Offsite Presence
The **Offsite** page monitors the client's presence across:
- Aggregator and directory profiles
- Review platforms (Google, Trustpilot, etc.)
- Community forums and Reddit
- Knowledge graph (Wikipedia, Wikidata)
- PR pickup and news signals

### Step 10 — Check Notifications
The bell icon in the top navigation shows real-time alerts for important events such as citation drops, new competitor mentions, and completed reports.

### Step 11 — Weekly Brief (Automatic)
Every day at 2AM IST the platform automatically runs a full weekly brief for all active clients — extracting fresh data, generating gap reports, and creating new content drafts for the worst-performing prompts. No manual action needed.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | NestJS (Node.js), TypeScript |
| Frontend | Next.js 14, Tailwind CSS, shadcn/ui |
| Database | PostgreSQL 15 with pgvector |
| Cache & Queues | Redis 7, Bull |
| ORM | Prisma |
| AI Engines | Cerebras, OpenAI (ChatGPT), Google Gemini, Perplexity (via OpenRouter) |
| Web Crawling | Playwright (headless browser) |
| Email | Gmail SMTP |
| Payments | Razorpay |
| Infrastructure | Docker, Docker Compose, PM2 |

---

## Live URL

```
http://91.99.227.54:3001
```

---

## Built By

[SherpaVector](https://sherpavector.com/)
