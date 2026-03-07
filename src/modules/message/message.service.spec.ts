import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MessageService } from './message.service';
import { Message } from './message.entity';
import { ConversationService } from '../conversation/conversation.service';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateService } from './template/message.template.service';
import { EventsService } from '../events/events.service';
import { AutoReplyService } from './auto-reply.service';

describe('MessageService', () => {
  let service: MessageService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessageService,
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
