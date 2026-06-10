import { Test, TestingModule } from '@nestjs/testing';
import { RateLimiterService } from '../rate-limiter.service';
import { NotificationSeverity, NotificationType } from '../notifications.types';

describe('RateLimiterService', () => {
  let service: RateLimiterService;
  let store: Map<string, { value: string; expiresAt: number }>;

  beforeEach(async () => {
    store = new Map();

    const redisMock = {
      set: jest.fn(async (key: string, value: string, _ex: string, ttl: number) => {
        store.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
        return 'OK';
      }),
      get: jest.fn(async (key: string) => {
        const entry = store.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) { store.delete(key); return null; }
        return entry.value;
      }),
      ttl: jest.fn(async (key: string) => {
        const entry = store.get(key);
        if (!entry) return -2;
        const remaining = Math.ceil((entry.expiresAt - Date.now()) / 1000);
        return remaining > 0 ? remaining : -2;
      }),
      flushdb: jest.fn(async () => { store.clear(); return 'OK'; }),
      quit: jest.fn(async () => 'OK'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RateLimiterService,
        { provide: 'REDIS_CLIENT', useValue: redisMock },
      ],
    }).compile();

    service = module.get<RateLimiterService>(RateLimiterService);
  });

  afterEach(() => store.clear());

  describe('canSend', () => {
    it('should allow first event', async () => {
      const result = await service.canSend('client-1', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);
      expect(result.allowed).toBe(true);
      expect(result.secondsUntilNext).toBeUndefined();
    });

    it('should block duplicate within 4 hours', async () => {
      await service.canSend('client-1', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);
      const result = await service.canSend('client-1', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);

      expect(result.allowed).toBe(false);
      expect(result.secondsUntilNext).toBeDefined();
      expect(result.secondsUntilNext).toBeGreaterThan(0);
      expect(result.secondsUntilNext).toBeLessThanOrEqual(14400);
    });

    it('should allow different type within 4 hours', async () => {
      await service.canSend('client-1', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);
      const result = await service.canSend('client-1', NotificationType.COMPETITOR_SPIKE, NotificationSeverity.HIGH);

      expect(result.allowed).toBe(true);
    });

    it('should allow same type different client', async () => {
      await service.canSend('client-1', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);
      const result = await service.canSend('client-2', NotificationType.CITATION_DROP, NotificationSeverity.HIGH);

      expect(result.allowed).toBe(true);
    });

    it('should always allow Critical severity', async () => {
      await service.canSend('client-1', NotificationType.PAYMENT_FAILED, NotificationSeverity.CRITICAL);
      const result = await service.canSend('client-1', NotificationType.PAYMENT_FAILED, NotificationSeverity.CRITICAL);
      const result2 = await service.canSend('client-1', NotificationType.PAYMENT_FAILED, NotificationSeverity.CRITICAL);

      expect(result.allowed).toBe(true);
      expect(result2.allowed).toBe(true);
    });
  });
});
