import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { PlanTier } from '@prisma/client';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { AdminService } from './admin.service';
import { AdminControlsService } from './admin-controls.service';
import { RequestUser } from '../auth/jwt.strategy';
import {
  TriggerRunDto, TriggerTenantDto, ExtendTrialDto, ApplyDiscountDto, ForcePlanDto, SetMfaRequiredDto,
} from './dto/admin.dto';
import { VerticalsService } from '../verticals/verticals.service';
import { PromptsService } from '../prompts/prompts.service';
import { CreateVerticalDto } from '../verticals/dto/create-vertical.dto';
import { UpdateVerticalDto } from '../verticals/dto/update-vertical.dto';
import { CreatePromptDto } from '../prompts/dto/create-prompt.dto';
import { UpdatePromptDto } from '../prompts/dto/update-prompt.dto';

@UseGuards(SuperAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly controls: AdminControlsService,
    private readonly verticals: VerticalsService,
    private readonly prompts: PromptsService,
  ) {}

  @Get('tenants') getTenants() { return this.adminService.getTenants(); }
  @Get('tenants/:tenantId') getTenant(@Param('tenantId') id: string) { return this.adminService.getTenantDetail(id); }
  @Patch('tenants/:tenantId/mfa-required') setMfaRequired(@Param('tenantId') id: string, @Body() dto: SetMfaRequiredDto) {
    return this.adminService.setMfaRequired(id, dto.mfa_required);
  }

  @Get('health') getHealth() { return this.adminService.getHealth(); }
  @Get('cost') getCost() { return this.adminService.getCost(); }

  @Post('controls/run') triggerRun(@Body() dto: TriggerRunDto) { return this.controls.triggerRun(dto.clientId); }
  @Post('controls/report') triggerReport(@Body() dto: TriggerTenantDto) { return this.controls.regenerateReport(dto.tenantId); }
  @Post('controls/flush-cache') flushCache(@Body() dto: TriggerTenantDto) { return this.controls.flushCache(dto.tenantId); }
  @Post('controls/weekly-brief') triggerBrief(@Body() dto: TriggerTenantDto) { return this.controls.triggerWeeklyBrief(dto.tenantId); }

  @Post('billing/extend-trial') extendTrial(@Body() dto: ExtendTrialDto) { return this.controls.extendTrial(dto.tenantId, dto.days); }
  @Post('billing/apply-discount') applyDiscount(@Body() dto: ApplyDiscountDto) { return this.controls.applyDiscount(dto.tenantId, dto.percent); }
  @Post('billing/force-plan') forcePlan(@Body() dto: ForcePlanDto) { return this.controls.forcePlan(dto.tenantId, dto.plan as PlanTier); }

  @Post('impersonate/:tenantId')
  impersonate(@Param('tenantId') tenantId: string, @Req() req: Request) {
    const user = req.user as RequestUser;
    return this.controls.generateImpersonationToken(user.userId, tenantId);
  }

  @Get('verticals') listVerticals() { return this.verticals.findAll(); }
  @Post('verticals') createVertical(@Body() dto: CreateVerticalDto) { return this.verticals.create(dto); }
  @Patch('verticals/:id') updateVertical(@Param('id') id: string, @Body() dto: UpdateVerticalDto, @Req() req: Request) {
    const user = req.user as RequestUser;
    return this.verticals.update(id, dto, user.userId);
  }
  @Delete('verticals/:id') deleteVertical(@Param('id') id: string) { return this.verticals.deactivate(id); }

  @Get('prompts') listPrompts() { return this.prompts.findPlatform({}); }
  @Post('prompts') createPrompt(@Body() dto: CreatePromptDto, @Req() req: Request) {
    return this.prompts.create(dto, req.user as RequestUser);
  }
  @Patch('prompts/:id') updatePrompt(@Param('id') id: string, @Body() dto: UpdatePromptDto, @Req() req: Request) {
    return this.prompts.update(id, dto, req.user as RequestUser);
  }
}
