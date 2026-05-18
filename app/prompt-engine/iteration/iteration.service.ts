import { Inject, Injectable, Logger } from '@nestjs/common';
import { PromptIteration } from '@prisma/client';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { PE_REDIS } from '../prompt-engine.constants';
import { AgentRecoService } from '../../agent-reco/agent-reco.service';

const COUNTER_TTL = 7200; // 2 hours

@Injectable()
export class IterationService {
  private readonly logger = new Logger(IterationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PE_REDIS) private readonly redis: Redis,
    private readonly agentReco: AgentRecoService,
  ) {}

  async create(clientId: string): Promise<PromptIteration> {
    const agg = await this.prisma.promptIteration.aggregate({
      where: { client_id: clientId },
      _max: { iteration_number: true },
    });
    const next = (agg._max.iteration_number ?? 0) + 1;

    return this.prisma.promptIteration.create({
      data: { client_id: clientId, iteration_number: next, status: 'running' },
    });
  }

  async setCounter(clientId: string, iterationId: string, total: number): Promise<void> {
    // keyed by iterationId so multiple iterations for same client don't collide
    await this.redis.set(`iter:${iterationId}:remaining`, total, 'EX', COUNTER_TTL);
    // keep clientId→iterationId mapping for legacy compatibility
    await this.redis.set(`iteration:${clientId}:current`, iterationId, 'EX', COUNTER_TTL);
  }

  async tick(clientId: string, iterationId: string): Promise<void> {
    const remaining = await this.redis.decr(`iter:${iterationId}:remaining`);
    if (remaining <= 0) {
      await this.complete(iterationId);
    }
  }

  async complete(iterationId: string): Promise<void> {
    const deleted = await this.redis.del(`iter:${iterationId}:remaining`);
    if (deleted === 0) return; // another tick already completed this iteration

    await this.prisma.promptIteration.update({
      where: { id: iterationId },
      data: { status: 'completed', completed_at: new Date() },
    });

    this.logger.log(`Iteration ${iterationId} completed — triggering agent-reco`);

    this.agentReco.runForIterationInternal(iterationId).catch((err: Error) =>
      this.logger.warn(`agent-reco failed for ${iterationId}: ${err.message}`),
    );
  }
}
