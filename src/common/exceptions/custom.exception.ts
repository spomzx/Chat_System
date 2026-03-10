import { HttpException, HttpStatus } from '@nestjs/common';

export interface CustomExceptionOptions {
  message: string;
  errorCode?: string;
  details?: unknown;
  statusCode?: HttpStatus;
}

export class CustomException extends HttpException {
  public readonly errorCode: string;
  public readonly details: unknown;

  constructor(options: CustomExceptionOptions) {
    const {
      message,
      errorCode = 'CUSTOM_ERROR',
      details,
      statusCode = HttpStatus.BAD_REQUEST,
    } = options;

    const response = {
      message,
      errorCode,
      details,
      timestamp: new Date().toISOString(),
    };

    super(response, statusCode);

    this.errorCode = errorCode;
    this.details = details;
  }

  static badRequest(message: string, errorCode?: string, details?: unknown) {
    return new CustomException({
      message,
      errorCode: errorCode || 'BAD_REQUEST',
      details,
      statusCode: HttpStatus.BAD_REQUEST,
    });
  }

  static unauthorized(message: string, errorCode?: string, details?: unknown) {
    return new CustomException({
      message,
      errorCode: errorCode || 'UNAUTHORIZED',
      details,
      statusCode: HttpStatus.UNAUTHORIZED,
    });
  }

  static forbidden(message: string, errorCode?: string, details?: unknown) {
    return new CustomException({
      message,
      errorCode: errorCode || 'FORBIDDEN',
      details,
      statusCode: HttpStatus.FORBIDDEN,
    });
  }

  static notFound(message: string, errorCode?: string, details?: unknown) {
    return new CustomException({
      message,
      errorCode: errorCode || 'NOT_FOUND',
      details,
      statusCode: HttpStatus.NOT_FOUND,
    });
  }

  static conflict(message: string, errorCode?: string, details?: unknown) {
    return new CustomException({
      message,
      errorCode: errorCode || 'CONFLICT',
      details,
      statusCode: HttpStatus.CONFLICT,
    });
  }

  static internalServerError(
    message: string,
    errorCode?: string,
    details?: unknown,
  ) {
    return new CustomException({
      message,
      errorCode: errorCode || 'INTERNAL_SERVER_ERROR',
      details,
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    });
  }
}
