import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentActorController } from './agent-actor.controller';
import { AgentActorService } from './agent-actor.service';

@Module({
  imports:     [PrismaModule],
  controllers: [AgentActorController],
  providers:   [AgentActorService],
  exports:     [AgentActorService],
})
export class AgentActorModule {}
