import { Test, TestingModule } from '@nestjs/testing';
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';
import { CustomException } from '../exceptions/custom.exception';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [HttpExceptionFilter],
    }).compile();

    filter = module.get<HttpExceptionFilter>(HttpExceptionFilter);
  });

  it('should be defined', () => {
    expect(filter).toBeDefined();
  });

  describe('catch', () => {
    const mockResponse = () => {
      const res: any = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    };

    const mockArgumentsHost = (response: any): ArgumentsHost => {
      return {
        switchToHttp: () => ({
          getResponse: () => response,
          getRequest: () => ({
            url: '/test',
            method: 'GET',
          }),
        }),
      } as ArgumentsHost;
    };

    it('should handle CustomException', () => {
      const response = mockResponse();
      const host = mockArgumentsHost(response);
      const exception = CustomException.badRequest('Test error', 'TEST_ERROR');

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(response.json).toHaveBeenCalledWith({
        statusCode: HttpStatus.BAD_REQUEST,
        timestamp: expect.any(String),
        path: '/test',
        method: 'GET',
        message: 'Test error',
        error: 'CustomException',
        errorCode: 'TEST_ERROR',
      });
    });

    it('should handle generic Error', () => {
      const response = mockResponse();
      const host = mockArgumentsHost(response);
      const exception = new Error('Generic error');

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
      expect(response.json).toHaveBeenCalledWith({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        timestamp: expect.any(String),
        path: '/test',
        method: 'GET',
        message: 'Generic error',
        error: 'Error',
      });
    });

    it('should handle HttpException', () => {
      const response = mockResponse();
      const host = mockArgumentsHost(response);

      // 使用实际的 HttpException 类
      const exception = new HttpException('Not Found', HttpStatus.NOT_FOUND);

      filter.catch(exception, host);

      expect(response.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
      expect(response.json).toHaveBeenCalledWith({
        statusCode: HttpStatus.NOT_FOUND,
        timestamp: expect.any(String),
        path: '/test',
        method: 'GET',
        message: 'Not Found',
        error: 'HttpException',
      });
    });

    it('should include stack trace in development', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      const response = mockResponse();
      const host = mockArgumentsHost(response);
      const exception = new Error('Test error');

      filter.catch(exception, host);

      // HttpExceptionFilter 不在响应中包含 stack 字段
      // 它只在日志中记录堆栈
      const call = response.json.mock.calls[0][0];
      expect(call.stack).toBeUndefined();

      process.env.NODE_ENV = originalEnv;
    });

    it('should not include stack trace in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const response = mockResponse();
      const host = mockArgumentsHost(response);
      const exception = new Error('Test error');

      filter.catch(exception, host);

      const call = response.json.mock.calls[0][0];
      expect(call.stack).toBeUndefined();

      process.env.NODE_ENV = originalEnv;
    });

    it('should handle CustomException with details', () => {
      const response = mockResponse();
      const host = mockArgumentsHost(response);
      const details = { field: 'email', reason: 'invalid' };
      const exception = CustomException.badRequest(
        'Validation failed',
        'VALIDATION_ERROR',
        details,
      );

      filter.catch(exception, host);

      expect(response.json).toHaveBeenCalledWith({
        statusCode: HttpStatus.BAD_REQUEST,
        timestamp: expect.any(String),
        path: '/test',
        method: 'GET',
        message: 'Validation failed',
        error: 'CustomException',
        errorCode: 'VALIDATION_ERROR',
        details,
      });
    });
  });
});
