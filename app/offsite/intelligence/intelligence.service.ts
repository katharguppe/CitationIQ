import { Injectable, Logger } from '@nestjs/common';

export interface BrandIntelligence {
  brand:           string;
  google_maps:     { rating: number | null; review_count: number | null; address: string | null; } | null;
  news_last30days: { count: number; headlines: string[]; publications: string[]; };
}

@Injectable()
export class IntelligenceService {
  private readonly logger = new Logger(IntelligenceService.name);
  private readonly serperKey = process.env['SERPER_API_KEY'] ?? '';

  async gatherForBrand(brand: string, city = 'Bangalore'): Promise<BrandIntelligence> {
    this.logger.log(`Gathering intelligence for: ${brand}`);

    const [maps, news] = await Promise.allSettled([
      this.fetchGoogleMaps(brand, city),
      this.fetchGoogleNews(brand),
    ]);

    return {
      brand,
      google_maps:     maps.status === 'fulfilled' ? maps.value : null,
      news_last30days: news.status === 'fulfilled' ? news.value : { count: 0, headlines: [], publications: [] },
    };
  }

  // ── Google Maps via Serper ───────────────────────────────────────────────────

  private async fetchGoogleMaps(brand: string, city: string): Promise<{ rating: number | null; review_count: number | null; address: string | null }> {
    try {
      const res = await fetch('https://google.serper.dev/places', {
        method: 'POST',
        headers: { 'X-API-KEY': this.serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: `${brand} ${city}`, gl: 'in', hl: 'en' }),
      });
      if (!res.ok) throw new Error(`Serper places error: ${res.status}`);
      const data = await res.json() as { places?: { title: string; rating?: number; ratingCount?: number; address?: string }[] };
      const place = data.places?.find(p => p.title.toLowerCase().includes(brand.toLowerCase().split(' ')[0].toLowerCase())) ?? data.places?.[0];
      if (!place) return { rating: null, review_count: null, address: null };
      this.logger.log(`Google Maps [${brand}]: rating=${place.rating ?? null} reviews=${place.ratingCount ?? null}`);
      return { rating: place.rating ?? null, review_count: place.ratingCount ?? null, address: place.address ?? null };
    } catch (err) {
      this.logger.warn(`Google Maps fetch failed for ${brand}: ${(err as Error).message}`);
      return { rating: null, review_count: null, address: null };
    }
  }

  // ── Google News via Serper ───────────────────────────────────────────────────

  private async fetchGoogleNews(brand: string): Promise<{ count: number; headlines: string[]; publications: string[] }> {
    try {
      const res = await fetch('https://google.serper.dev/news', {
        method: 'POST',
        headers: { 'X-API-KEY': this.serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: `"${brand}"`, gl: 'in', hl: 'en', tbs: 'qdr:m' }),
      });
      if (!res.ok) throw new Error(`Serper news error: ${res.status}`);
      const data = await res.json() as { news?: { title: string; source: string }[] };
      const articles  = data.news ?? [];
      const headlines = articles.map(a => a.title).slice(0, 10);
      const pubs      = [...new Set(articles.map(a => a.source))].slice(0, 10);
      this.logger.log(`Google News [${brand}]: ${headlines.length} articles, pubs: ${pubs.slice(0, 3).join(', ')}`);
      return { count: headlines.length, headlines, publications: pubs };
    } catch (err) {
      this.logger.warn(`Google News fetch failed for ${brand}: ${(err as Error).message}`);
      return { count: 0, headlines: [], publications: [] };
    }
  }
}
