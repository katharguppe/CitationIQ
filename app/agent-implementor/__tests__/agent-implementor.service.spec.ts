import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bull';
import { AgentImplementorService } from '../agent-implementor.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AGENT_TASKS_QUEUE } from '../agent-implementor.constants';

const mockPrisma = {
  agentTask: {
    findUnique: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  promptIteration: {
    findUnique: jest.fn(),
  },
};

const mockQueue = { add: jest.fn() };

const superAdmin = { userId: 'u1', tenantId: 't1', role: 'super_admin' };
const tenantAdmin = { userId: 'u2', tenantId: 't1', role: 'tenant_admin' };
const otherTenant = { userId: 'u3', tenantId: 't2', role: 'tenant_admin' };

describe('AgentImplementorService', () => {
  let service: AgentImplementorService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentImplementorService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: getQueueToken(AGENT_TASKS_QUEUE), useValue: mockQueue },
      ],
    }).compile();
    service = module.get(AgentImplementorService);
  });

  describe('approve', () => {
    const task = {
      id: 'task1',
      status: 'pending',
      iteration: { client: { tenant_id: 't1' } },
    };

    it('enqueues the job and sets status to running', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockPrisma.agentTask.update.mockResolvedValue({ ...task, status: 'running' });

      const result = await service.approve('task1', tenantAdmin);

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task1' },
        data: { status: 'running' },
      });
      expect(mockQueue.add).toHaveBeenCalledWith('execute', { taskId: 'task1' }, { attempts: 1 });
      expect(result.status).toBe('running');
    });

    it('throws NotFoundException when task not found', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(null);
      await expect(service.approve('missing', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException for cross-tenant access', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      await expect(service.approve('task1', otherTenant)).rejects.toThrow(ForbiddenException);
    });

    it('super_admin bypasses tenant check', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockPrisma.agentTask.update.mockResolvedValue({ ...task, status: 'running' });
      await expect(service.approve('task1', superAdmin)).resolves.not.toThrow();
    });

    it('throws BadRequestException if task is not pending', async () => {
      mockPrisma.agentTask.findUnique.mockResolvedValue({ ...task, status: 'done' });
      const { BadRequestException } = await import('@nestjs/common');
      await expect(service.approve('task1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  describe('listTasks', () => {
    it('returns tasks for a given iterationId', async () => {
      const iteration = { id: 'iter1', client: { tenant_id: 't1' } };
      mockPrisma.promptIteration.findUnique.mockResolvedValue(iteration);
      mockPrisma.agentTask.findMany.mockResolvedValue([{ id: 'task1' }]);

      const result = await service.listTasks('iter1', tenantAdmin);
      expect(result).toHaveLength(1);
    });

    it('throws ForbiddenException for cross-tenant access', async () => {
      mockPrisma.promptIteration.findUnique.mockResolvedValue({
        id: 'iter1', client: { tenant_id: 't1' },
      });
      await expect(service.listTasks('iter1', otherTenant)).rejects.toThrow(ForbiddenException);
    });
  });
});
