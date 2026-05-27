import { VerticalsService } from './verticals.service';

describe('VerticalsService.create', () => {
  const makeModule = () => {
    const prisma = {
      vertical: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'v-1', slug: 'automotive' }),
      },
      verticalConfigAudit: { create: jest.fn() },
    };
    const promptsService = { seedDefaultPrompts: jest.fn().mockResolvedValue(undefined) };
    const competitorsService = { seedPlatform: jest.fn().mockResolvedValue([]) };
    const svc = new VerticalsService(prisma as any, promptsService as any, competitorsService as any);
    return { svc, prisma, promptsService, competitorsService };
  };

  const dto = {
    name: 'Automotive', slug: 'automotive',
    intentCategories: [], promptTemplates: [], trustedDomains: [],
    aggregatorPlatforms: [], schemaTypes: [], communityPlatforms: [],
  };

  it('seeds competitors automatically when a vertical is created', async () => {
    const { svc, competitorsService } = makeModule();
    await svc.create(dto as any);
    expect(competitorsService.seedPlatform).toHaveBeenCalledWith('v-1');
  });

  it('still seeds prompts when a vertical is created', async () => {
    const { svc, promptsService } = makeModule();
    await svc.create(dto as any);
    expect(promptsService.seedDefaultPrompts).toHaveBeenCalledWith('v-1', []);
  });
});
