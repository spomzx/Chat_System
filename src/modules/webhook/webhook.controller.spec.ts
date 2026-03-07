import { Test, TestingModule } from '@nestjs/testing';
import { WebhookController } from './webhook.controller';
import { MessageService } from '../message/message.service';
import { EventsService } from '../events/events.service';

describe('WebhookController', () => {
  let controller: WebhookController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WebhookController],
      providers: [
        {
          provide: MessageService,
          useValue: {
            ingestInbound: jest.fn(),
          },
        },
        {
          provide: EventsService,
          useValue: {
            emit: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<WebhookController>(WebhookController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
