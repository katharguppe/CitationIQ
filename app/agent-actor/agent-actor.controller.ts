// app/agent-actor/agent-actor.controller.ts

import { Controller, Get, Param, Patch, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentActorService } from './agent-actor.service';

@Controller('agent-actor')
@UseGuards(JwtAuthGuard)
export class AgentActorController {
  constructor(private readonly agentActorService: AgentActorService) {}

  @Get('todos')
  listTodos(
    @Query('clientId') clientId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentActorService.listTodos(clientId, req.user);
  }

  @Patch('todos/:id/complete')
  completeTodo(
    @Param('id') id: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.agentActorService.completeTodo(id, req.user);
  }
}
