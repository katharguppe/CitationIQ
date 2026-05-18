// app/agent-implementor/agent-implementor.controller.ts
import { BadRequestException, Controller, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentImplementorService } from './agent-implementor.service';

@Controller('agent-implementor')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.super_admin, UserRole.tenant_admin, UserRole.client_manager)
export class AgentImplementorController {
  constructor(private readonly service: AgentImplementorService) {}

  @Post('tasks/:taskId/approve')
  approve(
    @Param('taskId') taskId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.service.approve(taskId, req.user);
  }

  @Patch('tasks/:taskId/dismiss')
  dismiss(
    @Param('taskId') taskId: string,
    @Request() req: { user: RequestUser },
  ) {
    return this.service.dismiss(taskId, req.user);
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
