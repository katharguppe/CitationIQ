import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { BullModule } from '@nestjs/bull';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminControlsService } from './admin-controls.service';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { VerticalsModule } from '../verticals/verticals.module';
import { PromptsModule } from '../prompts/prompts.module';
import { PromptEngineModule } from '../prompt-engine/prompt-engine.module';
import { WeeklyBriefModule } from '../weekly-brief/weekly-brief.module';
import { BillingModule } from '../billing/billing.module';
import { PROMPT_RUNS_QUEUE } from '../prompt-engine/prompt-engine.constants';

@Module({
  imports: [
    PrismaModule,
    VerticalsModule,
    PromptsModule,
    PromptEngineModule,
    WeeklyBriefModule,
    BillingModule,
    BullModule.registerQueue({ name: PROMPT_RUNS_QUEUE }),
    JwtModule.register({
      privateKey: Buffer.from(process.env['JWT_PRIVATE_KEY'] ?? '', 'base64').toString(),
      signOptions: { algorithm: 'RS256' },
    }),
  ],
  controllers: [AdminController],
  providers: [
    AdminService,
    AdminControlsService,
    SuperAdminGuard,
    {
      provide: 'ADMIN_REDIS',
      useFactory: () => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const Redis = require('ioredis');
        return new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
      },
    },
  ],
})
export class AdminModule {}
