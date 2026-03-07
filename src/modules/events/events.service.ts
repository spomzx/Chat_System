import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

export type AppEvent =
  | { type: 'ping' }
  | { type: 'message.new'; conversationId: string }
  | { type: 'message.updated'; conversationId: string; messageId: string }
  | { type: 'stats.updated' }
  | { type: string; [k: string]: any };

@Injectable()
export class EventsService {
  private readonly subject = new Subject<AppEvent>();

  emit(evt: AppEvent) {
    this.subject.next(evt);
  }

  asObservable(): Observable<AppEvent> {
    return this.subject.asObservable();
  }
}
