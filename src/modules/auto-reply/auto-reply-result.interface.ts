export type PolicyDecision = 'ALLOW' | 'BLOCK' | 'HUMAN_REQUIRED';

export interface AutoReplyPolicyResult {
  decision: PolicyDecision;
  reason: string;
}

export interface AutoReplyAttemptResult {
  sent: boolean;
  policyDecision: PolicyDecision;
  policyReason: string;
  replyText?: string;
}
