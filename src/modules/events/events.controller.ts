import { Controller, Sse, UseGuards } from '@nestjs/common';
import { interval, map, merge, Observable } from 'rxjs';
import { EventsService } from './events.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller({ path: 'events', version: '1' })
@UseGuards(JwtAuthGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Sse()
  sse(): Observable<MessageEvent> {
    // 每 15 秒发一次 ping，确保 curl/浏览器都能看到“连接活着”
    const heartbeat$ = interval(15000).pipe(
      map(() => ({ type: 'ping' as const })),
    );

    return merge(this.events.asObservable(), heartbeat$).pipe(
      map((data) => ({ data }) as MessageEvent),
    );
  }
}
