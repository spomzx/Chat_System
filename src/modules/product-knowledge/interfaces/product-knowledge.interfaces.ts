export const SUPPORTED_KNOWLEDGE_LANGUAGES = [
  'zh-CN',
  'en',
  'th',
  'ms',
  'vi',
] as const;

export type SupportedKnowledgeLanguage =
  (typeof SUPPORTED_KNOWLEDGE_LANGUAGES)[number];

export type KnowledgeRetrieveResult = {
  id: string;
  content: string;
  score: number;
  metadata?: Record<string, unknown>;
};
