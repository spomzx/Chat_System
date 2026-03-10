declare module 'winston-daily-rotate-file' {
  import * as winston from 'winston';
  import TransportStream = require('winston-transport');

  interface DailyRotateFileTransportOptions
    extends TransportStream.TransportStreamOptions {
    dirname?: string;
    filename?: string;
    datePattern?: string;
    maxFiles?: string | number;
    level?: string;
  }

  class DailyRotateFile extends TransportStream {
    constructor(options: DailyRotateFileTransportOptions);
  }

  export default DailyRotateFile;
}
