// app/agent-report/__tests__/agent-report.service.spec.ts

import { Test } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentReportService } from '../agent-report.service';
import { PrismaService } from '../../prisma/prisma.service';

const CLIENT_ID  = 'client_001';
const TENANT_ID  = 'tenant_001';
const ITER_ID    = 'iter_001';

const MOCK_USER: import('../../auth/jwt.strategy').RequestUser = {
  userId:   'user_001',
  tenantId: TENANT_ID,
  role:     'tenant_admin',
};

const mockIteration = {
  id:               ITER_ID,
  iteration_number: 3,
  started_at:       new Date('2026-05-18'),
  status:           'completed',
  client:           { tenant_id: TENANT_ID },
};

const mockPrisma = {
  promptIteration: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
  promptRun:       { findMany: jest.fn(), groupBy: jest.fn() },
  brandMention:    { findMany: jest.fn() },
  client:          { findUnique: jest.fn() },
  citationSource:  { findMany: jest.fn() },
  agentRecoResult: { findMany: jest.fn() },
  agentTask:       { findMany: jest.fn() },
  userTodo:        { findMany: jest.fn() },
  prompt:          { findMany: jest.fn() },
};

describe('AgentReportService', () => {
  let service: AgentReportService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AgentReportService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(AgentReportService);
  });

  it('throws NotFoundException when client has no iterations', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue(null);
    await expect(service.getReport(CLIENT_ID, MOCK_USER)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException for wrong tenant', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue({
      ...mockIteration,
      client: { tenant_id: 'other_tenant' },
    });
    await expect(service.getReport(CLIENT_ID, MOCK_USER)).rejects.toThrow(ForbiddenException);
  });

  it('returns report shape with all sections', async () => {
    mockPrisma.promptIteration.findFirst.mockResolvedValue(mockIteration);
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue([
      { id: 'run_1', engine: 'chatgpt', prompt_id: 'p1' },
      { id: 'run_2', engine: 'perplexity', prompt_id: 'p1' },
    ]);
    mockPrisma.brandMention.findMany.mockResolvedValue([
      { brand_name: 'MyBrand', count: 2, cited_url: null },
      { brand_name: 'Competitor A', count: 5, cited_url: 'https://comp-a.com' },
    ]);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue([
      {
        prompt_id: 'p1',
        competitors_found: ['Competitor A'],
        why_they_rank: ['Better FAQ schema', 'More PR coverage'],
        why_we_are_low: ['No FAQ schema'],
        sentiment_summary: 'Low',
        recommendations: [],
      },
      {
        prompt_id: 'p1',
        competitors_found: ['Competitor A'],
        why_they_rank: ['Better FAQ schema', 'Higher DA'],
        why_we_are_low: ['Thin content'],
        sentiment_summary: 'Low',
        recommendations: [],
      },
    ]);
    mockPrisma.client.findUnique.mockResolvedValue({ brand_name: 'MyBrand' });
    mockPrisma.citationSource.findMany.mockResolvedValue([]);
    mockPrisma.agentTask.findMany.mockResolvedValue([
      { id: 'task_1', type: 'content_generation', status: 'pending', payload: {} },
    ]);
    mockPrisma.userTodo.findMany.mockResolvedValue([]);
    mockPrisma.prompt.findMany.mockResolvedValue([
      { id: 'p1', text: 'Which car brand is best?' },
    ]);
    mockPrisma.promptIteration.findMany.mockResolvedValue([mockIteration]);

    const report = await service.getReport(CLIENT_ID, MOCK_USER);

    expect(report.iteration.id).toBe(ITER_ID);
    expect(report.summary.total_prompts).toBe(2);
    expect(report.summary.engines).toEqual(expect.arrayContaining(['chatgpt', 'perplexity']));
    expect(report.why_competitors_rank).toContain('Better FAQ schema');
    expect(report.why_competitors_rank).toHaveLength(3); // deduped: 4 raw entries (2+2), 3 unique after dedup
    expect(report.agent_tasks).toHaveLength(1);
  });
});
