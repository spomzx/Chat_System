export interface MessageTemplate {
  id: string;
  name: string;
  channel?: string;
  language?: string;
  content: string;
  variables?: string[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}
