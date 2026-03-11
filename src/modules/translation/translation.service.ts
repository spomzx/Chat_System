import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';

type TranslationProviderName = 'baidu' | 'google' | 'libre' | 'mymemory';

type TranslationProviderMetric = {
  attempts: number;
  success: number;
  failures: number;
  timeouts: number;
};

type ResolvedTranslationProvider = TranslationProviderName | 'auto';

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);
  private readonly startedAt = Date.now();

  private readonly provider = (
    process.env.TRANSLATION_PROVIDER || 'auto'
  ).toLowerCase();

  private totalRequests = 0;
  private totalSuccess = 0;
  private totalFailures = 0;
  private fallbackSuccess = 0;
  private lowQualityRejected = 0;

  private readonly providerMetrics: Record<
    TranslationProviderName,
    TranslationProviderMetric
  > = {
    baidu: { attempts: 0, success: 0, failures: 0, timeouts: 0 },
    google: { attempts: 0, success: 0, failures: 0, timeouts: 0 },
    libre: { attempts: 0, success: 0, failures: 0, timeouts: 0 },
    mymemory: { attempts: 0, success: 0, failures: 0, timeouts: 0 },
  };

  private readonly baiduConfig = {
    appId: process.env.BAIDU_APPID || '',
    appKey: process.env.BAIDU_KEY || '',
    endpoint:
      process.env.BAIDU_ENDPOINT ||
      'https://fanyi-api.baidu.com/api/trans/vip/translate',
  };

  private readonly libreConfig = {
    endpoint:
      process.env.LIBRETRANSLATE_ENDPOINT || 'http://127.0.0.1:5000/translate',
    apiKey: process.env.LIBRETRANSLATE_API_KEY || '',
  };

  private readonly libreFallbackEndpoints = Array.from(
    new Set([
      this.libreConfig.endpoint,
      'https://translate.argosopentech.com/translate',
      'https://libretranslate.de/translate',
    ]),
  );

  private readonly appToBaiduCode: Record<string, string> = {
    auto: 'auto',
    'zh-CN': 'zh',
    'en-US': 'en',
    'th-TH': 'th',
    'vi-VN': 'vie',
    'ms-MY': 'ms',
    'tl-PH': 'fil',
    'id-ID': 'id',
    'my-MM': 'bur',
    'km-KH': 'km',
    'lo-LA': 'lo',
  };

  private readonly appToLibreCode: Record<string, string> = {
    auto: 'auto',
    'zh-CN': 'zh',
    'en-US': 'en',
    'th-TH': 'th',
    'vi-VN': 'vi',
    'ms-MY': 'ms',
    'tl-PH': 'tl',
    'id-ID': 'id',
    'my-MM': 'my',
    'km-KH': 'km',
    'lo-LA': 'lo',
  };

  private readonly appToMyMemoryCode: Record<string, string> = {
    auto: 'auto',
    'zh-CN': 'zh-CN',
    'en-US': 'en',
    'th-TH': 'th',
    'vi-VN': 'vi',
    'ms-MY': 'ms',
    'tl-PH': 'tl',
    'id-ID': 'id',
    'my-MM': 'my',
    'km-KH': 'km',
    'lo-LA': 'lo',
  };

  private readonly appToGoogleCode: Record<string, string> = {
    auto: 'auto',
    'zh-CN': 'zh-CN',
    'en-US': 'en',
    'th-TH': 'th',
    'vi-VN': 'vi',
    'ms-MY': 'ms',
    'tl-PH': 'tl',
    'id-ID': 'id',
    'my-MM': 'my',
    'km-KH': 'km',
    'lo-LA': 'lo',
  };

  private readonly directPhraseGlossary: Record<string, string> = {
    'th-TH->zh-CN::สางสีขาวมา': '白鸽在这里。',
    'th-TH->zh-CN::สวัสดีคะ': '你好',
  };

  private readonly outputPhraseReplacements: Array<{
    source: string;
    target: string;
    from: string;
    to: string;
  }> = [
    {
      source: 'th-TH',
      target: 'zh-CN',
      from: '白歌在这里。',
      to: '白鸽在这里。',
    },
    {
      source: 'th-TH',
      target: 'zh-CN',
      from: '一张白卡来了。',
      to: '白鸽在这里。',
    },
  ];

  async translate(
    text: string,
    targetLanguage: string,
    sourceLanguage = 'auto',
    preferredProvider = '',
  ): Promise<string> {
    this.totalRequests += 1;

    const input = (text || '').trim();
    if (!input) return '';

    const requestStartedAt = Date.now();

    const normalizedTarget = this.normalizeAppLanguage(targetLanguage);
    const normalizedSource = this.normalizeAppLanguage(sourceLanguage);

    if (
      normalizedTarget !== 'auto' &&
      normalizedSource !== 'auto' &&
      normalizedTarget === normalizedSource
    ) {
      return input;
    }

    const directOverride = this.getDirectPhraseOverride(
      input,
      normalizedSource,
      normalizedTarget,
    );
    if (directOverride) {
      return directOverride;
    }

    try {
      const candidates: Array<{
        provider: TranslationProviderName;
        run: () => Promise<string>;
      }> = [];
      const requestedProviderRaw = String(preferredProvider || '').trim();
      const requestedProvider = this.resolveProvider(requestedProviderRaw);
      const hasRequestedProvider = Boolean(
        requestedProviderRaw && requestedProvider !== 'auto',
      );
      const activeProvider: ResolvedTranslationProvider = hasRequestedProvider
        ? requestedProvider
        : this.resolveProvider(this.provider);

      if (activeProvider === 'baidu') {
        candidates.push({
          provider: 'baidu',
          run: () =>
            this.translateWithBaidu(input, normalizedTarget, normalizedSource),
        });
      } else if (activeProvider === 'libre') {
        candidates.push({
          provider: 'libre',
          run: () =>
            this.translateWithLibre(input, normalizedTarget, normalizedSource),
        });
      } else if (activeProvider === 'google') {
        candidates.push({
          provider: 'google',
          run: () =>
            this.translateWithGooglePublic(
              input,
              normalizedTarget,
              normalizedSource,
            ),
        });
      } else if (activeProvider === 'mymemory') {
        candidates.push({
          provider: 'mymemory',
          run: () =>
            this.translateWithMyMemory(
              input,
              normalizedTarget,
              normalizedSource,
            ),
        });
      } else {
        if (this.baiduConfig.appId && this.baiduConfig.appKey) {
          candidates.push({
            provider: 'baidu',
            run: () =>
              this.translateWithBaidu(
                input,
                normalizedTarget,
                normalizedSource,
              ),
          });
        }
        candidates.push({
          provider: 'google',
          run: () =>
            this.translateWithGooglePublic(
              input,
              normalizedTarget,
              normalizedSource,
            ),
        });
        candidates.push({
          provider: 'libre',
          run: () =>
            this.translateWithLibre(input, normalizedTarget, normalizedSource),
        });
        candidates.push({
          provider: 'mymemory',
          run: () =>
            this.translateWithMyMemory(
              input,
              normalizedTarget,
              normalizedSource,
            ),
        });
      }

      for (let index = 0; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        const providerMetric = this.providerMetrics[candidate.provider];
        providerMetric.attempts += 1;
        const startedAt = Date.now();

        try {
          const result = await candidate.run();
          const cleaned = this.cleanTranslation(result);
          if (!cleaned) {
            continue;
          }

          if (
            this.isLowQualityResult(
              input,
              cleaned,
              normalizedSource,
              normalizedTarget,
            )
          ) {
            this.lowQualityRejected += 1;
            this.logEvent('warn', {
              event: 'translation_low_quality_rejected',
              provider: candidate.provider,
              sourceLanguage: normalizedSource,
              targetLanguage: normalizedTarget,
              elapsedMs: Date.now() - startedAt,
            });
            continue;
          }

          if (cleaned !== input) {
            providerMetric.success += 1;
            this.totalSuccess += 1;
            if (index > 0) {
              this.fallbackSuccess += 1;
            }

            this.logEvent('log', {
              event: 'translation_success',
              provider: candidate.provider,
              sourceLanguage: normalizedSource,
              targetLanguage: normalizedTarget,
              elapsedMs: Date.now() - startedAt,
              totalElapsedMs: Date.now() - requestStartedAt,
              fallback: index > 0,
            });

            this.maybeLogMetricsSummary();
            return this.applyOutputPhraseReplacements(
              cleaned,
              normalizedSource,
              normalizedTarget,
            );
          }
        } catch (error) {
          providerMetric.failures += 1;
          if (this.isTimeoutError(error)) {
            providerMetric.timeouts += 1;
          }

          this.logEvent('warn', {
            event: 'translation_provider_failed',
            provider: candidate.provider,
            sourceLanguage: normalizedSource,
            targetLanguage: normalizedTarget,
            elapsedMs: Date.now() - startedAt,
            timeout: this.isTimeoutError(error),
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      this.totalFailures += 1;
      this.logEvent('warn', {
        event: 'translation_fallback_to_input',
        sourceLanguage: normalizedSource,
        targetLanguage: normalizedTarget,
        totalElapsedMs: Date.now() - requestStartedAt,
      });
      this.maybeLogMetricsSummary();

      return input;
    } catch (error) {
      this.totalFailures += 1;
      this.logEvent('error', {
        event: 'translation_unhandled_error',
        sourceLanguage: normalizedSource,
        targetLanguage: normalizedTarget,
        totalElapsedMs: Date.now() - requestStartedAt,
        error: error instanceof Error ? error.message : String(error),
      });
      this.maybeLogMetricsSummary();
      return input;
    }
  }

  async detectLanguage(text: string): Promise<string> {
    const input = String(text || '').trim();
    if (!input) {
      return 'auto';
    }

    if (/[\u4e00-\u9fff]/.test(input)) {
      return 'zh-CN';
    }
    if (/[\u0E00-\u0E7F]/.test(input)) {
      return 'th-TH';
    }
    if (/[\u0980-\u09FF]/.test(input)) {
      return 'bn-BD';
    }
    if (/[\u3040-\u30FF]/.test(input)) {
      return 'ja-JP';
    }
    if (/[\uAC00-\uD7AF]/.test(input)) {
      return 'ko-KR';
    }

    return 'en-US';
  }

  private isTimeoutError(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false;
    }

    return (
      error.name === 'AbortError' ||
      /timeout|timed out|aborted/i.test(error.message)
    );
  }

  private resolveProvider(provider: string): ResolvedTranslationProvider {
    const normalized = String(provider || '')
      .trim()
      .toLowerCase();
    if (!normalized || normalized === 'auto') return 'auto';
    if (normalized === 'baidu') return 'baidu';
    if (normalized === 'google') return 'google';
    if (normalized === 'libre' || normalized === 'libretranslate')
      return 'libre';
    if (normalized === 'mymemory') return 'mymemory';
    return 'auto';
  }

  private maybeLogMetricsSummary(): void {
    if (this.totalRequests % 50 !== 0) {
      return;
    }

    this.logEvent('log', {
      event: 'translation_metrics_summary',
      totalRequests: this.totalRequests,
      totalSuccess: this.totalSuccess,
      totalFailures: this.totalFailures,
      fallbackSuccess: this.fallbackSuccess,
      lowQualityRejected: this.lowQualityRejected,
      providerMetrics: this.providerMetrics,
    });
  }

  getMetricsSnapshot(): Record<string, unknown> {
    const providerMetrics = Object.fromEntries(
      Object.entries(this.providerMetrics).map(([provider, metric]) => [
        provider,
        { ...metric },
      ]),
    );

    const successRate =
      this.totalRequests > 0
        ? Number((this.totalSuccess / this.totalRequests).toFixed(4))
        : 0;

    return {
      provider: this.provider,
      startedAt: new Date(this.startedAt).toISOString(),
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      totalRequests: this.totalRequests,
      totalSuccess: this.totalSuccess,
      totalFailures: this.totalFailures,
      fallbackSuccess: this.fallbackSuccess,
      lowQualityRejected: this.lowQualityRejected,
      successRate,
      providerMetrics,
    };
  }

  getRedactedMetricsSnapshot(): Record<string, unknown> {
    return {
      startedAt: new Date(this.startedAt).toISOString(),
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      totalRequests: this.totalRequests,
      totalSuccess: this.totalSuccess,
      totalFailures: this.totalFailures,
      fallbackSuccess: this.fallbackSuccess,
      lowQualityRejected: this.lowQualityRejected,
      successRate:
        this.totalRequests > 0
          ? Number((this.totalSuccess / this.totalRequests).toFixed(4))
          : 0,
    };
  }

  private logEvent(
    level: 'log' | 'warn' | 'error',
    payload: Record<string, unknown>,
  ): void {
    const message = JSON.stringify(payload);
    this.logger[level](message);
  }

  private normalizeAppLanguage(language: string): string {
    const code = (language || '').trim();
    if (!code) return 'auto';

    if (this.appToBaiduCode[code]) return code;

    const short = code.toLowerCase();
    const shortMap: Record<string, string> = {
      zh: 'zh-CN',
      en: 'en-US',
      th: 'th-TH',
      vi: 'vi-VN',
      ms: 'ms-MY',
      tl: 'tl-PH',
      fil: 'tl-PH',
      id: 'id-ID',
      my: 'my-MM',
      km: 'km-KH',
      lo: 'lo-LA',
      auto: 'auto',
    };

    return shortMap[short] || 'en-US';
  }

  private async translateWithBaidu(
    text: string,
    targetLanguage: string,
    sourceLanguage: string,
  ): Promise<string> {
    if (!this.baiduConfig.appId || !this.baiduConfig.appKey) {
      throw new Error('Baidu credentials not configured');
    }

    const source = this.appToBaiduCode[sourceLanguage] || 'auto';
    const target = this.appToBaiduCode[targetLanguage] || 'en';
    const salt = Math.floor(Math.random() * 1_000_000_000).toString();
    const sign = this.md5(
      `${this.baiduConfig.appId}${text}${salt}${this.baiduConfig.appKey}`,
    );

    const url = `${this.baiduConfig.endpoint}?q=${encodeURIComponent(text)}&from=${source}&to=${target}&appid=${this.baiduConfig.appId}&salt=${salt}&sign=${sign}`;

    const response = await this.fetchWithTimeout(url, {}, 2200);
    if (!response.ok) {
      throw new Error(`百度翻译API error: ${response.status}`);
    }

    const data = (await response.json()) as {
      trans_result?: Array<{ dst?: string }>;
    };
    if (data.trans_result && data.trans_result[0]?.dst) {
      return data.trans_result[0].dst;
    }

    throw new Error('百度翻译API返回格式错误');
  }

  private async translateWithLibre(
    text: string,
    targetLanguage: string,
    sourceLanguage: string,
  ): Promise<string> {
    const source = this.appToLibreCode[sourceLanguage] || 'auto';
    const target = this.appToLibreCode[targetLanguage] || 'en';

    const body: Record<string, string> = {
      q: text,
      source,
      target,
      format: 'text',
    };

    if (this.libreConfig.apiKey) {
      body.api_key = this.libreConfig.apiKey;
    }

    for (const endpoint of this.libreFallbackEndpoints) {
      try {
        const response = await this.fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
          },
          1400,
        );

        if (!response.ok) {
          continue;
        }

        const data = (await response.json()) as { translatedText?: string };
        if (data.translatedText) {
          return data.translatedText;
        }
      } catch (error) {
        console.warn(
          'LibreTranslate节点失败:',
          endpoint,
          error instanceof Error ? error.message : error,
        );
      }
    }

    throw new Error('LibreTranslate返回格式错误');
  }

  private async translateWithMyMemory(
    text: string,
    targetLanguage: string,
    sourceLanguage: string,
  ): Promise<string> {
    const detectedSource =
      sourceLanguage === 'auto'
        ? this.detectLanguageSimple(text)
        : sourceLanguage;
    const source = this.appToMyMemoryCode[detectedSource] || 'en';
    const target = this.appToMyMemoryCode[targetLanguage] || 'en';

    if (source === target) {
      return text;
    }

    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(source)}|${encodeURIComponent(target)}`;
    const response = await this.fetchWithTimeout(url, {}, 2200);
    if (!response.ok) {
      throw new Error(`MyMemory error: ${response.status}`);
    }

    const data = (await response.json()) as {
      responseData?: { translatedText?: string };
      matches?: Array<{ translation?: string }>;
    };

    const translatedText =
      data.responseData?.translatedText || data.matches?.[0]?.translation;
    if (translatedText && translatedText.trim()) {
      return translatedText;
    }

    throw new Error('MyMemory返回格式错误');
  }

  private async translateWithGooglePublic(
    text: string,
    targetLanguage: string,
    sourceLanguage: string,
  ): Promise<string> {
    const sourceCode = this.appToGoogleCode[sourceLanguage] || 'auto';
    const targetCode = this.appToGoogleCode[targetLanguage] || 'en';

    if (sourceCode !== 'auto' && sourceCode === targetCode) {
      return text;
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceCode)}&tl=${encodeURIComponent(targetCode)}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await this.fetchWithTimeout(url, {}, 1800);
    if (!response.ok) {
      throw new Error(`GooglePublic error: ${response.status}`);
    }

    const data = (await response.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
      throw new Error('GooglePublic返回格式错误');
    }

    const segments = (data[0] as unknown[])
      .filter((item): item is unknown[] => Array.isArray(item))
      .map((item) => String(item[0] || ''))
      .filter(Boolean);

    const translatedText = segments.join('');
    if (translatedText.trim()) {
      return translatedText;
    }

    throw new Error('GooglePublic无有效翻译结果');
  }

  private detectLanguageSimple(text: string): string {
    const raw = (text || '').trim();
    if (!raw) return 'en-US';
    const lower = raw.toLowerCase();

    if (/[\u4e00-\u9fff]/.test(raw)) return 'zh-CN';
    if (/[\u0e00-\u0e7f]/.test(raw)) return 'th-TH';
    if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(raw)) return 'vi-VN';
    if (/[\u1000-\u109f]/.test(raw)) return 'my-MM';
    if (/[\u1780-\u17ff]/.test(raw)) return 'km-KH';
    if (/[\u0e80-\u0eff]/.test(raw)) return 'lo-LA';

    if (/(salamat|kumusta|magkano|ikaw|ako)/.test(lower)) return 'tl-PH';
    if (/(awak|bila|tidak|anda|saya)/.test(lower)) return 'ms-MY';
    if (/(kamu|berapa|dengan|untuk|saya)/.test(lower)) return 'id-ID';

    return 'en-US';
  }

  private md5(str: string): string {
    return createHash('md5').update(str).digest('hex');
  }

  private getDirectPhraseOverride(
    input: string,
    sourceLanguage: string,
    targetLanguage: string,
  ): string | null {
    if (sourceLanguage === 'auto' || targetLanguage === 'auto') {
      return null;
    }

    const key = `${sourceLanguage}->${targetLanguage}::${this.normalizeGlossaryKey(input)}`;
    return this.directPhraseGlossary[key] || null;
  }

  private normalizeGlossaryKey(text: string): string {
    return String(text || '')
      .trim()
      .toLowerCase()
      .replace(/[\s\u3000]+/g, '')
      .replace(/[.,!?;:'"，。！？；：、\-_/()\[\]{}]/g, '');
  }

  private applyOutputPhraseReplacements(
    output: string,
    sourceLanguage: string,
    targetLanguage: string,
  ): string {
    let translated = output;

    for (const rule of this.outputPhraseReplacements) {
      if (
        rule.source === sourceLanguage &&
        rule.target === targetLanguage &&
        translated.includes(rule.from)
      ) {
        translated = translated.replaceAll(rule.from, rule.to);
      }
    }

    return translated;
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private cleanTranslation(text: string): string {
    if (!text) return '';

    const decoded = text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#039;/g, "'");

    return decoded
      .replace(/^[-–—•]+\s*/u, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private isLowQualityResult(
    input: string,
    output: string,
    sourceLanguage: string,
    targetLanguage: string,
  ): boolean {
    if (!output) return true;
    if (output === input) return true;

    if (targetLanguage === 'zh-CN' && !/[\u4e00-\u9fff]/.test(output)) {
      return true;
    }

    if (targetLanguage === 'th-TH' && !/[\u0e00-\u0e7f]/.test(output)) {
      return true;
    }

    if (
      sourceLanguage === 'th-TH' &&
      targetLanguage === 'zh-CN' &&
      /^[A-Za-z0-9\s.,!?'-]+$/.test(output)
    ) {
      return true;
    }

    return false;
  }
}
