import { Module } from '@nestjs/common';
import { AggregatorModule } from './aggregator/aggregator.module';
import { ReviewsModule } from './reviews/reviews.module';
import { CommunityModule } from './community/community.module';
import { KnowledgeGraphModule } from './knowledge-graph/knowledge-graph.module';
import { PrModule } from './pr/pr.module';
import { IntelligenceModule } from './intelligence/intelligence.module';

@Module({
  imports: [
    AggregatorModule,
    ReviewsModule,
    CommunityModule,
    KnowledgeGraphModule,
    PrModule,
    IntelligenceModule,
  ],
  exports: [
    AggregatorModule,
    ReviewsModule,
    CommunityModule,
    KnowledgeGraphModule,
    PrModule,
    IntelligenceModule,
  ],
})
export class OffsiteModule {}
