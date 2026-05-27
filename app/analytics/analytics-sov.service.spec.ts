import { AnalyticsSovService } from './analytics-sov.service';

describe('AnalyticsSovService', () => {
  const makePrisma = (overrides: Record<string, unknown> = {}) => ({
    client: {
      findUnique: jest.fn().mockResolvedValue({
        brand_name: 'TestBrand',
        vertical_id: 'vertical-1',
      }),
    },
    competitor: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'comp-1', name: 'Competitor A' },
        { id: 'comp-2', name: 'Competitor B' },
      ]),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ count: '0' }]),
    ...overrides,
  });

  const makeCitation = (rate = 0) => ({
    computeWindowRate: jest.fn().mockResolvedValue(rate),
  });

  it('queries competitors by vertical_id only, not tenant_id', async () => {
    const prisma = makePrisma();
    const svc = new AnalyticsSovService(prisma as any, makeCitation() as any);

    await svc.getShareOfVoice('client-1', 'tenant-1');

    const callArgs = (prisma.competitor.findMany as jest.Mock).mock.calls[0][0];
    expect(callArgs.where).not.toHaveProperty('tenant_id');
    expect(callArgs.where).toHaveProperty('vertical_id', 'vertical-1');
  });

  it('returns at most top 5 competitors regardless of how many exist', async () => {
    const prisma = makePrisma({
      competitor: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'c1', name: 'Comp 1' },
          { id: 'c2', name: 'Comp 2' },
          { id: 'c3', name: 'Comp 3' },
          { id: 'c4', name: 'Comp 4' },
          { id: 'c5', name: 'Comp 5' },
          { id: 'c6', name: 'Comp 6' },
          { id: 'c7', name: 'Comp 7' },
        ]),
      },
    });
    const svc = new AnalyticsSovService(prisma as any, makeCitation() as any);

    const result = await svc.getShareOfVoice('client-1', 'tenant-1');

    expect(result.filter(e => !e.is_client)).toHaveLength(5);
    expect(result).toHaveLength(6); // 1 client + 5 competitors
  });

  it('returns client plus platform competitors for a tenant with no own competitors', async () => {
    const prisma = makePrisma();
    const svc = new AnalyticsSovService(prisma as any, makeCitation() as any);

    const result = await svc.getShareOfVoice('client-1', 'tenant-with-no-competitors');

    expect(result).toHaveLength(3); // 1 client + 2 competitors
    expect(result.find(e => e.is_client)).toBeTruthy();
    expect(result.filter(e => !e.is_client)).toHaveLength(2);
  });
});
