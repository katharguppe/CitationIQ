// app/agent-reco/agent-reco.controller.ts

import { Controller, Get, Param, Post, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentRecoService } from './agent-reco.service';

@Controller('agent-reco')
@UseGuards(JwtAuthGuard)
export class AgentRecoController {
  constructor(private readonly agentRecoService: AgentRecoService) {}

  @Post('clients/:clientId/run')
  runForClient(
    @Param('clientId') clientId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentRecoService.runForClient(clientId, req.user);
  }

  @Post(':iterationId')
  runForIteration(
    @Param('iterationId') iterationId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentRecoService.runForIteration(iterationId, req.user);
  }

  @Get(':iterationId')
  getForIteration(
    @Param('iterationId') iterationId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentRecoService.getForIteration(iterationId, req.user);
  }
}
