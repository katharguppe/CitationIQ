import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationSeverity } from '@prisma/client';
import { KnowledgeGraphService } from './knowledge-graph.service';
import { PrismaService } from '../../prisma/prisma.service';

// Mock playwright chromium
jest.mock('playwright', () => ({
  chromium: {
    launch: jest.fn(),
  },
}));

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

import { chromium } from 'playwright';

const mockChromium = chromium as jest.Mocked<typeof chromium>;

function makeDate(): Date {
  return new Date('2026-01-01T00:00:00.000Z');
}

function makeCheck(overrides = {}) {
  return {
    id: 'check-1',
    client_id: 'client-1',
    wikidata_found: false,
    wikidata_qid: null,
    wikidata_submission_draft: null,
    gkp_detected: false,
    gkp_snapshot: null,
    wikipedia_notable: false,
    wikipedia_url: null,
    wikipedia_flag: 'not_notable',
    status_changed: false,
    previous_check_id: null,
    checked_at: makeDate(),
    created_at: makeDate(),
    ...overrides,
  };
}

const mockClient = {
  id: 'client-1',
  brand_name: 'Acme Corp',
  city: 'Mumbai',
  state: 'Maharashtra',
  website_url: 'https://acme.com',
  tenant_id: 'tenant-1',
  vertical: {
    name: 'Healthcare',
    wikidata_entity_type: 'Q4830453',
  },
};

describe('KnowledgeGraphService', () => {
  let service: KnowledgeGraphService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const prismaMock = {
      client: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      entityCheck: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      notification: {
        create: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KnowledgeGraphService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<KnowledgeGraphService>(KnowledgeGraphService);
    prisma = module.get(PrismaService);

    jest.clearAllMocks();
  });

  describe('runForClient', () => {
    beforeEach(() => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue(mockClient);
      (prisma.entityCheck.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.notification.create as jest.Mock).mockResolvedValue({});
    });

    function mockWikidataNotFound() {
      mockFetch.mockImplementation((url: string) => {
        if (String(url).includes('wikidata.org')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ results: { bindings: [] } }),
          });
        }
        if (String(url).includes('wikipedia.org')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ query: { pages: { '-1': { missing: '' } } } }),
          });
        }
        return Promise.reject(new Error('unexpected fetch'));
      });
    }

    function mockWikidataFound() {
      mockFetch.mockImplementation((url: string) => {
        if (String(url).includes('wikidata.org')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
              results: { bindings: [{ item: { value: 'http://www.wikidata.org/entity/Q12345' } }] },
            }),
          });
        }
        if (String(url).includes('wikipedia.org')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ query: { pages: { '-1': { missing: '' } } } }),
          });
        }
        return Promise.reject(new Error('unexpected fetch'));
      });
    }

    function mockGkpPage(detected: boolean) {
      const mockPage = {
        goto: jest.fn().mockResolvedValue(null),
        waitForTimeout: jest.fn().mockResolvedValue(null),
        locator: jest.fn().mockReturnValue({
          first: jest.fn().mockReturnValue({
            textContent: jest.fn().mockResolvedValue(detected ? 'Acme Corp' : null),
            getAttribute: jest.fn().mockResolvedValue(detected ? 'https://acme.com' : null),
          }),
        }),
        close: jest.fn().mockResolvedValue(null),
      };
      const mockContext = {
        newPage: jest.fn().mockResolvedValue(mockPage),
      };
      const mockBrowser = {
        newContext: jest.fn().mockResolvedValue(mockContext),
        close: jest.fn().mockResolvedValue(null),
      };
      (mockChromium.launch as jest.Mock).mockResolvedValue(mockBrowser);
      return mockPage;
    }

    it('throws NotFoundException when client not found', async () => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(service.runForClient('missing')).rejects.toThrow(NotFoundException);
    });

    it('creates entity check with wikidata not found and builds submission draft', async () => {
      mockWikidataNotFound();
      mockGkpPage(false);

      const savedCheck = makeCheck({ wikidata_submission_draft: { label: 'Acme Corp Mumbai' } });
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      const result = await service.runForClient('client-1');

      expect(prisma.entityCheck.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            wikidata_found: false,
            wikidata_submission_draft: expect.objectContaining({ label: 'Acme Corp Mumbai' }),
          }),
        }),
      );
      expect(result.wikidata_found).toBe(false);
    });

    it('creates entity check with wikidata found and no submission draft', async () => {
      mockWikidataFound();
      mockGkpPage(false);

      const savedCheck = makeCheck({ wikidata_found: true, wikidata_qid: 'Q12345' });
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      const result = await service.runForClient('client-1');

      expect(prisma.entityCheck.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            wikidata_found: true,
            wikidata_qid: 'Q12345',
            wikidata_submission_draft: undefined,
          }),
        }),
      );
      expect(result.wikidata_found).toBe(true);
    });

    it('creates notification when status changed from previous check', async () => {
      mockWikidataFound();
      mockGkpPage(false);

      const previousCheck = makeCheck({ wikidata_found: false });
      (prisma.entityCheck.findFirst as jest.Mock).mockResolvedValue(previousCheck);

      const savedCheck = makeCheck({ wikidata_found: true, status_changed: true });
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      await service.runForClient('client-1');

      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'entity_status_change',
            severity: NotificationSeverity.medium,
            client_id: 'client-1',
            tenant_id: 'tenant-1',
          }),
        }),
      );
    });

    it('does not create notification when status unchanged', async () => {
      mockWikidataNotFound();
      mockGkpPage(false);

      const previousCheck = makeCheck({ wikidata_found: false });
      (prisma.entityCheck.findFirst as jest.Mock).mockResolvedValue(previousCheck);

      const savedCheck = makeCheck({ status_changed: false });
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      await service.runForClient('client-1');

      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('handles failed checks gracefully via Promise.allSettled', async () => {
      // All external calls fail
      mockFetch.mockRejectedValue(new Error('network error'));
      (mockChromium.launch as jest.Mock).mockRejectedValue(new Error('playwright error'));

      const savedCheck = makeCheck();
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      // Should not throw — Promise.allSettled handles failures
      const result = await service.runForClient('client-1');

      expect(result).toBeDefined();
      expect(prisma.entityCheck.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            wikidata_found: false,
            gkp_detected: false,
            wikipedia_notable: false,
          }),
        }),
      );
    });

    it('detects Wikipedia notability when inlink count exceeds threshold', async () => {
      mockFetch.mockImplementation((url: string) => {
        const u = String(url);
        if (u.includes('wikidata.org')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ results: { bindings: [] } }),
          });
        }
        if (u.includes('prop=info')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
              query: { pages: { '1': { fullurl: 'https://en.wikipedia.org/wiki/Acme_Corp' } } },
            }),
          });
        }
        if (u.includes('prop=linkshere')) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
              query: { pages: { '1': { linkshere: [{}, {}, {}, {}, {}, {}] } } },
            }),
          });
        }
        return Promise.reject(new Error('unexpected fetch'));
      });
      mockGkpPage(false);

      const savedCheck = makeCheck({ wikipedia_notable: true, wikipedia_flag: 'threshold_met' });
      (prisma.entityCheck.create as jest.Mock).mockResolvedValue(savedCheck);

      await service.runForClient('client-1');

      expect(prisma.entityCheck.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            wikipedia_notable: true,
            wikipedia_flag: 'threshold_met',
          }),
        }),
      );
    });
  });

  describe('getLatestCheck', () => {
    it('returns null when no checks exist', async () => {
      (prisma.entityCheck.findFirst as jest.Mock).mockResolvedValue(null);
      const result = await service.getLatestCheck('client-1');
      expect(result).toBeNull();
    });

    it('returns the latest check as EntityCheckResponse', async () => {
      const check = makeCheck({ id: 'check-latest', wikidata_found: true });
      (prisma.entityCheck.findFirst as jest.Mock).mockResolvedValue(check);

      const result = await service.getLatestCheck('client-1');

      expect(result).not.toBeNull();
      expect(result!.id).toBe('check-latest');
      expect(result!.wikidata_found).toBe(true);
      expect(typeof result!.checked_at).toBe('string');
    });
  });

  describe('getCheckHistory', () => {
    it('returns up to 12 checks in descending order', async () => {
      const checks = Array.from({ length: 3 }, (_, i) => makeCheck({ id: `check-${i}` }));
      (prisma.entityCheck.findMany as jest.Mock).mockResolvedValue(checks);

      const result = await service.getCheckHistory('client-1');

      expect(prisma.entityCheck.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 12, orderBy: { checked_at: 'desc' } }),
      );
      expect(result).toHaveLength(3);
    });

    it('returns empty array when no history', async () => {
      (prisma.entityCheck.findMany as jest.Mock).mockResolvedValue([]);
      const result = await service.getCheckHistory('client-1');
      expect(result).toEqual([]);
    });
  });

  describe('runScheduled', () => {
    it('iterates all active clients and calls runForClient', async () => {
      const clients = [
        { id: 'c1', brand_name: 'Brand A' },
        { id: 'c2', brand_name: 'Brand B' },
      ];
      (prisma.client.findMany as jest.Mock).mockResolvedValue(clients);

      const runSpy = jest
        .spyOn(service, 'runForClient')
        .mockResolvedValue({} as any);

      await service.runScheduled();

      expect(runSpy).toHaveBeenCalledTimes(2);
      expect(runSpy).toHaveBeenCalledWith('c1');
      expect(runSpy).toHaveBeenCalledWith('c2');
    });

    it('logs error but continues when runForClient fails for one client', async () => {
      (prisma.client.findMany as jest.Mock).mockResolvedValue([
        { id: 'c1', brand_name: 'OK' },
        { id: 'c2', brand_name: 'Fail' },
      ]);

      const runSpy = jest
        .spyOn(service, 'runForClient')
        .mockResolvedValueOnce({} as any)
        .mockRejectedValueOnce(new Error('failure'));

      await expect(service.runScheduled()).resolves.not.toThrow();
      expect(runSpy).toHaveBeenCalledTimes(2);
    });
  });
});
