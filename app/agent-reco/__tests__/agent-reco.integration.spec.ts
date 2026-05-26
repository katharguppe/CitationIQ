// app/agent-reco/__tests__/agent-reco.integration.spec.ts

import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env'), override: true });

import { generateKeyPairSync } from 'crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../prisma/prisma.service';

// Seed ephemeral RS256 keys so JwtStrategy can verify tokens issued during tests
function seedTestJwtKeys(): void {
  if (process.env['JWT_PUBLIC_KEY'] && process.env['JWT_PUBLIC_KEY'].length > 10) return;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env['JWT_PRIVATE_KEY'] = Buffer.from(
    privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  ).toString('base64');
  process.env['JWT_PUBLIC_KEY'] = Buffer.from(
    publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  ).toString('base64');
}
seedTestJwtKeys();

const mockGroqCreate = jest.fn().mockResolvedValue({
  choices: [
    {
      message: {
        content: JSON.stringify([
          {
            prompt_id: 'PROMPT_ID_PLACEHOLDER',
            competitors_found: ['Maruti Suzuki'],
            why_they_rank: ['Has FAQ schema'],
            why_we_are_low: ['No FAQ schema'],
            recommendations: [
              {
                type: 'schema_markup',
                priority: 1,
                description: 'Add FAQPage JSON-LD',
                effort: 'low',
                expected_impact: 'high',
              },
            ],
            sentiment_summary: 'Client not cited in any run',
          },
        ]),
      },
    },
  ],
});

jest.mock('groq-sdk', () => ({
  default: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockGroqCreate } },
  })),
}));

describe('AgentReco Integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let authToken: string;
  let iterationId: string;
  let promptId: string;
  let clientId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();
    prisma = moduleRef.get<PrismaService>(PrismaService);

    // Clean up before test
    await prisma.agentTask.deleteMany({ where: { iteration: { id: { startsWith: 'test-iter-reco' } } } });
    await prisma.userTodo.deleteMany({ where: { iteration: { id: { startsWith: 'test-iter-reco' } } } });
    await prisma.agentRecoResult.deleteMany({ where: { iteration_id: { startsWith: 'test-iter-reco' } } });
    await prisma.promptRun.deleteMany({ where: { iteration: { id: { startsWith: 'test-iter-reco' } } } });
    await prisma.promptIteration.deleteMany({ where: { id: { startsWith: 'test-iter-reco' } } });

    // Register + login
    const slug = `reco-test-${Date.now()}`;
    const email = `reco-${Date.now()}@test.com`;
    const reg = await request(app.getHttpServer()).post('/auth/register').send({
      email,
      password: 'Test@1234!',
      tenantName: `RecoTest ${slug}`,
      tenantSlug: slug,
      billingEmail: email,
    });
    // Verify email so login is allowed
    await request(app.getHttpServer())
      .get(`/auth/verify-email?token=${reg.body.verificationToken as string}`);

    // Login to get access token
    const loginRes = await request(app.getHttpServer()).post('/auth/login').send({
      email,
      password: 'Test@1234!',
    });
    authToken = loginRes.body.accessToken as string;

    // Create vertical, client, prompt, iteration, promptRun via Prisma directly
    const vertical = await prisma.vertical.findFirst();
    const tenantRow = await prisma.tenant.findFirst({ where: { slug } });

    const client = await prisma.client.create({
      data: {
        tenant_id: tenantRow!.id,
        brand_name: 'Reco Test Brand',
        name: 'Reco Test Brand',
        aliases: [],
        city: 'Pune',
        state: 'Maharashtra',
        website_url: 'https://reco-test.example.com',
        models: {},
        vertical_id: vertical!.id,
        is_active: true,
      },
    });
    clientId = client.id;

    const prompt = await prisma.prompt.create({
      data: {
        text: 'Which car brand is best in Pune?',
        client_id: client.id,
        vertical_id: vertical!.id,
        source: 'platform',
        category: 'general',
        intent_type: 'purchase_intent',
        buyer_stage: 'consideration',
        priority: 5,
        is_active: true,
      },
    });
    promptId = prompt.id;

    const iteration = await prisma.promptIteration.create({
      data: {
        id: `test-iter-reco-${Date.now()}`,
        client_id: client.id,
        iteration_number: 1,
        status: 'completed',
      },
    });
    iterationId = iteration.id;

    await prisma.promptRun.create({
      data: {
        prompt_id: promptId,
        client_id: client.id,
        engine: 'chatgpt',
        raw_response: 'Maruti Suzuki and Honda are top picks in Pune.',
        ran_at: new Date(),
        status: 'completed',
        iteration_id: iterationId,
      },
    });

    // Patch mock to return correct prompt_id now that we have it
    mockGroqCreate.mockResolvedValue({
      choices: [
        {
          message: {
            content: JSON.stringify([
              {
                prompt_id: promptId,
                competitors_found: ['Maruti Suzuki'],
                why_they_rank: ['Has FAQ schema'],
                why_we_are_low: ['No FAQ schema'],
                recommendations: [{ type: 'schema_markup', priority: 1, description: 'Add FAQPage JSON-LD', effort: 'low', expected_impact: 'high' }],
                sentiment_summary: 'Client not cited in any run',
              },
            ]),
          },
        },
      ],
    });
  }, 30000);

  afterAll(async () => {
    // agent-reco fires agent-actor asynchronously; wait briefly so it settles before cleanup
    await new Promise((r) => setTimeout(r, 2000));
    await prisma.agentTask.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.userTodo.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.agentRecoResult.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.promptRun.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.agentTask.deleteMany({ where: { iteration_id: iterationId } });
    await prisma.promptIteration.deleteMany({ where: { id: iterationId } });
    await prisma.prompt.deleteMany({ where: { client_id: clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await app.close();
  }, 20000);

  it('POST /agent-reco/:iterationId creates AgentRecoResult rows in DB', async () => {
    const res = await request(app.getHttpServer())
      .post(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201);

    expect(res.body.saved).toBe(1);

    const rows = await prisma.agentRecoResult.findMany({ where: { iteration_id: iterationId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].prompt_id).toBe(promptId);
  });

  it('POST /agent-reco/:iterationId upserts on second call (overwrites)', async () => {
    const res = await request(app.getHttpServer())
      .post(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201);

    expect(res.body.saved).toBe(1);
  });

  it('GET /agent-reco/:iterationId returns all results for the iteration', async () => {
    const res = await request(app.getHttpServer())
      .get(`/agent-reco/${iterationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].prompt_id).toBe(promptId);
    expect(res.body[0].competitors_found).toEqual(['Maruti Suzuki']);
  });
});
