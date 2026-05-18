import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AgentReportController } from './agent-report.controller';
import { AgentReportService } from './agent-report.service';

@Module({
  imports: [PrismaModule],
  controllers: [AgentReportController],
  providers: [AgentReportService],
})
export class AgentReportModule {}
