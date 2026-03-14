import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutoReplyConfig } from './auto-reply-config.entity';

export type AutoReplyRuntimeConfig = {
  AUTO_REPLY_ENABLED: boolean;
  AUTO_REPLY_CONFIDENCE_THRESHOLD: number;
  AUTO_REPLY_COOLDOWN_SECONDS: number;
  AUTO_REPLY_MAX_PER_CONVERSATION: number;
  AUTO_REPLY_ALLOWED_INTENTS: string[];
  AUTO_REPLY_BLOCKED_INTENTS: string[];
  AUTO_REPLY_WHITELIST_CONVERSATIONS: string[];
  AUTO_REPLY_BLACKLIST_CONVERSATIONS: string[];
  AUTO_REPLY_ALLOWED_CHANNELS: string[];
  AUTO_REPLY_BLOCKED_CHANNELS: string[];
};

type ConfigUpdateInput = Partial<AutoReplyRuntimeConfig>;

const DEFAULT_CONFIG: AutoReplyRuntimeConfig = {
  AUTO_REPLY_ENABLED: false,
  AUTO_REPLY_CONFIDENCE_THRESHOLD: 0.75,
  AUTO_REPLY_COOLDOWN_SECONDS: 30,
  AUTO_REPLY_MAX_PER_CONVERSATION: 3,
  AUTO_REPLY_ALLOWED_INTENTS: ['PRODUCT_KNOWLEDGE'],
  AUTO_REPLY_BLOCKED_INTENTS: ['ORDER_QUERY', 'HUMAN_AGENT'],
  AUTO_REPLY_WHITELIST_CONVERSATIONS: [],
  AUTO_REPLY_BLACKLIST_CONVERSATIONS: [],
  AUTO_REPLY_ALLOWED_CHANNELS: [],
  AUTO_REPLY_BLOCKED_CHANNELS: [],
};

const CONFIG_DESCRIPTIONS: Record<keyof AutoReplyRuntimeConfig, string> = {
  AUTO_REPLY_ENABLED: 'Global auto reply switch',
  AUTO_REPLY_CONFIDENCE_THRESHOLD: 'Minimum confidence score required for auto reply',
  AUTO_REPLY_COOLDOWN_SECONDS: 'Cooldown window per conversation in seconds',
  AUTO_REPLY_MAX_PER_CONVERSATION: 'Max auto reply count allowed per conversation',
  AUTO_REPLY_ALLOWED_INTENTS: 'Allowed intents for auto reply',
  AUTO_REPLY_BLOCKED_INTENTS: 'Blocked intents for auto reply',
  AUTO_REPLY_WHITELIST_CONVERSATIONS: 'Whitelist conversation IDs (if non-empty, only these IDs are allowed)',
  AUTO_REPLY_BLACKLIST_CONVERSATIONS: 'Blacklist conversation IDs',
  AUTO_REPLY_ALLOWED_CHANNELS: 'Allowed channels (if non-empty, only these channels are allowed)',
  AUTO_REPLY_BLOCKED_CHANNELS: 'Blocked channels',
};

@Injectable()
export class AutoReplyConfigService implements OnModuleInit {
  private readonly logger = new Logger(AutoReplyConfigService.name);

  constructor(
    @InjectRepository(AutoReplyConfig)
    private readonly autoReplyConfigRepository: Repository<AutoReplyConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();
  }

  async getConfig(): Promise<AutoReplyRuntimeConfig> {
    const rows = await this.autoReplyConfigRepository.find();
    const map = new Map(rows.map((item) => [item.configKey, item.configValue]));

    return {
      AUTO_REPLY_ENABLED: this.parseBoolean(
        map.get('AUTO_REPLY_ENABLED'),
        DEFAULT_CONFIG.AUTO_REPLY_ENABLED,
      ),
      AUTO_REPLY_CONFIDENCE_THRESHOLD: this.parseNumber(
        map.get('AUTO_REPLY_CONFIDENCE_THRESHOLD'),
        DEFAULT_CONFIG.AUTO_REPLY_CONFIDENCE_THRESHOLD,
      ),
      AUTO_REPLY_COOLDOWN_SECONDS: this.parseIntNumber(
        map.get('AUTO_REPLY_COOLDOWN_SECONDS'),
        DEFAULT_CONFIG.AUTO_REPLY_COOLDOWN_SECONDS,
      ),
      AUTO_REPLY_MAX_PER_CONVERSATION: this.parseIntNumber(
        map.get('AUTO_REPLY_MAX_PER_CONVERSATION'),
        DEFAULT_CONFIG.AUTO_REPLY_MAX_PER_CONVERSATION,
      ),
      AUTO_REPLY_ALLOWED_INTENTS: this.parseArray(
        map.get('AUTO_REPLY_ALLOWED_INTENTS'),
        DEFAULT_CONFIG.AUTO_REPLY_ALLOWED_INTENTS,
      ),
      AUTO_REPLY_BLOCKED_INTENTS: this.parseArray(
        map.get('AUTO_REPLY_BLOCKED_INTENTS'),
        DEFAULT_CONFIG.AUTO_REPLY_BLOCKED_INTENTS,
      ),
      AUTO_REPLY_WHITELIST_CONVERSATIONS: this.parseArray(
        map.get('AUTO_REPLY_WHITELIST_CONVERSATIONS'),
        DEFAULT_CONFIG.AUTO_REPLY_WHITELIST_CONVERSATIONS,
      ),
      AUTO_REPLY_BLACKLIST_CONVERSATIONS: this.parseArray(
        map.get('AUTO_REPLY_BLACKLIST_CONVERSATIONS'),
        DEFAULT_CONFIG.AUTO_REPLY_BLACKLIST_CONVERSATIONS,
      ),
      AUTO_REPLY_ALLOWED_CHANNELS: this.parseArray(
        map.get('AUTO_REPLY_ALLOWED_CHANNELS'),
        DEFAULT_CONFIG.AUTO_REPLY_ALLOWED_CHANNELS,
      ),
      AUTO_REPLY_BLOCKED_CHANNELS: this.parseArray(
        map.get('AUTO_REPLY_BLOCKED_CHANNELS'),
        DEFAULT_CONFIG.AUTO_REPLY_BLOCKED_CHANNELS,
      ),
    };
  }

  async updateConfig(input: ConfigUpdateInput): Promise<AutoReplyRuntimeConfig> {
    const normalized = this.normalizeUpdateInput(input);
    const keys = Object.keys(normalized) as Array<keyof AutoReplyRuntimeConfig>;

    for (const key of keys) {
      const value = normalized[key];
      await this.autoReplyConfigRepository.upsert(
        {
          configKey: key,
          configValue: this.stringifyValue(value),
          description: CONFIG_DESCRIPTIONS[key],
        },
        ['configKey'],
      );
    }

    return this.getConfig();
  }

  async getConfigRows(): Promise<AutoReplyConfig[]> {
    return this.autoReplyConfigRepository.find({
      order: { configKey: 'ASC' },
    });
  }

  private async ensureDefaults(): Promise<void> {
    const existing = await this.autoReplyConfigRepository.find();
    const existingKeys = new Set(existing.map((item) => item.configKey));
    const keys = Object.keys(DEFAULT_CONFIG) as Array<keyof AutoReplyRuntimeConfig>;

    for (const key of keys) {
      if (existingKeys.has(key)) continue;
      await this.autoReplyConfigRepository.save(
        this.autoReplyConfigRepository.create({
          configKey: key,
          configValue: this.stringifyValue(DEFAULT_CONFIG[key]),
          description: CONFIG_DESCRIPTIONS[key],
        }),
      );
      this.logger.log(`AutoReply default config seeded: ${key}`);
    }
  }

  private normalizeUpdateInput(input: ConfigUpdateInput): ConfigUpdateInput {
    const out: ConfigUpdateInput = {};

    if (input.AUTO_REPLY_ENABLED !== undefined) {
      out.AUTO_REPLY_ENABLED = Boolean(input.AUTO_REPLY_ENABLED);
    }
    if (input.AUTO_REPLY_CONFIDENCE_THRESHOLD !== undefined) {
      out.AUTO_REPLY_CONFIDENCE_THRESHOLD = Number(input.AUTO_REPLY_CONFIDENCE_THRESHOLD);
    }
    if (input.AUTO_REPLY_COOLDOWN_SECONDS !== undefined) {
      out.AUTO_REPLY_COOLDOWN_SECONDS = Math.max(0, Number(input.AUTO_REPLY_COOLDOWN_SECONDS));
    }
    if (input.AUTO_REPLY_MAX_PER_CONVERSATION !== undefined) {
      out.AUTO_REPLY_MAX_PER_CONVERSATION = Math.max(0, Number(input.AUTO_REPLY_MAX_PER_CONVERSATION));
    }
    if (input.AUTO_REPLY_ALLOWED_INTENTS !== undefined) {
      out.AUTO_REPLY_ALLOWED_INTENTS = this.normalizeStringArray(input.AUTO_REPLY_ALLOWED_INTENTS);
    }
    if (input.AUTO_REPLY_BLOCKED_INTENTS !== undefined) {
      out.AUTO_REPLY_BLOCKED_INTENTS = this.normalizeStringArray(input.AUTO_REPLY_BLOCKED_INTENTS);
    }
    if (input.AUTO_REPLY_WHITELIST_CONVERSATIONS !== undefined) {
      out.AUTO_REPLY_WHITELIST_CONVERSATIONS = this.normalizeStringArray(
        input.AUTO_REPLY_WHITELIST_CONVERSATIONS,
      );
    }
    if (input.AUTO_REPLY_BLACKLIST_CONVERSATIONS !== undefined) {
      out.AUTO_REPLY_BLACKLIST_CONVERSATIONS = this.normalizeStringArray(
        input.AUTO_REPLY_BLACKLIST_CONVERSATIONS,
      );
    }
    if (input.AUTO_REPLY_ALLOWED_CHANNELS !== undefined) {
      out.AUTO_REPLY_ALLOWED_CHANNELS = this.normalizeStringArray(input.AUTO_REPLY_ALLOWED_CHANNELS);
    }
    if (input.AUTO_REPLY_BLOCKED_CHANNELS !== undefined) {
      out.AUTO_REPLY_BLOCKED_CHANNELS = this.normalizeStringArray(input.AUTO_REPLY_BLOCKED_CHANNELS);
    }

    return out;
  }

  private normalizeStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const cleaned = value
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0);
    return Array.from(new Set(cleaned));
  }

  private stringifyValue(value: unknown): string {
    if (Array.isArray(value)) return JSON.stringify(value);
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return String(value);
  }

  private parseBoolean(raw: string | undefined, fallback: boolean): boolean {
    if (raw === undefined || raw === null) return fallback;
    return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
  }

  private parseNumber(raw: string | undefined, fallback: number): number {
    if (raw === undefined || raw === null || raw === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  private parseIntNumber(raw: string | undefined, fallback: number): number {
    const value = this.parseNumber(raw, fallback);
    return Math.max(0, Math.trunc(value));
  }

  private parseArray(raw: string | undefined, fallback: string[]): string[] {
    if (!raw) return fallback;
    try {
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return fallback;
      return this.normalizeStringArray(arr);
    } catch {
      return fallback;
    }
  }
}
