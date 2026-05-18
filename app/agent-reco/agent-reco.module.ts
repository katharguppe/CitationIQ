import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentActorModule } from '../agent-actor/agent-actor.module';
import { AgentRecoController } from './agent-reco.controller';
import { AgentRecoService } from './agent-reco.service';

@Module({
  imports: [PrismaModule, AgentActorModule],
  controllers: [AgentRecoController],
  providers: [AgentRecoService],
  exports: [AgentRecoService],
})
export class AgentRecoModule {}
