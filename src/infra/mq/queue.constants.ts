/**
 * Queue Constants - 统一定义所有队列名称和消息类型
 * 避免字符串散落在代码中，便于重构和维护
 */

export const QUEUE_NAMES = {
  TRANSLATION: 'translation_queue',
  MESSAGE_SEND: 'message_send_queue',
} as const;

export const TRANSLATION_JOB_TYPES = {
  TRANSLATE_INBOUND: 'translate_inbound',
  TRANSLATE_OUTBOUND: 'translate_outbound',
} as const;

export const MESSAGE_SEND_JOB_TYPES = {
  SEND_OUTBOUND: 'send_outbound_message',
} as const;

// 重试配置
export const QUEUE_RETRY_CONFIG = {
  TRANSLATION: {
    maxAttempts: 3,
    backoff: { type: 'exponential' as const, delay: 2000 },
  },
  MESSAGE_SEND: {
    maxAttempts: 5,
    backoff: { type: 'exponential' as const, delay: 3000 },
  },
} as const;

// 队列消费者 concurrency（并发数）
export const QUEUE_CONCURRENCY = {
  TRANSLATION: 5,
  MESSAGE_SEND: 10,
} as const;

// 队列默认延迟（毫秒）
export const QUEUE_DEFAULT_DELAY_MS = {
  TRANSLATION: 0,
  MESSAGE_SEND: 0,
} as const;
