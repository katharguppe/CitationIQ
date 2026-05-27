// app/prompts/embedding.service.ts
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EmbeddingService implements OnModuleInit {
  private readonly logger = new Logger(EmbeddingService.name);
  private extractor: ((texts: string[], opts: object) => Promise<{ data: Float32Array }[]>) | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      const { pipeline } = await import('@xenova/transformers') as {
        pipeline: (task: string, model: string) => Promise<(texts: string[], opts: object) => Promise<{ data: Float32Array }[]>>;
      };
      this.extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
      this.logger.log('Embedding model loaded');
      await this.backfillMissing();
    } catch (err) {
      this.logger.warn(`Embedding model failed to load: ${String(err)} — semantic search disabled`);
    }
  }

  async embed(text: string): Promise<number[] | null> {
    if (!this.extractor) return null;
    try {
      const output = await this.extractor([text], { pooling: 'mean', normalize: true });
      return Array.from(output[0].data);
    } catch {
      return null;
    }
  }

  async backfillMissing(): Promise<void> {
    const prompts = await this.prisma.$queryRaw<{ id: string; text: string }[]>`
      SELECT id, text FROM prompts WHERE embedding IS NULL AND is_active = true LIMIT 200
    `;
    this.logger.log(`Backfilling embeddings for ${prompts.length} prompts`);
    for (const p of prompts) {
      const vec = await this.embed(p.text);
      if (vec) {
        await this.prisma.$executeRaw`
          UPDATE prompts SET embedding = ${`[${vec.join(',')}]`}::vector WHERE id = ${p.id}
        `;
      }
    }
    this.logger.log('Backfill complete');
  }
}
