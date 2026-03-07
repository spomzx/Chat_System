export interface MessageTemplate {
  id: string;
  name: string; // 关键字
  content: string; // 回复内容
  variables: string[];
  createdAt: string;
  updatedAt: string;
}