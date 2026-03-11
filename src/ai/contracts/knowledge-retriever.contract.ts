export const KNOWLEDGE_RETRIEVER = Symbol('KNOWLEDGE_RETRIEVER');

export type KnowledgeRetrieverInput = {
  query: string;
  languageCode?: string;
  channel?: string;
  topK?: number;
};

export type KnowledgeRetrieverResult = {
  id: string;
  content: string;
  score: number;
  metadata?: Record<string, unknown>;
};

export interface IKnowledgeRetriever {
  retrieve(input: KnowledgeRetrieverInput): Promise<KnowledgeRetrieverResult[]>;
}
