import { Injectable, Logger } from '@nestjs/common';
import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { ContentAgentService } from '../content-agent/content-agent.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationSeverity, NotificationType } from '../notifications/notifications.types';
import { AGENT_HAIKU_MODEL, AGENT_TASKS_QUEUE } from './agent-implementor.constants';

interface AgentJobData {
  taskId: string;
}

@Injectable()
@Processor(AGENT_TASKS_QUEUE)
export class AgentImplementorProcessor {
  private readonly logger = new Logger(AgentImplementorProcessor.name);
  private readonly anthropic = new Anthropic({ apiKey: process.env['ANTHROPIC_API_KEY'] });

  constructor(
    private readonly prisma: PrismaService,
    private readonly contentAgent: ContentAgentService,
    private readonly notifications: NotificationsService,
  ) {}

  @Process('execute')
  async execute(job: Job<AgentJobData>): Promise<void> {
    const { taskId } = job.data;

    const task = await this.prisma.agentTask.findUnique({
      where: { id: taskId },
      include: {
        iteration: {
          include: {
            client: {
              select: {
                id: true,
                tenant_id: true,
                brand_name: true,
                name: true,
                city: true,
                state: true,
                website_url: true,
                vertical: { select: { name: true, slug: true } },
              },
            },
          },
        },
      },
    });

    if (!task) {
      this.logger.error(`AgentTask ${taskId} not found`);
      return;
    }

    const { client } = task.iteration;
    const tenantId = client.tenant_id;
    const payload = task.payload as Record<string, string>;

    try {
      let output: Record<string, string>;

      if (task.type === 'content_generation') {
        output = await this.runContentGeneration(tenantId, client.id, payload);
      } else if (task.type === 'schema_update' || task.type === 'schema_markup') {
        output = await this.runSchemaUpdate(client);
      } else if (task.type === 'social_post_draft') {
        output = await this.runSocialPostDraft(client.brand_name, payload.description);
      } else if (task.type === 'pr_outreach') {
        output = await this.runPrOutreach(client.brand_name, client.vertical.name, client.city, payload.description);
      } else if (task.type === 'review_request') {
        output = await this.runReviewRequest(client.brand_name, client.city, client.vertical.name);
      } else {
        throw new Error(`Unknown task type: ${task.type}`);
      }

      await this.prisma.agentTask.update({
        where: { id: taskId },
        data: { status: 'done', output },
      });
      this.logger.log(`AgentTask ${taskId} (${task.type}) completed`);
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`AgentTask ${taskId} failed: ${message}`);

      await this.prisma.agentTask.update({
        where: { id: taskId },
        data: { status: 'failed' },
      });

      try {
        await this.notifications.create(
          {
            type: NotificationType.AGENT_TASK_FAILED,
            severity: NotificationSeverity.HIGH,
            title: `Agent task failed: ${task.type.replace(/_/g, ' ')}`,
            body: `Task ID ${taskId} could not be completed. Reason: ${message}`,
            deepLink: `/agent-tasks/${taskId}`,
          },
          tenantId,
        );
      } catch (notifyErr) {
        this.logger.warn(`Failed to send failure notification for task ${taskId}: ${(notifyErr as Error).message}`);
      }
    }
  }

  private async runContentGeneration(
    tenantId: string,
    clientId: string,
    payload: Record<string, string>,
  ): Promise<Record<string, string>> {
    const output = await this.contentAgent.generateContent(tenantId, {
      clientId,
      contentType: 'faq_page',
      targetPromptId: payload['prompt_id'],
    });
    return { contentOutputId: output.id };
  }

  private async runSchemaUpdate(client: {
    brand_name: string;
    name: string;
    city: string;
    state: string;
    website_url: string;
    vertical: { name: string; slug: string };
  }): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model: AGENT_HAIKU_MODEL,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `Generate a JSON-LD schema markup for the following business. Return only the raw JSON object, no markdown fences.

Business name: ${client.brand_name || 'Unknown'}
Legal name: ${client.name || 'Unknown'}
City: ${client.city || 'Unknown'}
State: ${client.state || 'Unknown'}
Website: ${client.website_url || ''}
Industry: ${client.vertical.name}

Use @type LocalBusiness (or the most specific subtype). Include name, url, address, and areaServed.`,
        },
      ],
    });

    const text = response.content.find((b) => b.type === 'text')?.text ?? '{}';
    return { schemaJson: text.trim() };
  }

  private async runSocialPostDraft(
    brandName: string,
    description: string,
  ): Promise<Record<string, string>> {
    const [linkedinRes, twitterRes] = await Promise.all([
      this.anthropic.messages.create({
        model: AGENT_HAIKU_MODEL,
        max_tokens: 512,
        messages: [
          {
            role: 'user',
            content: `Write a professional LinkedIn post for ${brandName} about: ${description}. Maximum 3000 characters (~150 words). Return only the post text, no quotes or labels.`,
          },
        ],
      }),
      this.anthropic.messages.create({
        model: AGENT_HAIKU_MODEL,
        max_tokens: 128,
        messages: [
          {
            role: 'user',
            content: `Write a Twitter/X post for ${brandName} about: ${description}. Maximum 280 characters. Return only the post text, no quotes or labels.`,
          },
        ],
      }),
    ]);

    const linkedin = linkedinRes.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    const twitter = twitterRes.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { linkedin, twitter };
  }

  private async runPrOutreach(
    brandName:   string,
    vertical:    string,
    city:        string,
    description: string,
  ): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model:      AGENT_HAIKU_MODEL,
      max_tokens: 800,
      messages: [
        {
          role: 'user',
          content: `Write a press release draft for ${brandName}, a ${vertical} company in ${city}.
Topic: ${description}

Return EXACTLY this structure:

HEADLINE:
<compelling press release headline>

SUBHEADLINE:
<one supporting sentence>

BODY:
<3 short paragraphs, inverted pyramid, factual, 150-200 words total>

QUOTE:
"<spokesperson quote>" — [Name], [Title], ${brandName}

BOILERPLATE:
<2-sentence company description for end of press release>

TARGET PUBLICATIONS:
1. <Indian publication name>
2. <Indian publication name>
3. <Indian publication name>`,
        },
      ],
    });
    const draft = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { pressReleaseDraft: draft };
  }

  private async runReviewRequest(
    brandName: string,
    city:      string,
    vertical:  string,
  ): Promise<Record<string, string>> {
    const response = await this.anthropic.messages.create({
      model:      AGENT_HAIKU_MODEL,
      max_tokens: 600,
      messages: [
        {
          role: 'user',
          content: `Write review request templates for ${brandName}, a ${vertical} company in ${city}.

Return EXACTLY this structure:

WHATSAPP TEMPLATE:
<friendly WhatsApp message asking for a review, under 80 words, include a placeholder [CUSTOMER_NAME]>

EMAIL SUBJECT:
<email subject line>

EMAIL BODY:
<email body, under 80 words, professional but warm, include [CUSTOMER_NAME] placeholder>

TARGET PLATFORMS:
1. Google Business Profile
2. <vertical-specific platform 1>
3. <vertical-specific platform 2>

TIP:
<one sentence on when to send these for best results>`,
        },
      ],
    });
    const templates = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
    return { reviewRequestTemplates: templates };
  }
}
