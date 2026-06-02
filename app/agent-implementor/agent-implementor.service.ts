import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';
import { AGENT_TASKS_QUEUE } from './agent-implementor.constants';

@Injectable()
export class AgentImplementorService {
  private readonly logger = new Logger(AgentImplementorService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(AGENT_TASKS_QUEUE) private readonly queue: Queue,
  ) {}

  async approve(taskId: string, user: RequestUser) {
    const task = await this.prisma.agentTask.findUnique({
      where: { id: taskId },
      include: { iteration: { include: { client: { select: { tenant_id: true } } } } },
    });
    if (!task) throw new NotFoundException(`AgentTask ${taskId} not found`);

    if (user.role !== 'super_admin' && task.iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    if (task.status !== 'pending') {
      throw new BadRequestException(
        `AgentTask ${taskId} is already "${task.status}" — only pending tasks can be approved`,
      );
    }

    await this.queue.add('execute', { taskId }, { attempts: 1 });

    const updated = await this.prisma.agentTask.update({
      where: { id: taskId },
      data: { status: 'running' },
    });
    this.logger.log(`AgentTask ${taskId} approved and enqueued`);
    return updated;
  }

  async dismiss(taskId: string, user: RequestUser) {
    const task = await this.prisma.agentTask.findUnique({
      where: { id: taskId },
      include: { iteration: { include: { client: { select: { tenant_id: true } } } } },
    });
    if (!task) throw new NotFoundException(`AgentTask ${taskId} not found`);
    if (user.role !== 'super_admin' && task.iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }
    if (task.status !== 'pending') {
      throw new BadRequestException(
        `AgentTask ${taskId} is already "${task.status}" — only pending tasks can be dismissed`,
      );
    }
    return await this.prisma.agentTask.update({ where: { id: taskId }, data: { status: 'dismissed' } });
  }

  async listTasks(iterationId: string, user: RequestUser) {
    const iteration = await this.prisma.promptIteration.findUnique({
      where: { id: iterationId },
      include: { client: { select: { tenant_id: true } } },
    });
    if (!iteration) throw new NotFoundException(`Iteration ${iterationId} not found`);

    if (user.role !== 'super_admin' && iteration.client.tenant_id !== user.tenantId) {
      throw new ForbiddenException('Access denied');
    }

    return this.prisma.agentTask.findMany({
      where: { iteration_id: iterationId },
      orderBy: { created_at: 'asc' },
    });
  }
}
