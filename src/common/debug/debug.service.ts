import { Injectable } from '@nestjs/common';

type DebugPayload = {
  stage: string;
  conversationId?: string | null;
  messageId?: string | null;
  input?: unknown;
  decision?: unknown;
  output?: unknown;
};

@Injectable()
export class DebugService {
  private isEnabled(): boolean {
    const raw = String(process.env.DEBUG_MODE || '').trim().toLowerCase();
    return ['1', 'true', 'yes', 'on'].includes(raw);
  }

  log(payload: DebugPayload): void {
    if (!this.isEnabled()) return;

    const envelope = {
      stage: payload.stage,
      conversationId: payload.conversationId ?? null,
      messageId: payload.messageId ?? null,
      input: payload.input ?? null,
      decision: payload.decision ?? null,
      output: payload.output ?? null,
    };

    const seen = new WeakSet<object>();
    const json = JSON.stringify(envelope, (_key, value) => {
      if (typeof value === 'bigint') return value.toString();
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) return '[Circular]';
        seen.add(value as object);
      }
      if (typeof value === 'function') return '[Function]';
      return value;
    });

    console.log(json);
  }
}
