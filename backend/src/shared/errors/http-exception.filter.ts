import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { InvalidInputError, NotFoundError } from './application-errors.js';

/** Converte os erros de aplicação em 404 e 400, no mesmo formato das exceções do NestJS. */
@Catch()
export class ApplicationErrorFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const status = exception instanceof NotFoundError ? HttpStatus.NOT_FOUND : exception instanceof InvalidInputError ? HttpStatus.BAD_REQUEST : null;
    if (status === null) return super.catch(exception, host);
    const res = host.switchToHttp().getResponse<Response>();
    res.status(status).json({ statusCode: status, message: (exception as Error).message, error: status === 404 ? 'Not Found' : 'Bad Request' });
  }
}
