export const SUPPORTED_KNOWLEDGE_LANGUAGES = [
  'zh-CN',
  'en',
  'th',
  'ms',
  'vi',
] as const;

export type SupportedKnowledgeLanguage =
  (typeof SUPPORTED_KNOWLEDGE_LANGUAGES)[number];

export const SUPPORTED_KNOWLEDGE_TYPES = [
  'description',
  'faq',
  'material',
  'care',
  'shipping',
  'return_policy',
  'selling_points',
  'usage_scene',
  'fortune_story',
  'gifting_scene',
  'size_info',
] as const;

export type KnowledgeType = (typeof SUPPORTED_KNOWLEDGE_TYPES)[number];

export const CATALOG_STATUS_VALUES = ['active', 'draft', 'archived'] as const;
export type CatalogStatus = (typeof CATALOG_STATUS_VALUES)[number];

export const CATALOG_SOURCE_TYPES = [
  'manual',
  'imported',
  'shopify',
  'tiktok',
] as const;
export type CatalogSourceType = (typeof CATALOG_SOURCE_TYPES)[number];

export type KnowledgeRetrieveResult = {
  id: string;
  content: string;
  score: number;
  metadata?: Record<string, unknown>;
};

export interface KnowledgeSearchOptions {
  q?: string;
  channel?: string;
  languageCode?: string;
  knowledgeType?: string;
  catalogId?: string;
  limit?: number;
}

export interface KnowledgeRetrieveOptions {
  q?: string;
  channel?: string;
  languageCode?: string;
  topK?: number;
}
