import { ExtractionService } from '../extraction.service';

describe('ExtractionService.handleExtractionRequested', () => {
  const makeService = (overrides: Record<string, unknown> = {}) => {
    const prisma = {
      promptRun: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'run-1',
          raw_response: 'Prestige Group is a top builder',
          client_id: 'client-1',
        }),
      },
      client: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'client-1',
          brand_name: 'Fidelitus',
          aliases: [],
          vertical_id: 'vertical-1',
        }),
      },
      competitor: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      brandMention: {
        count: jest.fn().mockResolvedValue(0),
      },
      ...overrides,
    };
    const haiku = { extract: jest.fn().mockResolvedValue([{ brand: 'Prestige Group', position: 1, sentiment: 'positive', cited_url: null, context_snippet: '' }]) };
    const resolver = { resolve: jest.fn().mockReturnValue({ is_client_brand: false, competitor_id: 'comp-1' }) };
    const writer = { upsertMany: jest.fn().mockResolvedValue(undefined) };
    const analytics = { refreshCache: jest.fn(), invalidateClientCache: jest.fn().mockResolvedValue(undefined), detectAnomalies: jest.fn().mockResolvedValue(undefined) };
    const eventEmitter = { emit: jest.fn() };
    const community = { updateCitationCounts: jest.fn().mockResolvedValue(undefined) };

    const svc = new ExtractionService(
      prisma as any, haiku as any, resolver as any,
      writer as any, analytics as any, eventEmitter as any, community as any,
    );
    return { svc, prisma };
  };

  it('queries competitors by vertical_id only, not tenant_id', async () => {
    const { svc, prisma } = makeService();

    await svc.handleExtractionRequested({ promptRunId: 'run-1', clientId: 'client-1', tenantId: 'tenant-1' });

    const competitorCall = (prisma.competitor.findMany as jest.Mock).mock.calls[0][0];
    expect(competitorCall.where).not.toHaveProperty('tenant_id');
    expect(competitorCall.where).toHaveProperty('vertical_id', 'vertical-1');
  });

  it('includes vertical_id in client select to enable vertical-scoped competitor lookup', async () => {
    const { svc, prisma } = makeService();

    await svc.handleExtractionRequested({ promptRunId: 'run-1', clientId: 'client-1', tenantId: 'tenant-1' });

    const clientCall = (prisma.client.findUnique as jest.Mock).mock.calls[0][0];
    expect(clientCall.select).toHaveProperty('vertical_id');
  });
});
