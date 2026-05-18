// app/agent-implementor/agent-implementor.controller.ts
import { BadRequestException, Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentImplementorService } from './agent-implementor.service';

@Controller('agent-implementor')
@UseGuards(JwtAuthGuard)
export class AgentImplementorController {
  constructor(private readonly service: AgentImplementorService) {}

  @Post('tasks/:taskId/approve')
  approve(
    @Param('taskId') taskId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.service.approve(taskId, req.user);
  }

  @Get('tasks')
  listTasks(
    @Query('iterationId') iterationId: string,
    @Request() req: { user: RequestUser },
  ) {
    if (!iterationId) throw new BadRequestException('iterationId query param is required');
    return this.service.listTasks(iterationId, req.user);
  }
}
