import { Test } from '@nestjs/testing';
import { EmbeddingService } from '../embedding.service';
import { PrismaService } from '../../prisma/prisma.service';

const mockPrisma = {
  $queryRaw: jest.fn().mockResolvedValue([]),
  $executeRaw: jest.fn().mockResolvedValue(1),
};

jest.mock('@xenova/transformers', () => ({
  pipeline: jest.fn().mockResolvedValue(
    jest.fn().mockResolvedValue([{ data: new Float32Array(384).fill(0.1) }])
  ),
}));

describe('EmbeddingService', () => {
  let service: EmbeddingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        EmbeddingService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(EmbeddingService);
  });

  it('returns null when extractor not loaded', async () => {
    const result = await service.embed('test');
    expect(result).toBeNull();
  });

  it('embed returns 384-dim array after init', async () => {
    await service.onModuleInit();
    const result = await service.embed('running shoes');
    expect(result).toHaveLength(384);
    expect(typeof result![0]).toBe('number');
  });

  it('backfillMissing calls executeRaw for each prompt', async () => {
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { id: 'p1', text: 'best CRM software' },
      { id: 'p2', text: 'HubSpot vs Salesforce' },
    ]);
    await service.onModuleInit();
    await service.backfillMissing();
    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(2);
  });
});
