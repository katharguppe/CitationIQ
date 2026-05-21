// app/agent-actor/agent-actor.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AUTO_EXECUTABLE_TYPES, TYPE_TO_CATEGORY, TYPE_TO_PLATFORM } from './agent-actor.config';
import { buildTodoGuidePrompt } from './todo-guide.prompts';

const HAIKU_MODEL = 'claude-haiku-4-5-20251001';

interface Recommendation {
  type: string;
  priority: number;
  description: string;
  effort: string;
  expected_impact: string;
}

@Injectable()
export class AgentActorService {
  private readonly logger    = new Logger(AgentActorService.name);
  private readonly anthropic = new Anthropic({ apiKey: process.env['ANTHROPIC_API_KEY'] });

  constructor(private readonly prisma: PrismaService) {}

  async classifyIteration(
    iterationId: string,
    user: RequestUser,
  ): Promise<{ agent_tasks: number; user_todos: number }> {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: { id: true, client_id: true, client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);
    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.runClassification(iterationId);
  }

  async classifyIterationInternal(iterationId: string): Promise<{ agent_tasks: number; user_todos: number }> {
    const exists = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: { id: true },
    });
    if (!exists) {
      this.logger.warn(`classifyIterationInternal: iteration ${iterationId} not found`);
      return { agent_tasks: 0, user_todos: 0 };
    }
    return this.runClassification(iterationId);
  }

  private async runClassification(iterationId: string): Promise<{ agent_tasks: number; user_todos: number }> {
    // Idempotency guard
    const [existingTasks, existingTodos] = await Promise.all([
      this.prisma.agentTask.count({ where: { iteration_id: iterationId } }),
      this.prisma.userTodo.count({ where: { iteration_id: iterationId } }),
    ]);
    if (existingTasks > 0 || existingTodos > 0) {
      this.logger.log(`Iteration ${iterationId} already classified — skipping`);
      return { agent_tasks: existingTasks, user_todos: existingTodos };
    }

    const iterationRow = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      select: {
        client_id: true,
        client: {
          select: {
            brand_name: true,
            city:       true,
            vertical:   { select: { name: true } },
          },
        },
      },
    });
    const clientId  = iterationRow?.client_id ?? '';
    const brandName = iterationRow?.client.brand_name ?? 'Unknown Brand';
    const city      = iterationRow?.client.city ?? 'India';
    const vertical  = iterationRow?.client.vertical?.name ?? 'general';

    const recoResults = await this.prisma.agentRecoResult.findMany({
      where: { iteration_id: iterationId },
    });

    let agentTaskCount = 0;
    let userTodoCount  = 0;

    const seenTodoTitles = new Set<string>();
    const seenTaskKeys   = new Set<string>();

    const todoGuideJobs: Array<{
      todoId:   string;
      type:     string;
      title:    string;
      platform: string | null;
      category: string;
    }> = [];

    for (const result of recoResults) {
      const recommendations = result.recommendations as unknown as Recommendation[];
      for (const reco of recommendations) {
        if (AUTO_EXECUTABLE_TYPES.includes(reco.type)) {
          const taskKey = `${reco.type}:${reco.description.trim().toLowerCase()}`;
          if (seenTaskKeys.has(taskKey)) continue;
          seenTaskKeys.add(taskKey);
          await this.prisma.agentTask.create({
            data: {
              iteration_id: iterationId,
              type:         reco.type,
              payload:      { prompt_id: result.prompt_id, description: reco.description, effort: reco.effort, expected_impact: reco.expected_impact },
              status:       'pending',
            },
          });
          agentTaskCount++;
        } else {
          const titleKey = reco.description.trim().toLowerCase();
          if (seenTodoTitles.has(titleKey)) continue;
          seenTodoTitles.add(titleKey);

          const category = TYPE_TO_CATEGORY[reco.type] ?? 'other';
          const platform = TYPE_TO_PLATFORM[reco.type] ?? null;

          const todo = await this.prisma.userTodo.create({
            data: {
              iteration_id:   iterationId,
              client_id:      clientId,
              priority:       reco.priority,
              category,
              title:          reco.description,
              action_text:    reco.description,
              platform,
              sample_content: null,
              is_done:        false,
            },
          });
          userTodoCount++;
          todoGuideJobs.push({ todoId: todo.id, type: reco.type, title: reco.description, platform, category });
        }
      }
    }

    this.logger.log(`Iteration ${iterationId}: created ${agentTaskCount} AgentTasks, ${userTodoCount} UserTodos`);

    // Generate guides fire-and-forget — page loads immediately, guides appear shortly after
    if (todoGuideJobs.length > 0) {
      this.generateTodoGuides(todoGuideJobs, { brandName, city, vertical }).catch((err: Error) =>
        this.logger.error(`Todo guide generation failed for iteration ${iterationId}: ${err.message}`),
      );
    }

    return { agent_tasks: agentTaskCount, user_todos: userTodoCount };
  }

  private async generateTodoGuides(
    jobs: Array<{ todoId: string; type: string; title: string; platform: string | null; category: string }>,
    ctx:  { brandName: string; city: string; vertical: string },
  ): Promise<void> {
    const results = await Promise.allSettled(
      jobs.map(async (job) => {
        const prompt = buildTodoGuidePrompt({
          brandName: ctx.brandName,
          city:      ctx.city,
          vertical:  ctx.vertical,
          title:     job.title,
          platform:  job.platform,
          category:  job.category,
        });

        const response = await this.anthropic.messages.create({
          model:      HAIKU_MODEL,
          max_tokens: 600,
          messages:   [{ role: 'user', content: prompt }],
        });

        const guide = response.content.find((b) => b.type === 'text')?.text?.trim() ?? '';
        if (!guide) return;

        await this.prisma.userTodo.update({
          where: { id: job.todoId },
          data:  { sample_content: guide },
        });
        this.logger.log(`Guide generated for todo ${job.todoId} (${job.category})`);
      }),
    );

    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) this.logger.warn(`${failed}/${jobs.length} todo guides failed to generate`);
  }

  async listTodos(clientId: string, user: RequestUser) {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { tenant_id: true },
    });
    if (!client) throw new NotFoundException(`Client ${clientId} not found`);
    if (user.role !== 'super_admin' && client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.userTodo.findMany({
      where:   { client_id: clientId, is_done: false },
      orderBy: [{ priority: 'asc' }, { created_at: 'desc' }],
    });
  }

  async completeTodo(todoId: string, user: RequestUser) {
    const todo = await this.prisma.userTodo.findUnique({
      where:  { id: todoId },
      select: { id: true, client: { select: { tenant_id: true } } },
    });
    if (!todo) throw new NotFoundException(`UserTodo ${todoId} not found`);
    if (user.role !== 'super_admin' && todo.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    return this.prisma.userTodo.update({
      where: { id: todoId },
      data:  { is_done: true },
    });
  }
}
