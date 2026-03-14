import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KNOWLEDGE_RETRIEVER } from '../../ai/contracts/knowledge-retriever.contract';
import { Product } from './entities/product.entity';
import { ProductCatalog } from './entities/product-catalog.entity';
import { ProductKnowledgeChunk } from './entities/product-knowledge-chunk.entity';
import { ProductKnowledge } from './entities/product-knowledge.entity';
import { ProductKnowledgeService } from './product-knowledge.service';
import { ProductKnowledgeController } from './product-knowledge.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      ProductCatalog,
      ProductKnowledge,
      ProductKnowledgeChunk,
    ]),
  ],
  providers: [
    ProductKnowledgeService,
    {
      provide: KNOWLEDGE_RETRIEVER,
      useExisting: ProductKnowledgeService,
    },
  ],
  controllers: [ProductKnowledgeController],
  exports: [ProductKnowledgeService, KNOWLEDGE_RETRIEVER],
})
export class ProductKnowledgeModule {}
