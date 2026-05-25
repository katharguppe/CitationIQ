import { Controller, Post, Param, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { IntelligenceService } from './intelligence.service';

@Controller('offsite/intelligence')
@UseGuards(JwtAuthGuard)
export class IntelligenceController {
  constructor(private readonly svc: IntelligenceService) {}

  @Post(':brand/gather')
  gather(@Param('brand') brand: string) {
    return this.svc.gatherForBrand(brand);
  }
}
