import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { MessageService } from './message.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RuleEngineService } from './rule-engine.service';
import { MessageTemplateService } from './template/message.template.service';
import { DebugService } from '../../common/debug/debug.service';
import { AiFallbackService } from './ai-fallback.service';

@Controller({ path: 'message', version: '1' })
@UseGuards(JwtAuthGuard)
export class MessageController {
  constructor(
    private readonly messageService: MessageService,
    private readonly ruleEngineService: RuleEngineService,
    private readonly templateService: MessageTemplateService,
    private readonly debugService: DebugService,
    private readonly aiFallbackService: AiFallbackService,
  ) {}

  // 发送 OUT（前端点 Send 调这个）
  @Post('/:conversationId/send')
  async send(
    @Param('conversationId') conversationId: string,
    @Body() body: any,
  ) {
    if (!String(body?.text || '').trim()) {
      throw new BadRequestException('text is required');
    }
    console.log('收到发送消息请求:', { conversationId, body });
    const result = await this.messageService.sendOutbound({
      conversationId,
      storeId: String(body?.storeId || '').trim(),
      text: String(body?.text || '').trim(),
      channel: body?.channel,
    });
    console.log('发送消息结果:', result);
    return result;
  }

  // 使用模板发送消息
  @Post('/:conversationId/send/template')
  sendWithTemplate(
    @Param('conversationId') conversationId: string,
    @Body() body: any,
  ) {
    if (!String(body?.templateId || '').trim()) {
      throw new BadRequestException('templateId is required');
    }
    return this.messageService.sendOutboundWithTemplate({
      conversationId,
      templateId: String(body?.templateId || '').trim(),
      variables: body?.variables || {},
      storeId: String(body?.storeId || '').trim(),
      channel: body?.channel,
    });
  }

  // 人工重试（失败后点 Retry 调这个）
  @Post('/:conversationId/:messageId/retry')
  retry(
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
  ) {
    return this.messageService.retryOutbound({
      conversationId,
      messageId,
    });
  }

  @Post('/rule-engine/test')
  async testRuleEngine(
    @Body()
    body: {
      channel?: string;
      language?: string;
      text: string;
    },
  ) {
    const text = String(body?.text || '').trim();
    if (!text) {
      throw new BadRequestException('text is required');
    }

    const channel = String(body?.channel || '').trim();
    const language = String(body?.language || '').trim();
    const conversationId = `test_conv_${Date.now()}`;
    const messageId = `test_msg_${Date.now()}`;

    this.debugService.log({
      stage: 'rule_engine_test',
      conversationId,
      messageId,
      input: { channel: channel || null, language: language || null },
      decision: { ok: true },
      output: null,
    });

    const ruleResult = await this.ruleEngineService.evaluate({
      conversationId,
      messageId,
      channel,
      language,
      text,
    });

    if (ruleResult.matched && ruleResult.rule?.actionType === 'template') {
      const templateId = String(ruleResult.rule.templateId || '').trim();
      if (!templateId) {
        this.debugService.log({
          stage: 'rule_invalid_template',
          conversationId,
          messageId,
          input: { ruleId: ruleResult.rule.id },
          decision: { fallbackToAi: true },
          output: { reason: 'missing_template_id' },
        });
      } else {
      let suggestedReply = '';
      let variables: string[] = [];
      let missingVariables: string[] = [];
      variables = await this.templateService.getTemplateVariables(templateId);
      const context: Record<string, unknown> = {};
      missingVariables = variables.filter(
        (item) => context[item] === undefined || context[item] === null,
      );
      suggestedReply = await this.templateService.renderTemplate(
        templateId,
        context,
      );

      return {
        matched: true,
        ruleId: ruleResult.rule.id,
        actionType: ruleResult.rule.actionType,
        templateId,
        suggestedReply: suggestedReply || null,
        variables,
        missingVariables,
        fallback: null,
      };
      }
    }

    return {
      matched: false,
      ruleId: null,
      actionType: null,
      templateId: null,
      suggestedReply: null,
      variables: [],
      missingVariables: [],
      fallback: 'ai',
    };
  }

  @Post('/ai-fallback/test')
  async testAiFallback(
    @Body()
    body: {
      channel?: string;
      language?: string;
      text: string;
      conversationId?: string;
      customerId?: string;
    },
  ) {
    const text = String(body?.text || '').trim();
    if (!text) {
      throw new BadRequestException('text is required');
    }

    const result = await this.aiFallbackService.generateSuggestedReply({
      channel: String(body?.channel || '').trim() || undefined,
      language: String(body?.language || '').trim() || undefined,
      text,
      conversationId:
        String(body?.conversationId || '').trim() || `test_conv_${Date.now()}`,
      customerId: String(body?.customerId || '').trim() || undefined,
    });

    return result;
  }

  @Post('/debug/test')
  async debugTest(
    @Body()
    body: {
      text: string;
      language?: string;
      channel?: string;
    },
  ) {
    const text = String(body?.text || '').trim();
    if (!text) {
      throw new BadRequestException('text is required');
    }

    const channel = String(body?.channel || 'TIKTOK_SHOP').trim();
    const language = String(body?.language || '').trim();
    const conversationId = `debug_conv_${Date.now()}`;
    const messageId = `debug_msg_${Date.now()}`;

    this.debugService.log({
      stage: 'debug_test_start',
      conversationId,
      messageId,
      input: { channel, language: language || null },
      decision: { ok: true },
      output: null,
    });

    const ruleResult = await this.ruleEngineService.evaluate({
      conversationId,
      messageId,
      channel,
      language,
      text,
    });

    if (ruleResult.matched && ruleResult.rule?.actionType === 'template') {
      const templateId = String(ruleResult.rule.templateId || '').trim();
      if (!templateId) {
        this.debugService.log({
          stage: 'rule_invalid_template',
          conversationId,
          messageId,
          input: { ruleId: ruleResult.rule.id },
          decision: { fallbackToAi: true },
          output: { reason: 'missing_template_id' },
        });
      } else {
      let suggestedReply = '';
      let variables: string[] = [];
      let missingVariables: string[] = [];
      variables = await this.templateService.getTemplateVariables(templateId);
      const context: Record<string, unknown> = {};
      missingVariables = variables.filter(
        (item) => context[item] === undefined || context[item] === null,
      );
      suggestedReply = await this.templateService.renderTemplate(
        templateId,
        context,
      );

      const result = {
        matched: true,
        ruleId: ruleResult.rule.id,
        templateId,
        suggestedReply: suggestedReply || null,
        fallback: null,
        confidence: null,
        variables,
        missingVariables,
      };

      this.debugService.log({
        stage: 'debug_test_result',
        conversationId,
        messageId,
        input: null,
        decision: { matched: true },
        output: result,
      });

      return result;
      }
    }

    const aiResult = await this.aiFallbackService.generateSuggestedReply({
      channel,
      language: language || undefined,
      text,
      conversationId,
    });

    const result = {
      matched: false,
      ruleId: null,
      templateId: null,
      suggestedReply: aiResult.suggestedReply,
      fallback: 'ai',
      confidence: aiResult.confidence,
      variables: [],
      missingVariables: [],
    };

    this.debugService.log({
      stage: 'debug_test_result',
      conversationId,
      messageId,
      input: null,
      decision: { matched: false },
      output: result,
    });

    return result;
  }
}
