// app/agent-actor/todo-guide.prompts.ts

export interface TodoGuideContext {
  brandName:  string;
  city:       string;
  vertical:   string;
  title:      string;
  platform:   string | null;
  category:   string;
}

export function buildTodoGuidePrompt(ctx: TodoGuideContext): string {
  const { brandName, city, vertical, title, platform, category } = ctx;

  if (category === 'social_media') {
    if (platform === 'instagram_reel') {
      return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Instagram Reel guide. Return EXACTLY this structure (no extra text):

SCRIPT:
[Scene 1 - 0-5s]: <action/dialogue>
[Scene 2 - 5-15s]: <action/dialogue>
[Scene 3 - 15-25s]: <action/dialogue>
[Scene 4 - 25-30s]: call to action

MUSIC SUGGESTION:
<genre and mood, e.g. "Upbeat corporate pop, 120 BPM">

CAPTION:
<full caption text, 2-3 lines>

HASHTAGS:
<10-15 relevant hashtags>

THUMBNAIL:
<describe the thumbnail image in one sentence>`;
    }

    if (platform === 'twitter' || platform === 'x') {
      return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Twitter/X post guide. Return EXACTLY this structure (no extra text):

TWEET:
<exact tweet text, strictly under 280 characters>

HASHTAGS:
<3-5 hashtags to append>

IMAGE:
<Yes/No — if Yes, describe the image in one sentence>

BEST TIME:
<day and time in IST>`;
    }

    // Default: LinkedIn
    return `You are a social media strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed LinkedIn post guide. Return EXACTLY this structure (no extra text):

POST:
<full LinkedIn post text, 150-200 words, professional tone, first-person brand voice>

IMAGE SUGGESTION:
<describe the image: type (photo/infographic/carousel), format (landscape/square), subject>

HASHTAGS:
<5-8 relevant hashtags>

BEST TIME TO POST:
<day and time in IST, e.g. Tuesday 9AM IST>

TIP:
<one platform-specific tip to boost reach>`;
  }

  if (category === 'pr') {
    if (title.toLowerCase().includes('award')) {
      return `You are a PR strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed award application guide. Return EXACTLY this structure (no extra text):

AWARD NAME:
<specific Indian real estate / business award name, e.g. CREDAI Excellence Awards 2026>

ORGANISER:
<organising body name>

DEADLINE:
<approximate application window, e.g. "Usually August-September annually">

WHAT TO SUBMIT:
1. <document/material>
2. <document/material>
3. <document/material>

WHY THIS HELPS AI CITATIONS:
<2 sentences explaining how award recognition improves AI engine trust signals>

HOW TO APPLY:
<step-by-step in 3-4 steps>`;
    }

    return `You are a PR strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed PR pitch guide. Return EXACTLY this structure (no extra text):

TARGET PUBLICATION:
<specific Indian publication, e.g. Economic Times Real Estate, Business Standard, Mint>

STORY ANGLE:
<one compelling sentence summarising the news hook>

EMAIL SUBJECT LINE:
<email subject for journalist outreach>

EMAIL PITCH:
<full email pitch, 100-120 words, inverted pyramid, factual>

JOURNALIST CONTACT APPROACH:
<LinkedIn or email approach tip>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'aggregator') {
    return `You are a digital marketing strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed aggregator profile update guide. Return EXACTLY this structure (no extra text):

PLATFORM:
<specific platform name, e.g. 99acres, MagicBricks, Housing.com, JustDial>

PROFILE URL:
<where to find/create the profile>

DESCRIPTION TO USE:
<100-120 word optimised business description for this platform>

FIELDS TO FILL:
1. <field name>: <what to enter>
2. <field name>: <what to enter>
3. <field name>: <what to enter>
4. <field name>: <what to enter>
5. <field name>: <what to enter>

PHOTOS TO UPLOAD:
- <photo type and description>
- <photo type and description>
- <photo type and description>

CERTIFICATIONS TO ADD:
<list relevant certifications>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'content') {
    return `You are an AEO content strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed webpage improvement or content creation guide. Return EXACTLY this structure (no extra text):

PAGE TO CREATE OR IMPROVE:
<page title and URL slug, e.g. /faq-commercial-real-estate-bangalore>

CONTENT OUTLINE:
1. <section heading>: <what to write>
2. <section heading>: <what to write>
3. <section heading>: <what to write>

SCHEMA TO ADD:
<schema type and why, e.g. FAQPage JSON-LD — required for AI engine FAQ citations>

SPECIFIC HTML CHANGES:
- <element>: <change, e.g. "H1: Change to 'Fidelitus Corp — Commercial Real Estate Bangalore'">
- <element>: <change>
- <element>: <change>

WHY THIS HELPS AI CITATIONS:
<2 sentences>`;
  }

  if (category === 'review') {
    return `You are a reputation strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed review request guide. Return EXACTLY this structure (no extra text):

TARGET PLATFORMS:
1. <platform name and URL>
2. <platform name and URL>
3. <platform name and URL>

WHATSAPP TEMPLATE:
<full WhatsApp message template, friendly tone, under 100 words>

EMAIL TEMPLATE:
Subject: <subject line>
Body: <full email body, under 80 words>

QR CODE:
<which platform to link QR code to and why>

WHY THIS HELPS AI CITATIONS:
<1 sentence>`;
  }

  if (category === 'entity') {
    return `You are a knowledge graph strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Write a detailed Wikipedia/Wikidata entity creation guide. Return EXACTLY this structure (no extra text):

WIKIPEDIA NOTABILITY CHECK:
<Yes/No with brief reason>

WIKIDATA ITEM TO CREATE:
Entity type: <e.g. business, organisation>
Required fields:
- instance of: <Wikidata Q value>
- name: ${brandName}
- country: India
- city: ${city}
- industry: <Wikidata Q value>
- website: <website>
- founded: <year if known>

SUBMISSION STEPS:
1. <step>
2. <step>
3. <step>

WHY THIS HELPS AI CITATIONS:
<2 sentences>`;
  }

  // Fallback for 'other' or unknown category
  return `You are a digital marketing strategist for ${brandName}, a ${vertical} company in ${city}.
Task: ${title}

Provide a detailed, actionable step-by-step guide to complete this task. Be specific — include exact text, URLs, platform names, and concrete actions. Format clearly with numbered steps. End with one sentence explaining how this improves AI engine citations for ${brandName}.`;
}
