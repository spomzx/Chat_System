import { Injectable } from '@nestjs/common';
import { SuggestionType } from '../enums/suggestion-type.enum';

@Injectable()
export class ProductReplyTemplateService {
  build(input: {
    userQuestionZh: string;
    knowledgeType?: string;
    productName?: string;
    title?: string;
    content?: string;
    matched?: boolean;
  }): {
    suggestionType: SuggestionType;
    suggestionTextZh: string;
    suggestionConfidence: number;
    reason: string;
  } {
    const knowledgeType = String(input.knowledgeType || '').trim().toLowerCase();
    const productName = String(input.productName || '这款商品').trim() || '这款商品';
    const content = String(input.content || '').trim();
    const matched = input.matched !== false;

    if (!matched) {
      return {
        suggestionType: SuggestionType.HUMAN_HANDOFF_REPLY,
        suggestionTextZh:
          '暂未命中明确商品知识，建议先与客户确认具体需求（如是否支持刻字/定制），再由客服人工确认后回复。',
        suggestionConfidence: 0.61,
        reason: 'No product knowledge matched',
      };
    }

    const templates: Record<string, string> = {
      description: `${productName}整体风格温润百搭，适合日常佩戴，也很适合作为礼物选择。`,
      gift_suggestion: `${productName}很适合作为礼物，设计简洁优雅，适合生日、纪念日等送礼场景。`,
      material: `${productName}在材质上更偏日常友好，正常佩戴不易掉色，建议避免长时间接触水和化学品。`,
      care: `${productName}建议日常干布擦拭并避免与香水、清洁剂直接接触，可延长饰品光泽与使用寿命。`,
      shipping: `${productName}通常通过国际物流发货，平均时效约 5-7 个工作日，节假日可能略有波动。`,
      return_policy: `${productName}支持按平台售后规则办理退换，建议签收后尽快核对商品状态。`,
      size: `${productName}有不同手围尺寸可选，建议按手围选择更舒适的佩戴尺寸。`,
      faq: `${productName}可按常见问题说明先给您参考，如需更细节我可以继续为您确认。`,
    };

    const fallback = content
      ? `根据${productName}的商品知识，${content}`
      : `${productName}目前可提供基础商品说明，如需更详细参数可继续补充您的关注点。`;

    return {
      suggestionType: SuggestionType.PRODUCT_REPLY,
      suggestionTextZh: templates[knowledgeType] || fallback,
      suggestionConfidence: content ? 0.84 : 0.72,
      reason: `Generated product reply by template (${knowledgeType || 'fallback'})`,
    };
  }
}
