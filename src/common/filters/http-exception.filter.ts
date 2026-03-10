import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { CustomException } from '../exceptions/custom.exception';

export interface ErrorResponse {
  statusCode: number;
  timestamp: string;
  path: string;
  method: string;
  message: string;
  error?: string;
  errorCode?: string;
  details?: unknown;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let error = 'Internal Server Error';
    let errorCode: string | undefined;
    let details: unknown = undefined;

    // 处理自定义异常
    if (exception instanceof CustomException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse() as Record<string, unknown>;
      message = (exceptionResponse.message as string) || exception.message;
      error = exception.name;
      errorCode = exception.errorCode;
      details = exception.details;
    }
    // 处理HTTP异常
    else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (typeof exceptionResponse === 'object') {
        const responseObj = exceptionResponse as Record<string, unknown>;
        message = (responseObj.message as string) || exception.message;
        error = exception.name;
        errorCode = responseObj.errorCode as string;
        details = responseObj;
      } else {
        message = exception.message;
        error = exception.name;
      }
    }
    // 处理普通错误
    else if (exception instanceof Error) {
      message = exception.message;
      error = exception.name;

      // 记录非HTTP异常的错误堆栈
      this.logger.error(
        `Unhandled exception: ${exception.message}`,
        exception.stack,
      );
    } else {
      message = 'Unknown error occurred';
      error = 'UnknownError';
    }

    // 构建错误响应
    const errorResponse: ErrorResponse = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
      error,
    };

    if (errorCode) {
      errorResponse.errorCode = errorCode;
    }

    if (details) {
      errorResponse.details = details;
    }

    // 记录错误（生产环境只记录错误，开发环境记录详细信息）
    const logMessage = `${request.method} ${request.url} - ${status} - ${message}`;
    if (process.env.NODE_ENV !== 'production') {
      this.logger.error(
        logMessage,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.error(logMessage);
    }

    // 发送响应
    response.status(status).json(errorResponse);
  }
}
