import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import * as dotenv from 'dotenv';
import { getBaselineCompetitorsForVertical } from '../app/competitors/seed/competitors.seed';
dotenv.config({ override: true });

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

async function main() {
  const superAdmin = await prisma.user.findFirst({
    where: { role: 'super_admin' },
    select: { tenant_id: true },
  });
  if (!superAdmin) throw new Error('No super_admin user found');

  const verticals = await prisma.vertical.findMany({
    where: { is_active: true },
    select: { id: true, slug: true },
  });

  for (const vertical of verticals) {
    const existing = await prisma.competitor.count({
      where: { vertical_id: vertical.id, is_active: true },
    });

    if (existing >= 10) {
      console.log(`[SKIP] ${vertical.slug} already has ${existing} competitors`);
      continue;
    }

    const baseline = getBaselineCompetitorsForVertical(vertical.slug);
    if (baseline.length === 0) {
      console.log(`[SKIP] ${vertical.slug} — no baseline data`);
      continue;
    }

    let created = 0;
    for (const competitor of baseline) {
      try {
        await prisma.competitor.create({
          data: {
            tenant_id: superAdmin.tenant_id,
            vertical_id: vertical.id,
            name: competitor.name,
            aliases: competitor.aliases,
            website_url: competitor.websiteUrl ?? null,
            is_active: true,
          },
        });
        created++;
      } catch (e) {
        console.warn(`  [WARN] ${competitor.name}: ${(e as Error).message}`);
      }
    }
    console.log(`[DONE] ${vertical.slug}: seeded ${created}/${baseline.length} competitors`);
  }
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
