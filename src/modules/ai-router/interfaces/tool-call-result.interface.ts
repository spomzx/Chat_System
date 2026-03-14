export interface ToolCallResult<T = unknown> {
  matched: boolean;
  reason: string;
  data?: T;
}
