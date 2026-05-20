import { Test } from '@nestjs/testing';
import { ReviewsService } from './reviews.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('playwright', () => ({
  chromium: { launch: jest.fn() },
}));

describe('ReviewsService', () => {
  let service: ReviewsService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: PrismaService, useValue: {} },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();
    service = module.get(ReviewsService);
  });

  // ── Fix 3: response_rate computed from DB ───────────────────────────────────

  describe('computeResponseRate', () => {
    it('returns 100 when all reviews are answered', () => {
      const rate = service['computeResponseRate'](10, 10);
      expect(rate).toBe(100);
    });

    it('returns 50 when half are answered', () => {
      const rate = service['computeResponseRate'](5, 10);
      expect(rate).toBe(50);
    });

    it('returns 0 when none are answered', () => {
      const rate = service['computeResponseRate'](0, 10);
      expect(rate).toBe(0);
    });

    it('returns null when total is 0 (no reviews yet)', () => {
      const rate = service['computeResponseRate'](0, 0);
      expect(rate).toBeNull();
    });

    it('rounds to one decimal place', () => {
      const rate = service['computeResponseRate'](1, 3);
      expect(rate).toBe(33.3);
    });
  });
});
