import { Controller, Get, Param, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequestUser } from '../auth/jwt.strategy';
import { AgentReportService } from './agent-report.service';

@Controller('agent-report')
@UseGuards(JwtAuthGuard)
export class AgentReportController {
  constructor(private readonly service: AgentReportService) {}

  @Get('clients/:clientId')
  getReport(
    @Param('clientId') clientId: string,
    @Query('iterationId') iterationId: string | undefined,
    @Request() req: { user: RequestUser },
  ) {
    if (iterationId) return this.service.getForIteration(iterationId, clientId, req.user);
    return this.service.getReport(clientId, req.user);
  }
}
