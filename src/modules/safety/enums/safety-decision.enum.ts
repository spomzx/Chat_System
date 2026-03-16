export enum SafetyDecision {
  /** 无风险，保持现有 suggestion / auto reply 流程 */
  SAFE = 'SAFE',
  /** 可生成建议回复，但禁止自动发送 */
  SUGGEST_ONLY = 'SUGGEST_ONLY',
  /** 强制转人工，不建议自动回答 */
  HUMAN_REQUIRED = 'HUMAN_REQUIRED',
  /** 禁止进入 auto reply，但允许 suggestion */
  AUTO_REPLY_BLOCKED = 'AUTO_REPLY_BLOCKED',
}
