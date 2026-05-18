import { Controller, Get, Param, Request, UseGuards } from '@nestjs/common';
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
    @Request() req: { user: RequestUser },
  ) {
    return this.service.getReport(clientId, req.user);
  }
}
