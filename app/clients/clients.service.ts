import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AgentPromptGeneratorService } from '../prompt-engine/agent-prompt-generator.service';
import { CompetitorsService } from '../competitors/competitors.service';
import { UpdateClientProfileDto } from './dto/update-client-profile.dto';
import { CreateClientDto } from './dto/create-client.dto';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly agentPromptGenerator: AgentPromptGeneratorService,
    private readonly competitorsService: CompetitorsService,
  ) {}

  findAllForTenant(tenantId: string) {
    return this.prisma.client.findMany({
      where: { tenant_id: tenantId, is_active: true, deleted_at: null },
      select: { id: true, brand_name: true, city: true, state: true },
      orderBy: { brand_name: 'asc' },
    });
  }

  findOne(clientId: string, tenantId: string) {
    return this.prisma.client.findFirst({
      where: { id: clientId, tenant_id: tenantId, is_active: true, deleted_at: null },
      select: { id: true, brand_name: true, city: true, state: true, aliases: true },
    });
  }

  async updateClientProfile(
    clientId: string,
    tenantId: string,
    profileData: UpdateClientProfileDto,
  ) {
    // Verify client exists and belongs to tenant
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, tenant_id: tenantId, deleted_at: null },
    });

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    // Update only profile fields
    return this.prisma.client.update({
      where: { id: clientId },
      data: {
        digital_handles: profileData.digital_handles
          ? (profileData.digital_handles as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        brand_description: profileData.brand_description || null,
        brand_keywords: profileData.brand_keywords
          ? (profileData.brand_keywords as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        competitors_known: profileData.competitors_known
          ? (profileData.competitors_known as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        updated_at: new Date(),
      },
      select: {
        id: true,
        tenant_id: true,
        vertical_id: true,
        name: true,
        brand_name: true,
        city: true,
        state: true,
        website_url: true,
        description: true,
        aliases: true,
        models: true,
        is_active: true,
        digital_handles: true,
        brand_description: true,
        brand_keywords: true,
        competitors_known: true,
        created_at: true,
        updated_at: true,
      },
    });
  }

  async createClient(tenantId: string, dto: CreateClientDto) {
    const client = await this.prisma.client.create({
      data: {
        tenant_id: tenantId,
        vertical_id: dto.verticalId,
        name: dto.name,
        brand_name: dto.brandName,
        city: dto.city,
        state: dto.state,
        website_url: dto.websiteUrl,
        aliases: dto.aliases,
        models: {},
        digital_handles: dto.digital_handles
          ? (dto.digital_handles as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        brand_description: dto.brand_description || null,
        brand_keywords: dto.brand_keywords
          ? (dto.brand_keywords as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        competitors_known: dto.competitors_known
          ? (dto.competitors_known as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
      select: {
        id: true,
        tenant_id: true,
        vertical_id: true,
        name: true,
        brand_name: true,
        city: true,
        state: true,
        website_url: true,
        aliases: true,
        digital_handles: true,
        brand_description: true,
        brand_keywords: true,
        competitors_known: true,
        created_at: true,
      },
    });

    // Auto-seed baseline competitors for this tenant+vertical
    this.competitorsService.seed(tenantId, dto.verticalId).catch((err: Error) =>
      this.logger.warn(`Auto competitor seed failed for client ${client.id}: ${err.message}`),
    );

    // Auto-generate 8 agent prompts if brand_description is provided
    if (dto.brand_description) {
      const fakeUser = { userId: 'system', tenantId: client.tenant_id, role: 'super_admin' as const, email: '' };
      this.agentPromptGenerator.generateForClient(client.id, fakeUser).catch((err: Error) =>
        this.logger.warn(`Auto prompt generation failed for client ${client.id}: ${err.message}`),
      );
    }

    return client;
  }
}
