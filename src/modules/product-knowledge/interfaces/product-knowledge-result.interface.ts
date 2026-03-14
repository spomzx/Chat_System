export interface ProductKnowledgeSearchItem {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  knowledgeType: string;
  title: string;
  contentSummary: string;
  score: number;
  languageCode: string;
}

export interface ProductKnowledgeSearchResult {
  matched: boolean;
  query: string;
  items: ProductKnowledgeSearchItem[];
}
