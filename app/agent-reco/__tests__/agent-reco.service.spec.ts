// app/agent-reco/__tests__/agent-reco.service.spec.ts

import { Test } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentRecoService } from '../agent-reco.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AgentActorService } from '../../agent-actor/agent-actor.service';
import { IntelligenceService } from '../../offsite/intelligence/intelligence.service';

const mockGroqCreate = jest.fn();
jest.mock('groq-sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockGroqCreate } },
  })),
}));

const mockPrisma = {
  promptIteration: { findUnique: jest.fn() },
  promptRun: { findMany: jest.fn() },
  brandMention: { findMany: jest.fn() },
  citationSource: { findMany: jest.fn() },
  gapReport: { findFirst: jest.fn() },
  reviewAudit: { findMany: jest.fn() },
  communityThread: { findMany: jest.fn() },
  agentRecoResult: { upsert: jest.fn(), findMany: jest.fn() },
  agentTask: { deleteMany: jest.fn().mockResolvedValue({}) },
  userTodo: { deleteMany: jest.fn().mockResolvedValue({}) },
};

const ITERATION_ID = 'iter_001';
const CLIENT_ID = 'client_001';

const MOCK_USER: import('../../auth/jwt.strategy').RequestUser = {
  userId: 'user_001',
  tenantId: 'tenant_001',
  role: 'tenant_admin',
};

const mockIteration = {
  id: ITERATION_ID,
  client_id: CLIENT_ID,
  client: { brand_name: 'Nandi Toyota', tenant_id: 'tenant_001', vertical: { name: 'automotive' } },
};

const mockPromptRuns = [
  {
    id: 'run_001',
    prompt_id: 'prompt_001',
    engine: 'chatgpt',
    raw_response: 'Toyota and Maruti are the best options in Pune.',
    iteration_id: ITERATION_ID,
  },
];

const mockBrandMentions = [
  {
    run_id: 'run_001',
    brand_name: 'Maruti Suzuki',
    position: 1,
    sentiment: 'positive',
    cited_url: 'https://maruti.com/cars',
    context_snippet: 'Maruti Suzuki offers the best value',
    is_client_brand: false,
  },
];

const mockCitationSources = [
  {
    url: 'https://maruti.com/cars',
    schema_types_found: ['FAQPage', 'Product'],
    has_faq_schema: true,
    word_count: 2400,
  },
];

const mockGapReport = {
  plain_english_summary: 'Client lacks FAQ schema compared to competitors.',
  recommended_actions: [{ action: 'Add FAQ schema', estimatedImpact: 'high', priority: 1 }],
  on_site_gaps: [],
  off_site_gaps: [],
};

const mockGroqResponse = [
  {
    prompt_id: 'prompt_001',
    competitors_found: ['Maruti Suzuki'],
    why_they_rank: ['Has FAQPage schema', 'Higher word count'],
    why_we_are_low: ['No FAQ schema', 'Thin content'],
    recommendations: [
      {
        type: 'schema_markup',
        priority: 1,
        description: 'Add FAQPage JSON-LD to service pages',
        effort: 'low',
        expected_impact: 'high',
      },
    ],
    sentiment_summary: 'Client cited positively in 0 of 1 runs',
  },
];

describe('AgentRecoService', () => {
  let service: AgentRecoService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AgentRecoService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AgentActorService, useValue: { createTasksFromReco: jest.fn().mockResolvedValue([]), classifyIterationInternal: jest.fn().mockResolvedValue(undefined) } },
        { provide: IntelligenceService, useValue: { gatherForBrand: jest.fn().mockRejectedValue(new Error('skip')) } },
      ],
    }).compile();

    service = module.get<AgentRecoService>(AgentRecoService);
  });

  it('throws NotFoundException when iteration does not exist', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(null);
    await expect(service.runForIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException when caller tenant does not own iteration', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    const otherUser = { ...MOCK_USER, tenantId: 'other_tenant', role: 'tenant_admin' as const };
    await expect(service.runForIteration(ITERATION_ID, otherUser)).rejects.toThrow('Access denied');
  });

  it('returns { saved: 0 } when iteration has no PromptRuns', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue([]);
    const result = await service.runForIteration(ITERATION_ID, MOCK_USER);
    expect(result).toEqual({ saved: 0 });
    expect(mockGroqCreate).not.toHaveBeenCalled();
  });

  it('calls Groq once and upserts one AgentRecoResult per prompt', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    mockPrisma.reviewAudit.findMany.mockResolvedValue([]);
    mockPrisma.communityThread.findMany.mockResolvedValue([]);
    mockGroqCreate.mockResolvedValue({
      choices: [{ message: { content: JSON.stringify(mockGroqResponse) } }],
    });
    mockPrisma.agentRecoResult.upsert.mockResolvedValue({ id: 'new_reco' });

    const result = await service.runForIteration(ITERATION_ID, MOCK_USER);
    expect(mockGroqCreate).toHaveBeenCalledTimes(1);
    expect(mockPrisma.agentRecoResult.upsert).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ saved: 1 });
  });

  it('proceeds without gap report when none exists', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue([]);
    mockPrisma.citationSource.findMany.mockResolvedValue([]);
    mockPrisma.gapReport.findFirst.mockResolvedValue(null);
    mockPrisma.reviewAudit.findMany.mockResolvedValue([]);
    mockPrisma.communityThread.findMany.mockResolvedValue([]);
    mockGroqCreate.mockResolvedValue({
      choices: [{ message: { content: JSON.stringify(mockGroqResponse) } }],
    });
    mockPrisma.agentRecoResult.upsert.mockResolvedValue({ id: 'new_reco' });

    await expect(service.runForIteration(ITERATION_ID, MOCK_USER)).resolves.not.toThrow();
  });

  it('throws when Groq returns non-JSON response', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    mockPrisma.reviewAudit.findMany.mockResolvedValue([]);
    mockPrisma.communityThread.findMany.mockResolvedValue([]);
    mockGroqCreate.mockResolvedValue({
      choices: [{ message: { content: 'Sorry, I cannot help with that.' } }],
    });

    await expect(service.runForIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow('Groq response was not valid JSON');
  });

  it('throws when Groq API call fails', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.promptRun.findMany.mockResolvedValue(mockPromptRuns);
    mockPrisma.brandMention.findMany.mockResolvedValue(mockBrandMentions);
    mockPrisma.citationSource.findMany.mockResolvedValue(mockCitationSources);
    mockPrisma.gapReport.findFirst.mockResolvedValue(mockGapReport);
    mockPrisma.reviewAudit.findMany.mockResolvedValue([]);
    mockPrisma.communityThread.findMany.mockResolvedValue([]);
    mockGroqCreate.mockRejectedValue(new Error('API rate limit'));

    await expect(service.runForIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow('API rate limit');
  });
});
