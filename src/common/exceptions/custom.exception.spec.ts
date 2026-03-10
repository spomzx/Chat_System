import { HttpStatus } from '@nestjs/common';
import { CustomException } from './custom.exception';

describe('CustomException', () => {
  describe('constructor', () => {
    it('should create a CustomException with default values', () => {
      const exception = new CustomException({
        message: 'Test error',
      });
      expect(exception).toBeInstanceOf(CustomException);
      expect(exception.message).toBe('Test error');
      expect(exception.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(exception.errorCode).toBe('CUSTOM_ERROR');
      expect(exception.details).toBeUndefined();
    });

    it('should create a CustomException with custom status code', () => {
      const exception = new CustomException({
        message: 'Not found',
        statusCode: HttpStatus.NOT_FOUND,
      });
      expect(exception.getStatus()).toBe(HttpStatus.NOT_FOUND);
    });

    it('should create a CustomException with custom error code', () => {
      const exception = new CustomException({
        message: 'Validation failed',
        errorCode: 'VALIDATION_ERROR',
        statusCode: HttpStatus.BAD_REQUEST,
      });
      expect(exception.errorCode).toBe('VALIDATION_ERROR');
    });

    it('should create a CustomException with additional details', () => {
      const details = { resourceId: '123', attemptedAction: 'create' };
      const exception = new CustomException({
        message: 'Conflict',
        errorCode: 'CONFLICT_ERROR',
        statusCode: HttpStatus.CONFLICT,
        details,
      });
      expect(exception.details).toEqual(details);
    });
  });

  describe('badRequest', () => {
    it('should create a 400 Bad Request exception', () => {
      const exception = CustomException.badRequest('Invalid input');
      expect(exception.getStatus()).toBe(HttpStatus.BAD_REQUEST);
      expect(exception.message).toBe('Invalid input');
      expect(exception.errorCode).toBe('BAD_REQUEST');
    });

    it('should create a 400 Bad Request exception with custom error code', () => {
      const exception = CustomException.badRequest(
        'Invalid input',
        'INVALID_INPUT',
      );
      expect(exception.errorCode).toBe('INVALID_INPUT');
    });

    it('should create a 400 Bad Request exception with details', () => {
      const details = { field: 'email', reason: 'invalid format' };
      const exception = CustomException.badRequest(
        'Invalid input',
        'INVALID_INPUT',
        details,
      );
      expect(exception.details).toEqual(details);
    });
  });

  describe('unauthorized', () => {
    it('should create a 401 Unauthorized exception', () => {
      const exception = CustomException.unauthorized('Authentication required');
      expect(exception.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
      expect(exception.message).toBe('Authentication required');
      expect(exception.errorCode).toBe('UNAUTHORIZED');
    });
  });

  describe('forbidden', () => {
    it('should create a 403 Forbidden exception', () => {
      const exception = CustomException.forbidden('Insufficient permissions');
      expect(exception.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(exception.message).toBe('Insufficient permissions');
      expect(exception.errorCode).toBe('FORBIDDEN');
    });
  });

  describe('notFound', () => {
    it('should create a 404 Not Found exception', () => {
      const exception = CustomException.notFound('Resource not found');
      expect(exception.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(exception.message).toBe('Resource not found');
      expect(exception.errorCode).toBe('NOT_FOUND');
    });
  });

  describe('conflict', () => {
    it('should create a 409 Conflict exception', () => {
      const exception = CustomException.conflict('Resource already exists');
      expect(exception.getStatus()).toBe(HttpStatus.CONFLICT);
      expect(exception.message).toBe('Resource already exists');
      expect(exception.errorCode).toBe('CONFLICT');
    });
  });

  describe('internalServerError', () => {
    it('should create a 500 Internal Server Error exception', () => {
      const exception = CustomException.internalServerError(
        'Something went wrong',
      );
      expect(exception.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(exception.message).toBe('Something went wrong');
      expect(exception.errorCode).toBe('INTERNAL_SERVER_ERROR');
    });
  });

  describe('getResponse', () => {
    it('should return response with timestamp', () => {
      const exception = new CustomException({
        message: 'Test error',
      });
      const response = exception.getResponse() as {
        message: string;
        errorCode: string;
        timestamp: string;
        details?: unknown;
      };
      expect(response.message).toBe('Test error');
      expect(response.errorCode).toBe('CUSTOM_ERROR');
      expect(response.timestamp).toBeDefined();
      expect(new Date(response.timestamp).getTime()).not.toBeNaN();
    });

    it('should include details in response when provided', () => {
      const details = { field: 'email' };
      const exception = new CustomException({
        message: 'Validation failed',
        details,
      });
      const response = exception.getResponse() as {
        message: string;
        errorCode: string;
        timestamp: string;
        details?: unknown;
      };
      expect(response.details).toEqual(details);
    });
  });
});
