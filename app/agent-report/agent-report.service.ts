import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/jwt.strategy';

export interface AgentReport {
  iteration: { id: string; iteration_number: number; started_at: Date; status: string };
  summary: { total_prompts: number; engines: string[] };
  why_competitors_rank: string[];
  agent_tasks: any[];
}

@Injectable()
export class AgentReportService {
  constructor(private readonly prisma: PrismaService) {}

  async getReport(clientId: string, user: RequestUser): Promise<AgentReport> {
    throw new Error('not implemented');
  }
}
