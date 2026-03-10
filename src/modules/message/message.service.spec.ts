import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MessageService } from './message.service';
import { Message } from './message.entity';
import { ConversationService } from '../conversation/conversation.service';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateService } from './template/message.template.service';
import { EventsService } from '../events/events.service';
import { AutoReplyService } from './auto-reply.service';
import { AgentService } from '../agent/agent.service';
import { LogsService } from '../logs/logs.service';

describe('MessageService', () => {
  let service: MessageService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessageService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              const config: Record<string, any> = {
                AUTO_REPLY_ENABLED: false,
                AUTO_REPLY_DELAY_MS: 0,
                AUTO_REPLY_DEFAULT_TEXT:
                  '您好，已收到您的消息，我们会尽快回复您。',
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
        {
          provide: ConversationService,
          useValue: {
            appendMessage: jest.fn(),
          },
        },
        {
          provide: ChannelAdapterManager,
          useValue: {
            getAdapter: jest.fn(),
          },
        },
        {
          provide: MessageTemplateService,
          useValue: {
            renderTemplate: jest.fn(),
          },
        },
        {
          provide: EventsService,
          useValue: {
            emit: jest.fn(),
          },
        },
        {
          provide: AutoReplyService,
          useValue: {
            testMatch: jest.fn(),
          },
        },
        {
          provide: AgentService,
          useValue: {
            generateReply: jest.fn(),
          },
        },
        {
          provide: LogsService,
          useValue: {
            logUserUsageStep: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Message),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<MessageService>(MessageService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
