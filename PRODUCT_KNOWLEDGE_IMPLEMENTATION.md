# Product Knowledge v1.7 Implementation

## 1) Table Structures

### products
- id (PK)
- productId (business product id, unique)
- sku (unique)
- productName
- category
- brand
- status (active/inactive)
- createdAt
- updatedAt

### product_knowledge
- id (PK)
- productId (FK-like relation to products.id; migration backfills from legacy catalogId)
- knowledgeType
- title
- content
- languageCode (default zh-CN)
- priority
- createdAt
- updatedAt
- legacy-compatible fields retained: question, answer

### product_knowledge_chunk
- id (PK)
- knowledgeId
- chunkIndex
- chunkText
- tokenCount
- embedding (nullable, JSON reserved for vector phase)
- createdAt
- legacy-compatible field retained: content

## 2) knowledgeType Enum
- description
- material
- size
- gift_suggestion
- shipping
- return_policy
- care
- faq

## 3) Search Logic
- Entry: ProductKnowledgeService.searchKnowledgeWithResult
- Current strategy: LIKE + rule scoring
- Search fields: productName, sku, title, content
- Context support: when current query is short, merge recent USER context text into effectiveQuery
- Type intent boost: shipping/material/gift/care/size/return keywords increase corresponding knowledgeType scores
- Output: matched + items[] with productName/sku/knowledgeType/contentSummary/score

## 4) Chunk Building
- Entry: ProductKnowledgeService.buildChunksForKnowledge
- Chunk rule: about 200-500 chars per chunk
- Split strategy: sentence boundary preferred, fallback to whitespace split
- Store fields: knowledgeId, chunkIndex, chunkText, tokenCount, embedding

## 5) AI Router + AI Reply Suggestion Integration
- knowledge-search.tool now calls ProductKnowledgeService.searchKnowledgeWithResult
- tool supports conversation context and short-query expansion
- tool returns productId/productName/sku/knowledgeType/content/score
- suggestion layer maps knowledgeType to more precise Chinese reply templates
- unmatched product knowledge returns human-handoff style suggestion, no hallucinated answer

## 6) Demo Data
- Product 1: Lunar Jade Bracelet (LJB-001)
- Product 2: Clover Glow Bracelet (CGB-002)
- Each seeded with: description/material/size/gift_suggestion/shipping/return_policy/care/faq
- Seeding done in migration: 1717000000000-ProductKnowledgeV17.ts

## 7) Next Step to Embedding / Vector Search
- Add embedding generation worker (BullMQ job)
- Fill product_knowledge_chunk.embedding with model vectors
- Introduce vector index and ANN retrieval (pgvector or dedicated vector DB)
- Hybrid ranking: vector recall + keyword rerank
