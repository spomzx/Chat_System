declare module 'class-validator';
declare module 'dotenv';

declare module 'bullmq' {
  export type ConnectionOptions = any;

  export class Queue<T = any> {
    constructor(name: string, options?: any);
    add(name: string, data: T, options?: any): Promise<any>;
    getWaitingCount(): Promise<number>;
    getActiveCount(): Promise<number>;
    getCompletedCount(): Promise<number>;
    getFailedCount(): Promise<number>;
    getDelayedCount(): Promise<number>;
    close(): Promise<void>;
  }

  export class Worker<T = any> {
    constructor(name: string, processor: (job: any) => Promise<T>, options?: any);
    on(event: string, listener: (...args: any[]) => void): this;
    close(): Promise<void>;
  }
}
