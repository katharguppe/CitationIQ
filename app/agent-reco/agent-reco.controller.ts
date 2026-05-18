import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentRecoService } from './agent-reco.service';

@Controller('agent-reco')
@UseGuards(JwtAuthGuard)
export class AgentRecoController {
  constructor(private readonly agentRecoService: AgentRecoService) {}

  @Post(':iterationId')
  runForIteration(@Param('iterationId') iterationId: string) {
    return this.agentRecoService.runForIteration(iterationId);
  }

  @Get(':iterationId')
  getForIteration(@Param('iterationId') iterationId: string) {
    return this.agentRecoService.getForIteration(iterationId);
  }
}
