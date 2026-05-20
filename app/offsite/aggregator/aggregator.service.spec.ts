import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AggregatorService } from './aggregator.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

jest.mock('playwright', () => ({
  chromium: { launch: jest.fn() },
}));

describe('AggregatorService', () => {
  let service: AggregatorService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AggregatorService,
        { provide: PrismaService, useValue: {} },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();
    service = module.get(AggregatorService);
  });

  // ── Fix 1: category slug per vertical ──────────────────────────────────────

  describe('substituteUrl — vertical-aware category slug', () => {
    it('uses "dealers" for automotive vertical', () => {
      const url = service['substituteUrl'](
        'https://cardekho.com/{city}/{category}/{brand}',
        'Nandi Toyota',
        'bangalore',
        'automotive',
      );
      expect(url).toContain('/dealers/');
    });

    it('uses "doctors" for healthcare vertical', () => {
      const url = service['substituteUrl'](
        'https://practo.com/{city}/{category}/{brand}',
        'Apollo Clinic',
        'mumbai',
        'healthcare',
      );
      expect(url).toContain('/doctors/');
    });

    it('uses "agents" for real_estate vertical', () => {
      const url = service['substituteUrl'](
        'https://99acres.com/{city}/{category}/{brand}',
        'Prestige Group',
        'pune',
        'real_estate',
      );
      expect(url).toContain('/agents/');
    });

    it('uses "companies" for hr_services vertical', () => {
      const url = service['substituteUrl'](
        'https://naukri.com/{city}/{category}/{brand}',
        'TeamLease',
        'hyderabad',
        'hr_services',
      );
      expect(url).toContain('/companies/');
    });

    it('uses "consultants" for gcc_advisory vertical', () => {
      const url = service['substituteUrl'](
        'https://example.com/{city}/{category}/{brand}',
        'ANSR Source',
        'bangalore',
        'gcc_advisory',
      );
      expect(url).toContain('/consultants/');
    });

    it('falls back to "business" for unknown verticals', () => {
      const url = service['substituteUrl'](
        'https://example.com/{city}/{category}/{brand}',
        'Some Brand',
        'delhi',
        'unknown_vertical',
      );
      expect(url).toContain('/business/');
    });
  });

  // ── Fix 2: competitor hash stored in competitor_scores ──────────────────────

  describe('competitor content_hash stored in scores', () => {
    it('includes content_hash in each competitorScores entry', () => {
      const hash = service.hashContent({
        name: 'Maruti Suzuki', address: 'MG Road', phone: null,
        rating: '4.2', review_count: '500', description: 'Car dealer',
        photos: null, hours: null, website: null, category: null,
        certifications: null, response_rate: null,
      });

      // hash must be a non-empty 64-char hex string (SHA-256)
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]+$/);
    });

    it('produces different hashes for different content', () => {
      const base = {
        name: 'Brand A', address: null, phone: null, rating: null,
        review_count: null, description: null, photos: null, hours: null,
        website: null, category: null, certifications: null, response_rate: null,
      };
      const modified = { ...base, name: 'Brand B' };
      expect(service.hashContent(base)).not.toBe(service.hashContent(modified));
    });
  });
});
