// app/agent-actor/agent-actor.service.ts

import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AUTO_EXECUTABLE_TYPES, TYPE_TO_CATEGORY, TYPE_TO_PLATFORM } from './agent-actor.config';

interface Recommendation {
  type: string;
  priority: number;
  description: string;
  effort: string;
  expected_impact: string;
}

@Injectable()
export class AgentActorService {
  private readonly logger = new Logger(AgentActorService.name);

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
      select: { client_id: true },
    });
    const clientId = iterationRow?.client_id ?? '';

    const recoResults = await this.prisma.agentRecoResult.findMany({
      where: { iteration_id: iterationId },
    });

    let agentTaskCount = 0;
    let userTodoCount  = 0;

    for (const result of recoResults) {
      const recommendations = result.recommendations as unknown as Recommendation[];
      for (const reco of recommendations) {
        if (AUTO_EXECUTABLE_TYPES.includes(reco.type)) {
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
          const category       = TYPE_TO_CATEGORY[reco.type] ?? 'other';
          const platform       = TYPE_TO_PLATFORM[reco.type] ?? null;
          const SOCIAL_TYPES   = ['social_media_post', 'social_post_draft'];
          const sample_content = SOCIAL_TYPES.includes(reco.type) ? reco.description : null;
          await this.prisma.userTodo.create({
            data: {
              iteration_id:   iterationId,
              client_id:      clientId,
              priority:       reco.priority,
              category,
              title:          reco.description,
              action_text:    reco.description,
              platform,
              sample_content,
              is_done:        false,
            },
          });
          userTodoCount++;
        }
      }
    }

    this.logger.log(`Iteration ${iterationId}: created ${agentTaskCount} AgentTasks, ${userTodoCount} UserTodos`);
    return { agent_tasks: agentTaskCount, user_todos: userTodoCount };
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
