import { Test, TestingModule } from '@nestjs/testing';
import { AgentImplementorProcessor } from '../agent-implementor.processor';
import { PrismaService } from '../../prisma/prisma.service';
import { ContentAgentService } from '../../content-agent/content-agent.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { Job } from 'bull';

const mockPrisma = {
  agentTask: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

const mockContentAgent = { generateContent: jest.fn() };
const mockNotifications = { create: jest.fn() };
const mockAnthropicCreate = jest.fn();
jest.mock('@anthropic-ai/sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    messages: { create: mockAnthropicCreate },
  })),
}));

function makeJob(taskId: string): Job<{ taskId: string }> {
  return { data: { taskId } } as Job<{ taskId: string }>;
}

const baseIteration = {
  client_id: 'client1',
  client: {
    id: 'client1',
    tenant_id: 'tenant1',
    brand_name: 'Acme',
    name: 'Acme Ltd',
    city: 'Mumbai',
    state: 'MH',
    website_url: 'https://acme.com',
    vertical: { name: 'Real Estate', slug: 'real_estate' },
  },
};

describe('AgentImplementorProcessor', () => {
  let processor: AgentImplementorProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentImplementorProcessor,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ContentAgentService, useValue: mockContentAgent },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    processor = module.get(AgentImplementorProcessor);
  });

  describe('content_generation', () => {
    it('calls ContentAgentService and stores contentOutputId on success', async () => {
      const task = {
        id: 'task1',
        type: 'content_generation',
        payload: { prompt_id: 'p1', description: 'Generate FAQ' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockContentAgent.generateContent.mockResolvedValue({ id: 'output1' });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task1'));

      expect(mockContentAgent.generateContent).toHaveBeenCalledWith('tenant1', {
        clientId: 'client1',
        contentType: 'faq_page',
        targetPromptId: 'p1',
      });
      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task1' },
        data: { status: 'done', output: { contentOutputId: 'output1' } },
      });
    });
  });

  describe('schema_update', () => {
    it('calls Claude Haiku and stores schemaJson on success', async () => {
      const task = {
        id: 'task2',
        type: 'schema_update',
        payload: { description: 'Update schema' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockAnthropicCreate.mockResolvedValue({
        content: [{ type: 'text', text: '{"@type":"LocalBusiness"}' }],
      });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task2'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task2' },
        data: { status: 'done', output: { schemaJson: '{"@type":"LocalBusiness"}' } },
      });
    });
  });

  describe('social_post_draft', () => {
    it('calls Claude Haiku twice and stores linkedin+twitter on success', async () => {
      const task = {
        id: 'task3',
        type: 'social_post_draft',
        payload: { description: 'Post about new office' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockAnthropicCreate
        .mockResolvedValueOnce({ content: [{ type: 'text', text: 'LinkedIn post text' }] })
        .mockResolvedValueOnce({ content: [{ type: 'text', text: 'Twitter post text' }] });
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task3'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task3' },
        data: {
          status: 'done',
          output: { linkedin: 'LinkedIn post text', twitter: 'Twitter post text' },
        },
      });
    });
  });

  describe('failure handling', () => {
    it('sets status=failed and creates notification on error', async () => {
      const task = {
        id: 'task4',
        type: 'content_generation',
        payload: { prompt_id: 'p1' },
        iteration: baseIteration,
      };
      mockPrisma.agentTask.findUnique.mockResolvedValue(task);
      mockContentAgent.generateContent.mockRejectedValue(new Error('LLM timeout'));
      mockPrisma.agentTask.update.mockResolvedValue({});

      await processor.execute(makeJob('task4'));

      expect(mockPrisma.agentTask.update).toHaveBeenCalledWith({
        where: { id: 'task4' },
        data: { status: 'failed' },
      });
      expect(mockNotifications.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'agent_task_failed', severity: 'high' }),
        'tenant1',
      );
    });
  });
});
