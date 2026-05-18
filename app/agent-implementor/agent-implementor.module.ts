import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { PrismaModule } from '../prisma/prisma.module';
import { ContentAgentModule } from '../content-agent/content-agent.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AgentImplementorController } from './agent-implementor.controller';
import { AgentImplementorService } from './agent-implementor.service';
import { AgentImplementorProcessor } from './agent-implementor.processor';
import { AGENT_TASKS_QUEUE } from './agent-implementor.constants';

@Module({
  imports: [
    BullModule.registerQueue({ name: AGENT_TASKS_QUEUE }),
    PrismaModule,
    ContentAgentModule,
    NotificationsModule,
  ],
  controllers: [AgentImplementorController],
  providers: [AgentImplementorService, AgentImplementorProcessor],
})
export class AgentImplementorModule {}
