// app/agent-actor/__tests__/agent-actor.service.spec.ts

import { Test } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AgentActorService } from '../agent-actor.service';
import { PrismaService } from '../../prisma/prisma.service';

const ITERATION_ID = 'iter_001';
const CLIENT_ID    = 'client_001';
const TENANT_ID    = 'tenant_001';

const MOCK_USER: import('../../auth/jwt.strategy').RequestUser = {
  userId:   'user_001',
  tenantId: TENANT_ID,
  role:     'tenant_admin',
};

const mockIteration = {
  id:        ITERATION_ID,
  client_id: CLIENT_ID,
  client: { tenant_id: TENANT_ID },
};

const mockRecoResults = [
  {
    id:           'reco_001',
    iteration_id: ITERATION_ID,
    prompt_id:    'prompt_001',
    recommendations: [
      { type: 'content_generation', priority: 1, description: 'Write FAQ page', effort: 'low', expected_impact: 'high' },
      { type: 'press_coverage',     priority: 2, description: 'Get press feature', effort: 'high', expected_impact: 'high' },
    ],
  },
];

const mockPrisma = {
  promptIteration: { findUnique: jest.fn() },
  agentTask:       { count: jest.fn(), create: jest.fn() },
  userTodo:        { count: jest.fn(), create: jest.fn() },
  agentRecoResult: { findMany: jest.fn() },
};

describe('AgentActorService', () => {
  let service: AgentActorService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AgentActorService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(AgentActorService);
  });

  it('classifies content_generation as AgentTask', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(mockRecoResults);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.agentTask.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.agentTask.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'content_generation', iteration_id: ITERATION_ID }),
      }),
    );
    expect(result.agent_tasks).toBe(1);
  });

  it('classifies press_coverage as UserTodo with category pr', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(mockRecoResults);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.userTodo.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.userTodo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: 'pr', iteration_id: ITERATION_ID }),
      }),
    );
    expect(result.user_todos).toBe(1);
  });

  it('classifies unknown type as UserTodo with category other', async () => {
    const unknownReco = [{
      ...mockRecoResults[0],
      recommendations: [
        { type: 'some_unknown_type', priority: 3, description: 'Do something', effort: 'low', expected_impact: 'low' },
      ],
    }];
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(0);
    mockPrisma.userTodo.count.mockResolvedValue(0);
    mockPrisma.agentRecoResult.findMany.mockResolvedValue(unknownReco);
    mockPrisma.agentTask.create.mockResolvedValue({});
    mockPrisma.userTodo.create.mockResolvedValue({});

    await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.userTodo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: 'other' }),
      }),
    );
  });

  it('returns early (idempotency) if records already exist for iteration', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(mockIteration);
    mockPrisma.agentTask.count.mockResolvedValue(3);
    mockPrisma.userTodo.count.mockResolvedValue(2);

    const result = await service.classifyIteration(ITERATION_ID, MOCK_USER);

    expect(mockPrisma.agentRecoResult.findMany).not.toHaveBeenCalled();
    expect(result).toEqual({ agent_tasks: 3, user_todos: 2 });
  });

  it('throws NotFoundException when iteration does not exist', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue(null);
    await expect(service.classifyIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException for wrong tenant', async () => {
    mockPrisma.promptIteration.findUnique.mockResolvedValue({
      ...mockIteration,
      client: { tenant_id: 'other_tenant' },
    });
    await expect(service.classifyIteration(ITERATION_ID, MOCK_USER)).rejects.toThrow(ForbiddenException);
  });
});
