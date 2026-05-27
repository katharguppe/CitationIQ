import { Test } from '@nestjs/testing';
import { PromptsService } from '../prompts.service';
import { PrismaService } from '../../prisma/prisma.service';
import { QuotaService } from '../quota.service';
import { EmbeddingService } from '../embedding.service';
import { RequestUser } from '../../auth/jwt.strategy';

describe('PromptsService.search', () => {
  const mockEmbeddingService = {
    embed: jest.fn(),
  };

  const mockPrisma = {
    $queryRaw: jest.fn(),
  };

  let service: PromptsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PromptsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: QuotaService, useValue: {} },
        { provide: EmbeddingService, useValue: mockEmbeddingService },
        { provide: 'REDIS_CLIENT', useValue: {} },
      ],
    }).compile();
    service = module.get(PromptsService);
    jest.clearAllMocks();
  });

  it('returns empty array when embedding unavailable', async () => {
    mockEmbeddingService.embed.mockResolvedValue(null);
    const user = { role: 'tenant_admin', tenantId: 't1' } as unknown as RequestUser;
    const result = await service.search({ q: 'shoes' }, user);
    expect(result).toEqual([]);
    expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('returns results from pgvector query for tenant user', async () => {
    const fakeVec = new Array(384).fill(0.1);
    mockEmbeddingService.embed.mockResolvedValue(fakeVec);
    mockPrisma.$queryRaw.mockResolvedValue([
      { id: 'p1', text: 'best running shoes', intent_type: 'purchase_intent', buyer_stage: 'decision', category: 'purchase_intent', score: 0.94 },
    ]);
    const user = { role: 'tenant_admin', tenantId: 't1' } as unknown as RequestUser;
    const result = await service.search({ q: 'shoes' }, user);
    expect(result).toHaveLength(1);
    expect(result[0].score).toBe(0.94);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('uses unrestricted query for super_admin', async () => {
    const fakeVec = new Array(384).fill(0.1);
    mockEmbeddingService.embed.mockResolvedValue(fakeVec);
    mockPrisma.$queryRaw.mockResolvedValue([]);
    const user = { role: 'super_admin', tenantId: null } as unknown as RequestUser;
    await service.search({ q: 'crm' }, user);
    expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
