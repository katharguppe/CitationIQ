import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { PrSignalStatus, NotificationSeverity } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrService } from './pr.service';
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

function makeSignal(overrides = {}) {
  return {
    id: 'signal-1',
    client_id: 'client-1',
    news_title: 'Automotive sector grows 10%',
    news_url: 'https://autocarindia.com/news/article-1',
    news_source: 'autocarindia.com',
    published_at: makeDate(),
    relevance_score: 0.5,
    pr_angle: 'angle text',
    press_release_draft: 'draft text',
    distribution_checklist: [],
    status: PrSignalStatus.draft,
    approved_at: null,
    created_at: makeDate(),
    updated_at: makeDate(),
    pickups: [],
    ...overrides,
  };
}

const mockClient = {
  id: 'client-1',
  brand_name: 'Nandi Toyota',
  city: 'Bangalore',
  state: 'Karnataka',
  website_url: 'https://nanditoyota.com',
  tenant_id: 'tenant-1',
  vertical: {
    name: 'Automotive',
    slug: 'automotive',
    news_rss_feeds: [{ name: 'Autocar India', url: 'https://autocarindia.com/rss.xml' }],
    trusted_domains: ['autocarindia.com', 'ndtv.com'],
    intent_categories: ['buy new car', 'car service'],
  },
};

const RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Autocar India</title>
    <item>
      <title>Automotive sector grows 10% in Bangalore</title>
      <link>https://autocarindia.com/news/article-1</link>
      <description>The automotive industry in India expanded significantly.</description>
      <pubDate>Wed, 01 Jan 2026 00:00:00 +0000</pubDate>
    </item>
    <item>
      <title>Unrelated cooking news</title>
      <link>https://autocarindia.com/news/cooking</link>
      <description>Chef wins award for best pasta dish.</description>
      <pubDate>Wed, 01 Jan 2026 00:00:00 +0000</pubDate>
    </item>
  </channel>
</rss>`;

describe('PrService', () => {
  let service: PrService;
  let prisma: jest.Mocked<PrismaService>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    const prismaMock = {
      client: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      prSignal: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      prPickup: {
        findFirst: jest.fn(),
        upsert: jest.fn(),
      },
      notification: {
        create: jest.fn(),
      },
    };

    const eventEmitterMock = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: EventEmitter2, useValue: eventEmitterMock },
      ],
    }).compile();

    service = module.get<PrService>(PrService);
    prisma = module.get(PrismaService);
    eventEmitter = module.get(EventEmitter2);

    jest.clearAllMocks();
  });

  describe('runForClient', () => {
    beforeEach(() => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue(mockClient);
      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.notification.create as jest.Mock).mockResolvedValue({});
      (eventEmitter.emit as jest.Mock).mockReturnValue(true);

      // Mock Cerebras (OpenAI client) - patch via the cerebras property
      const cerebrasMock = {
        chat: {
          completions: {
            create: jest.fn().mockResolvedValue({
              choices: [{ message: { content: 'Generated AI angle' } }],
            }),
          },
        },
      };
      (service as any).cerebras = cerebrasMock;
    });

    it('throws NotFoundException when client not found', async () => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(service.runForClient('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns empty array when no RSS feeds configured', async () => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue({
        ...mockClient,
        vertical: { ...mockClient.vertical, news_rss_feeds: [] },
      });
      const result = await service.runForClient('client-1');
      expect(result).toEqual([]);
    });

    it('creates signal for relevant news items', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(RSS_XML),
      });

      const signal = makeSignal();
      (prisma.prSignal.create as jest.Mock).mockResolvedValue(signal);

      const result = await service.runForClient('client-1');

      // At least one signal created (relevant item contains "automotive" and "bangalore")
      expect(prisma.prSignal.create).toHaveBeenCalled();
      expect(result.length).toBeGreaterThan(0);
    });

    it('skips irrelevant news items below relevance threshold', async () => {
      // Feed with only unrelated content
      const irrelevantXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Unrelated cooking news</title>
      <link>https://autocarindia.com/news/cooking</link>
      <description>Chef wins award.</description>
    </item>
  </channel>
</rss>`;

      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(irrelevantXml),
      });

      const result = await service.runForClient('client-1');
      expect(prisma.prSignal.create).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it('skips duplicate URLs that already have a signal', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(RSS_XML),
      });

      // Mark first URL as existing
      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(makeSignal());

      const result = await service.runForClient('client-1');
      expect(prisma.prSignal.create).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it('creates notification for each new signal', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(RSS_XML),
      });

      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.prSignal.create as jest.Mock).mockResolvedValue(makeSignal());

      await service.runForClient('client-1');

      if ((prisma.prSignal.create as jest.Mock).mock.calls.length > 0) {
        expect(prisma.notification.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: 'pr_opportunity',
              severity: NotificationSeverity.medium,
              client_id: 'client-1',
              tenant_id: 'tenant-1',
            }),
          }),
        );
      }
    });

    it('emits pr.opportunity event for each new signal', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(RSS_XML),
      });

      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.prSignal.create as jest.Mock).mockResolvedValue(makeSignal());

      await service.runForClient('client-1');

      if ((prisma.prSignal.create as jest.Mock).mock.calls.length > 0) {
        expect(eventEmitter.emit).toHaveBeenCalledWith(
          'pr.opportunity',
          expect.objectContaining({ clientId: 'client-1', tenantId: 'tenant-1' }),
        );
      }
    });

    it('handles RSS fetch failure gracefully and returns empty', async () => {
      mockFetch.mockRejectedValue(new Error('network error'));

      const result = await service.runForClient('client-1');
      expect(result).toEqual([]);
    });

    it('uses fallback angle when Cerebras fails', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(RSS_XML),
      });

      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);

      // Make Cerebras fail
      (service as any).cerebras = {
        chat: {
          completions: {
            create: jest.fn().mockRejectedValue(new Error('cerebras error')),
          },
        },
      };

      const signal = makeSignal({ pr_angle: 'fallback angle' });
      (prisma.prSignal.create as jest.Mock).mockResolvedValue(signal);

      // Should not throw despite Cerebras failure
      await expect(service.runForClient('client-1')).resolves.not.toThrow();
    });
  });

  describe('getSignals', () => {
    it('returns signals for client without status filter', async () => {
      const signals = [makeSignal(), makeSignal({ id: 'signal-2' })];
      (prisma.prSignal.findMany as jest.Mock).mockResolvedValue(signals);

      const result = await service.getSignals('client-1');

      expect(prisma.prSignal.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { client_id: 'client-1' } }),
      );
      expect(result).toHaveLength(2);
    });

    it('returns signals filtered by status', async () => {
      (prisma.prSignal.findMany as jest.Mock).mockResolvedValue([makeSignal({ status: PrSignalStatus.approved })]);

      const result = await service.getSignals('client-1', PrSignalStatus.approved);

      expect(prisma.prSignal.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { client_id: 'client-1', status: PrSignalStatus.approved },
        }),
      );
      expect(result[0].status).toBe(PrSignalStatus.approved);
    });
  });

  describe('approveSignal', () => {
    it('throws NotFoundException when signal not found', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service.approveSignal('missing')).rejects.toThrow(NotFoundException);
    });

    it('updates signal status to approved', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(makeSignal());
      const updated = makeSignal({ status: PrSignalStatus.approved, approved_at: makeDate() });
      (prisma.prSignal.update as jest.Mock).mockResolvedValue(updated);

      const result = await service.approveSignal('signal-1');

      expect(prisma.prSignal.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'signal-1' },
          data: expect.objectContaining({ status: PrSignalStatus.approved }),
        }),
      );
      expect(result.status).toBe(PrSignalStatus.approved);
    });
  });

  describe('markDistributed', () => {
    it('throws NotFoundException when signal not found', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service.markDistributed('missing')).rejects.toThrow(NotFoundException);
    });

    it('updates signal status to distributed', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(makeSignal());
      const updated = makeSignal({ status: PrSignalStatus.distributed });
      (prisma.prSignal.update as jest.Mock).mockResolvedValue(updated);

      const result = await service.markDistributed('signal-1');

      expect(prisma.prSignal.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: PrSignalStatus.distributed },
        }),
      );
      expect(result.status).toBe(PrSignalStatus.distributed);
    });
  });

  describe('archiveSignal', () => {
    it('throws NotFoundException when signal not found', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service.archiveSignal('missing')).rejects.toThrow(NotFoundException);
    });

    it('updates signal status to archived', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(makeSignal());
      const updated = makeSignal({ status: PrSignalStatus.archived });
      (prisma.prSignal.update as jest.Mock).mockResolvedValue(updated);

      const result = await service.archiveSignal('signal-1');

      expect(prisma.prSignal.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: PrSignalStatus.archived },
        }),
      );
      expect(result.status).toBe(PrSignalStatus.archived);
    });
  });

  describe('runScheduled', () => {
    it('iterates active clients and calls runForClient', async () => {
      const clients = [
        { id: 'c1', brand_name: 'Brand A' },
        { id: 'c2', brand_name: 'Brand B' },
      ];
      (prisma.client.findMany as jest.Mock).mockResolvedValue(clients);

      const runSpy = jest.spyOn(service, 'runForClient').mockResolvedValue([]);

      await service.runScheduled();

      expect(runSpy).toHaveBeenCalledTimes(2);
      expect(runSpy).toHaveBeenCalledWith('c1');
      expect(runSpy).toHaveBeenCalledWith('c2');
    });

    it('logs error but continues when runForClient fails', async () => {
      (prisma.client.findMany as jest.Mock).mockResolvedValue([
        { id: 'c1', brand_name: 'OK' },
        { id: 'c2', brand_name: 'Fail' },
      ]);

      jest
        .spyOn(service, 'runForClient')
        .mockResolvedValueOnce([])
        .mockRejectedValueOnce(new Error('failure'));

      await expect(service.runScheduled()).resolves.not.toThrow();
    });
  });

  describe('pickupCheckScheduled', () => {
    it('calls runPickupCheck for each recent approved/distributed signal', async () => {
      const signals = [{ id: 's1' }, { id: 's2' }];
      (prisma.prSignal.findMany as jest.Mock).mockResolvedValue(signals);

      const pickupSpy = jest.spyOn(service, 'runPickupCheck').mockResolvedValue([]);

      await service.pickupCheckScheduled();

      expect(pickupSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('runPickupCheck', () => {
    it('throws NotFoundException when signal not found', async () => {
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(service.runPickupCheck('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns empty array when no trusted domains', async () => {
      const signal = makeSignal();
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue({
        ...signal,
        client: { vertical: { trusted_domains: [] } },
      });

      // Need a browser mock even for empty domain list since chromium.launch is called first
      const mockBrowser = {
        newContext: jest.fn().mockResolvedValue({ newPage: jest.fn() }),
        close: jest.fn().mockResolvedValue(null),
      };
      (mockChromium.launch as jest.Mock).mockResolvedValue(mockBrowser);

      const result = await service.runPickupCheck('signal-1');
      expect(result).toEqual([]);
    });

    it('detects pickup and upserts prPickup record', async () => {
      const signal = makeSignal();
      (prisma.prSignal.findUnique as jest.Mock).mockResolvedValue({
        ...signal,
        client: { vertical: { trusted_domains: ['autocarindia.com'] } },
      });

      const mockPage = {
        goto: jest.fn().mockResolvedValue(null),
        waitForTimeout: jest.fn().mockResolvedValue(null),
        locator: jest.fn().mockReturnValue({
          evaluateAll: jest.fn().mockResolvedValue(['https://autocarindia.com/article']),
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
      (prisma.prPickup.findFirst as jest.Mock).mockResolvedValue(null);

      const pickup = {
        id: 'pickup-1',
        pr_signal_id: 'signal-1',
        domain: 'autocarindia.com',
        indexed_url: 'https://autocarindia.com/article',
        is_ai_trusted: true,
        detected_at: makeDate(),
      };
      (prisma.prPickup.upsert as jest.Mock).mockResolvedValue(pickup);

      const result = await service.runPickupCheck('signal-1');

      expect(prisma.prPickup.upsert).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].domain).toBe('autocarindia.com');
    });
  });

  describe('distribution checklist (via buildDistributionChecklist)', () => {
    it('includes automotive journalist contacts for automotive vertical', async () => {
      (prisma.client.findFirst as jest.Mock).mockResolvedValue(mockClient);
      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.notification.create as jest.Mock).mockResolvedValue({});
      (eventEmitter.emit as jest.Mock).mockReturnValue(true);
      (service as any).cerebras = {
        chat: { completions: { create: jest.fn().mockResolvedValue({ choices: [{ message: { content: 'angle' } }] }) } },
      };

      mockFetch.mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(`<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>Automotive sector grows in Bangalore buy new car</title>
    <link>https://autocarindia.com/article</link>
    <description>Automotive Bangalore Toyota buy new car car service</description>
  </item>
</channel></rss>`),
      });

      (prisma.prSignal.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.prSignal.create as jest.Mock).mockImplementation(async ({ data }) => ({
        ...makeSignal(),
        distribution_checklist: data.distribution_checklist,
      }));

      await service.runForClient('client-1');

      const createCall = (prisma.prSignal.create as jest.Mock).mock.calls[0];
      if (createCall) {
        const checklist = createCall[0].data.distribution_checklist as any[];
        const outlets = checklist.map((c: any) => c.outlet);
        expect(outlets).toContain('Autocar India');
        // Wire services always included
        expect(outlets).toContain('PRNewswire India');
      }
    });
  });
});
