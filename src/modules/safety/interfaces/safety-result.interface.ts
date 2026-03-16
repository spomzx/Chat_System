import { SafetyDecision } from '../enums/safety-decision.enum';
import { SafetyRuleType } from '../enums/safety-rule-type.enum';

export interface SafetyResult {
  decision: SafetyDecision;
  ruleType: SafetyRuleType;
  matchedKeywords: string[];
  reason: string;
  riskLevel: 'low' | 'medium' | 'high';
}
