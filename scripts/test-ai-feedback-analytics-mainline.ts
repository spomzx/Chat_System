import 'reflect-metadata';
import AppDataSource from '../typeorm.config';
import { AiRouterLog } from '../src/modules/ai-router/entities/ai-router-log.entity';
import { AutoReplyLog } from '../src/modules/auto-reply/auto-reply-log.entity';
import { Message, MessageDirection, MessageSenderRole, MessageType } from '../src/modules/message/message.entity';
import { AiFeedbackAnalyticsService } from '../src/modules/ai-feedback/ai-feedback-analytics.service';
import { AiReplyFeedbackEntity } from '../src/modules/ai-feedback/entities/ai-reply-feedback.entity';
import { AiFeedbackType } from '../src/modules/ai-feedback/enums/ai-feedback-type.enum';

async function main() {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }

  const feedbackRepository = AppDataSource.getRepository(AiReplyFeedbackEntity);
  const routerLogRepository = AppDataSource.getRepository(AiRouterLog);
  const autoReplyLogRepository = AppDataSource.getRepository(AutoReplyLog);
  const messageRepository = AppDataSource.getRepository(Message);
  const productKnowledgeRepository = AppDataSource.getRepository('product_knowledge');

  const analyticsService = new AiFeedbackAnalyticsService(
    feedbackRepository,
    routerLogRepository,
    autoReplyLogRepository,
    productKnowledgeRepository as any,
    messageRepository,
  );

  const suffix = `${Date.now()}`;
  const scenarios = {
    adopted: [
      {
        conversationId: `conv_v21_adopted_1_${suffix}`,
        messageId: `msg_v21_adopted_1_${suffix}`,
        query: '这个手链适合送礼吗',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.ADOPTED,
      },
      {
        conversationId: `conv_v21_adopted_2_${suffix}`,
        messageId: `msg_v21_adopted_2_${suffix}`,
        query: '这个会不会掉色',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.ADOPTED,
      },
    ],
    edited: [
      {
        conversationId: `conv_v21_edited_1_${suffix}`,
        messageId: `msg_v21_edited_1_${suffix}`,
        query: '这个多大尺寸',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.EDITED,
      },
      {
        conversationId: `conv_v21_edited_2_${suffix}`,
        messageId: `msg_v21_edited_2_${suffix}`,
        query: '这款项链长度是多少',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.EDITED,
      },
    ],
    thumbsDown: [
      {
        conversationId: `conv_v21_down_1_${suffix}`,
        messageId: `msg_v21_down_1_${suffix}`,
        query: '这个会不会掉色',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.THUMBS_DOWN,
      },
      {
        conversationId: `conv_v21_down_2_${suffix}`,
        messageId: `msg_v21_down_2_${suffix}`,
        query: '材质是不是容易过敏',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.THUMBS_DOWN,
      },
    ],
    autoReply: [
      {
        conversationId: `conv_v21_auto_1_${suffix}`,
        messageId: `msg_v21_auto_1_${suffix}`,
        query: '那多久到',
        intent: 'PRODUCT_KNOWLEDGE',
        feedbackType: AiFeedbackType.CORRECTED,
      },
      {
        conversationId: `conv_v21_auto_2_${suffix}`,
        messageId: `msg_v21_auto_2_${suffix}`,
        query: '我要退款',
        intent: 'HUMAN_AGENT',
        feedbackType: AiFeedbackType.HUMAN_TAKEOVER,
      },
    ],
    unmatched: [
      {
        conversationId: `conv_v21_hint_1_${suffix}`,
        messageId: `msg_v21_hint_1_${suffix}`,
        query: '有没有 19cm 的尺寸',
        intent: 'PRODUCT_KNOWLEDGE',
      },
      {
        conversationId: `conv_v21_hint_2_${suffix}`,
        messageId: `msg_v21_hint_2_${suffix}`,
        query: '有没有 19cm 的尺寸',
        intent: 'PRODUCT_KNOWLEDGE',
      },
    ],
  };

  const createMessage = async (input: {
    messageId: string;
    conversationId: string;
    query: string;
  }) => {
    await messageRepository.save(
      messageRepository.create({
        id: input.messageId,
        conversationId: input.conversationId,
        text: input.query,
        originalContent: input.query,
        displayContentZh: input.query,
        type: MessageType.IN,
        channel: 'TIKTOK',
        direction: MessageDirection.IN,
        senderRole: MessageSenderRole.USER,
        translationStatus: 'done',
        status: 'received',
      }),
    );
  };

  for (const item of scenarios.adopted) {
    await createMessage(item);
    await routerLogRepository.save(
      routerLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        detectedIntent: item.intent,
        routeTarget: 'KNOWLEDGE',
        toolName: 'knowledge_search',
        toolInputJson: JSON.stringify({ query: item.query }),
        toolResultJson: JSON.stringify({ matched: true }),
        fallbackToHuman: false,
      }),
    );
    await feedbackRepository.save(
      feedbackRepository.create({
        conversationId: item.conversationId,
        messageId: item.messageId,
        sourceType: 'suggestion',
        sourceId: `${suffix}_adopted_${item.messageId}`,
        feedbackType: item.feedbackType,
        sourceIntent: item.intent,
        originalSuggestionText: '适合作为礼物。',
        finalSentText: '适合作为礼物。',
        diffRatio: 0,
        operatorType: 'agent',
      }),
    );
  }

  for (const item of scenarios.edited) {
    await createMessage(item);
    await routerLogRepository.save(
      routerLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        detectedIntent: item.intent,
        routeTarget: 'KNOWLEDGE',
        toolName: 'knowledge_search',
        toolInputJson: JSON.stringify({ query: item.query }),
        toolResultJson: JSON.stringify({ matched: true }),
        fallbackToHuman: false,
      }),
    );
    await feedbackRepository.save(
      feedbackRepository.create({
        conversationId: item.conversationId,
        messageId: item.messageId,
        sourceType: 'suggestion',
        sourceId: `${suffix}_edited_${item.messageId}`,
        feedbackType: item.feedbackType,
        sourceIntent: item.intent,
        originalSuggestionText: '默认尺寸 15-17cm。',
        finalSentText: '默认尺寸 15-17cm，如需 19cm 请联系人工。',
        diffRatio: 0.36,
        operatorType: 'agent',
      }),
    );
  }

  for (const item of scenarios.thumbsDown) {
    await createMessage(item);
    await routerLogRepository.save(
      routerLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        detectedIntent: item.intent,
        routeTarget: 'KNOWLEDGE',
        toolName: 'knowledge_search',
        toolInputJson: JSON.stringify({ query: item.query }),
        toolResultJson: JSON.stringify({ matched: true }),
        fallbackToHuman: false,
      }),
    );
    await feedbackRepository.save(
      feedbackRepository.create({
        conversationId: item.conversationId,
        messageId: item.messageId,
        sourceType: 'suggestion',
        sourceId: `${suffix}_down_${item.messageId}`,
        feedbackType: item.feedbackType,
        sourceIntent: item.intent,
        originalSuggestionText: '正常佩戴不易掉色。',
        operatorType: 'agent',
        reason: 'not precise',
      }),
    );
  }

  for (const item of scenarios.autoReply) {
    await createMessage(item);
    await routerLogRepository.save(
      routerLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        detectedIntent: item.intent,
        routeTarget: item.intent === 'HUMAN_AGENT' ? 'HUMAN' : 'KNOWLEDGE',
        toolName: item.intent === 'HUMAN_AGENT' ? undefined : 'knowledge_search',
        toolInputJson: JSON.stringify({ query: item.query }),
        toolResultJson: JSON.stringify({ matched: item.intent !== 'HUMAN_AGENT' }),
        fallbackToHuman: item.intent === 'HUMAN_AGENT',
      }),
    );
    const autoReply = await autoReplyLogRepository.save(
      autoReplyLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        intent: item.intent,
        toolName: item.intent === 'HUMAN_AGENT' ? undefined : 'knowledge_search',
        replyText: item.intent === 'HUMAN_AGENT' ? '转人工处理中。' : '一般 5-7 个工作日送达。',
        confidenceScore: 0.92,
        policyDecision: 'ALLOW',
        sent: true,
        provider: 'mock',
        externalMessageId: `mock_${item.messageId}`,
      }),
    );
    await feedbackRepository.save(
      feedbackRepository.create({
        conversationId: item.conversationId,
        messageId: item.messageId,
        sourceType: 'auto_reply',
        sourceId: String(autoReply.id),
        feedbackType: item.feedbackType,
        sourceIntent: item.intent,
        originalSuggestionText: autoReply.replyText,
        finalSentText:
          item.feedbackType === AiFeedbackType.CORRECTED
            ? '通常 5-7 个工作日送达，节假日会延后。'
            : '已转人工跟进退款。',
        diffRatio:
          item.feedbackType === AiFeedbackType.CORRECTED ? 0.34 : 0.05,
        operatorType: 'agent',
      }),
    );
  }

  for (const item of scenarios.unmatched) {
    await createMessage(item);
    await routerLogRepository.save(
      routerLogRepository.create({
        messageId: item.messageId,
        conversationId: item.conversationId,
        detectedIntent: item.intent,
        routeTarget: 'KNOWLEDGE',
        toolName: 'knowledge_search',
        toolInputJson: JSON.stringify({ query: item.query }),
        toolResultJson: JSON.stringify({ matched: false, reason: 'No related product knowledge found' }),
        fallbackToHuman: false,
      }),
    );
  }

  const summary = await analyticsService.getSummary();
  const badIntents = await analyticsService.getBadIntents(5);
  const badQuestions = await analyticsService.getBadQuestions(5);
  const knowledgeHints = await analyticsService.getKnowledgeHints(5);
  const trend = await analyticsService.getTrend({ granularity: 'day', days: 7 });

  const result = {
    summary,
    badIntents,
    badQuestions,
    knowledgeHints,
    trend,
    scenarios: {
      A: summary.adoptionRate > 0,
      B: summary.editedRate > 0,
      C: summary.thumbsDownRate > 0 && badIntents.length > 0,
      D: summary.humanTakeoverRate > 0 && summary.correctedRate > 0,
      E: knowledgeHints.length > 0,
    },
  };

  console.log(JSON.stringify(result, null, 2));
  await AppDataSource.destroy();
}

main().catch(async (error) => {
  console.error(error);
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
  }
  process.exit(1);
});