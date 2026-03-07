import { Injectable } from '@nestjs/common';
import { TranslationService } from '../translation/translation.service';
import { LogsService } from '../logs/logs.service';

@Injectable()
export class AgentService {
  // 简单在线表：agentId -> lastSeenMs
  private readonly online = new Map<string, number>();

  constructor(
    private readonly translationService: TranslationService,
    private readonly logsService: LogsService,
  ) {}

  heartbeat(agentId: string) {
    this.online.set(agentId, Date.now());
  }

  isOnline(agentId: string, ttlMs = 60_000) {
    const t = this.online.get(agentId);
    return !!t && Date.now() - t <= ttlMs;
  }

  getOnlineAgents(ttlMs = 60_000) {
    const now = Date.now();
    return [...this.online.entries()]
      .filter(([, t]) => now - t <= ttlMs)
      .map(([id]) => id);
  }

  isAutoAgentEnabled(): boolean {
    return ['1', 'true', 'yes', 'on'].includes(
      String(process.env.AUTO_AGENT_ENABLED || 'false').trim().toLowerCase(),
    );
  }

  async generateReply(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }): Promise<string> {
    const text = String(input.text || '').trim();
    if (!text) return '';

    const cfg = this.getRuntimeConfig();
    const detectedLanguage = this.detectInputLanguage(text);

    await this.logsService.logUserUsageStep({
      actorType: 'AGENT',
      action: 'AGENT_REPLY',
      step: 'START',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      message: '智能体开始生成回复',
      detail: {
        provider: cfg.provider,
        detectedLanguage,
        channel: input.channel,
      },
    });

    if (cfg.provider === 'openai_compatible') {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'OPENAI_ATTEMPT',
        conversationId: input.conversationId,
        flowId: input.conversationId,
        detail: { model: cfg.model || null, baseUrl: cfg.baseUrl || null },
      });
      const modelReply = await this.tryOpenAiCompatibleReply(input, cfg, detectedLanguage);
      if (modelReply) {
        await this.logsService.logUserUsageStep({
          actorType: 'AGENT',
          action: 'AGENT_REPLY',
          step: 'OPENAI_SUCCESS',
          conversationId: input.conversationId,
          flowId: input.conversationId,
          detail: { textPreview: modelReply.slice(0, 120) },
        });
        if (!cfg.forceReplyLanguage) return modelReply;
        return this.enforceReplyLanguage(modelReply, detectedLanguage);
      }
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'OPENAI_EMPTY',
        conversationId: input.conversationId,
        flowId: input.conversationId,
      });
    }

    if (cfg.provider === 'webhook' || cfg.provider === 'openai_compatible') {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'WEBHOOK_ATTEMPT',
        conversationId: input.conversationId,
        flowId: input.conversationId,
        detail: { webhookUrl: cfg.webhookUrl || null },
      });
      const webhookReply = await this.tryWebhookReply(input, cfg);
      if (webhookReply) {
        await this.logsService.logUserUsageStep({
          actorType: 'AGENT',
          action: 'AGENT_REPLY',
          step: 'WEBHOOK_SUCCESS',
          conversationId: input.conversationId,
          flowId: input.conversationId,
          detail: { textPreview: webhookReply.slice(0, 120) },
        });
        if (!cfg.forceReplyLanguage) return webhookReply;
        return this.enforceReplyLanguage(webhookReply, detectedLanguage);
      }
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'WEBHOOK_EMPTY',
        conversationId: input.conversationId,
        flowId: input.conversationId,
      });
    }

    const fallback = this.fallbackReply(cfg, detectedLanguage);
    await this.logsService.logUserUsageStep({
      actorType: 'AGENT',
      action: 'AGENT_REPLY',
      step: 'FALLBACK',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      detail: { textPreview: fallback.slice(0, 120) },
    });
    if (!cfg.forceReplyLanguage) return fallback;
    return this.enforceReplyLanguage(fallback, detectedLanguage);
  }

  private getRuntimeConfig() {
    const providerRaw = String(process.env.AUTO_AGENT_PROVIDER || 'openai_compatible')
      .trim()
      .toLowerCase();

    const provider = providerRaw === 'webhook' ? 'webhook' : 'openai_compatible';

    return {
      provider,
      model: String(process.env.AUTO_AGENT_MODEL || '').trim(),
      webhookUrl: String(process.env.AUTO_AGENT_WEBHOOK_URL || '').trim(),
      timeoutMs: Math.max(1000, Number(process.env.AUTO_AGENT_TIMEOUT_MS || 8000)),
      baseUrl: String(process.env.AUTO_AGENT_BASE_URL || 'https://api.openai.com/v1').trim(),
      apiKey: String(process.env.AUTO_AGENT_API_KEY || '').trim(),
      temperature: Number(process.env.AUTO_AGENT_TEMPERATURE || 0.3),
      maxTokens: Math.max(32, Number(process.env.AUTO_AGENT_MAX_TOKENS || 512)),
      forceReplyLanguage: ['1', 'true', 'yes', 'on'].includes(
        String(process.env.AUTO_AGENT_FORCE_REPLY_LANGUAGE || 'true').trim().toLowerCase(),
      ),
      systemPrompt: String(
        process.env.AUTO_AGENT_SYSTEM_PROMPT ||
          '你是电商客服智能体。请简洁、礼貌、可执行地回复用户。',
      ).trim(),
      fallbackText: String(
        process.env.AUTO_AGENT_FALLBACK_TEXT ||
          '',
      ).trim(),
    };
  }

  private async tryWebhookReply(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }, cfg: { webhookUrl: string; timeoutMs: number }): Promise<string> {
    const endpoint = cfg.webhookUrl;
    if (!endpoint) return '';

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: input.conversationId,
          storeId: input.storeId,
          channel: input.channel,
          text: input.text,
        }),
        signal: ctrl.signal,
      });

      clearTimeout(timer);

      if (!response.ok) return '';
      const data: any = await response.json();

      const candidate =
        data?.reply ?? data?.replyText ?? data?.text ?? data?.message ?? '';

      return String(candidate || '').trim();
    } catch {
      return '';
    }
  }

  private async tryOpenAiCompatibleReply(
    input: {
      conversationId: string;
      storeId: string;
      channel: string;
      text: string;
    },
    cfg: {
      model: string;
      baseUrl: string;
      apiKey: string;
      timeoutMs: number;
      systemPrompt: string;
      temperature: number;
      maxTokens: number;
    },
    detectedLanguage: string,
  ): Promise<string> {
    if (!cfg.model || !cfg.baseUrl || !cfg.apiKey) {
      return '';
    }

    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: Number.isFinite(cfg.temperature) ? cfg.temperature : 0.3,
          max_tokens: Number.isFinite(cfg.maxTokens) ? cfg.maxTokens : 512,
          messages: [
            {
              role: 'system',
              content:
                `${cfg.systemPrompt}\n` +
                `必须使用与用户输入相同的语言回复，不要切换为中文或其他语言。` +
                `当前用户语言: ${this.languageLabel(detectedLanguage)}。`,
            },
            {
              role: 'user',
              content: JSON.stringify({
                conversationId: input.conversationId,
                storeId: input.storeId,
                channel: input.channel,
                text: input.text,
              }),
            },
          ],
        }),
        signal: ctrl.signal,
      });

      clearTimeout(timer);

      if (!response.ok) return '';

      const data: any = await response.json();
      const candidate = data?.choices?.[0]?.message?.content ?? '';
      return String(candidate || '').trim();
    } catch {
      return '';
    }
  }

  private fallbackReply(cfg: { fallbackText: string }, detectedLanguage: string): string {
    if (cfg.fallbackText) {
      return cfg.fallbackText;
    }

    const templates: Record<string, string> = {
      'zh-CN': '您好，已收到您的消息。我是智能客服助手，请提供订单号、商品名和具体诉求，我会尽快为您处理。',
      'en-US': 'Hello, we received your message. I am your support assistant. Please share your order number, product name, and request, and I will handle it as soon as possible.',
      'th-TH': 'สวัสดี เราได้รับข้อความของคุณแล้ว ฉันคือผู้ช่วยบริการลูกค้า กรุณาแจ้งหมายเลขคำสั่งซื้อ ชื่อสินค้า และรายละเอียดปัญหา แล้วฉันจะรีบดำเนินการให้',
      'vi-VN': 'Xin chào, chúng tôi đã nhận được tin nhắn của bạn. Tôi là trợ lý chăm sóc khách hàng. Vui lòng cung cấp mã đơn hàng, tên sản phẩm và yêu cầu cụ thể, tôi sẽ xử lý sớm nhất.',
      'ms-MY': 'Hai, kami telah menerima mesej anda. Saya pembantu khidmat pelanggan. Sila berikan nombor pesanan, nama produk dan permintaan anda, saya akan bantu secepat mungkin.',
      'id-ID': 'Halo, kami sudah menerima pesan Anda. Saya asisten layanan pelanggan. Mohon kirim nomor pesanan, nama produk, dan kebutuhan Anda, saya akan segera membantu.',
      'tl-PH': 'Hello, natanggap na namin ang mensahe mo. Ako ang customer support assistant. Pakibigay ang order number, pangalan ng produkto, at ang concern mo para maasikaso ko agad.',
    };

    return templates[detectedLanguage] || templates['en-US'];
  }

  private async enforceReplyLanguage(replyText: string, detectedLanguage: string): Promise<string> {
    const text = String(replyText || '').trim();
    if (!text) return '';

    const replyLanguage = this.detectInputLanguage(text);
    if (replyLanguage === detectedLanguage) {
      return text;
    }

    try {
      const translated = await this.translationService.translate(text, detectedLanguage, replyLanguage);
      const normalized = String(translated || '').trim();
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'LANGUAGE_ENFORCED',
        message: '智能体回复语种已强制对齐',
        detail: {
          from: replyLanguage,
          to: detectedLanguage,
          translated: Boolean(normalized),
        },
      });
      return normalized || text;
    } catch {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'LANGUAGE_ENFORCE_FAILED',
        message: '智能体回复语种对齐失败，保留原文',
        detail: {
          from: replyLanguage,
          to: detectedLanguage,
        },
      });
      return text;
    }
  }

  private detectInputLanguage(text: string): string {
    const raw = String(text || '').trim();
    if (!raw) return 'en-US';
    const lower = raw.toLowerCase();

    if (/[^\x00-\x7F]/.test(raw)) {
      if (/[\u4e00-\u9fff]/.test(raw)) return 'zh-CN';
      if (/[\u0e00-\u0e7f]/.test(raw)) return 'th-TH';
      if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(raw)) return 'vi-VN';
      if (/[\u1000-\u109f]/.test(raw)) return 'my-MM';
      if (/[\u1780-\u17ff]/.test(raw)) return 'km-KH';
      if (/[\u0e80-\u0eff]/.test(raw)) return 'lo-LA';
    }

    if (/(\bkumusta\b|\bsalamat\b|\bpo\b|\bopo\b)/.test(lower)) return 'tl-PH';
    if (/(\bapa\b|\bboleh\b|\bterima kasih\b|\bpesanan\b)/.test(lower)) return 'ms-MY';
    if (/(\bharga\b|\bpesanan\b|\bkirim\b|\bproduk\b)/.test(lower)) return 'id-ID';
    if (/(\bxin chao\b|\bcam on\b|\bdon hang\b)/.test(lower)) return 'vi-VN';

    return 'en-US';
  }

  private languageLabel(code: string): string {
    const labels: Record<string, string> = {
      'zh-CN': '简体中文',
      'en-US': 'English',
      'th-TH': 'ไทย',
      'vi-VN': 'Tiếng Việt',
      'ms-MY': 'Bahasa Melayu',
      'id-ID': 'Bahasa Indonesia',
      'tl-PH': 'Filipino',
      'my-MM': 'မြန်မာဘာသာ',
      'km-KH': 'ខ្មែរ',
      'lo-LA': 'ລາວ',
    };
    return labels[code] || code;
  }
}
