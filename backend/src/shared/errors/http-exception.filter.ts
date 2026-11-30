import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { ConflictError, InvalidInputError, NotFoundError, UnavailableError } from './application-errors.js';

const STATUS: [new (...a: never[]) => Error, number, string][] = [
  [NotFoundError, HttpStatus.NOT_FOUND, 'Not Found'],
  [InvalidInputError, HttpStatus.BAD_REQUEST, 'Bad Request'],
  [ConflictError, HttpStatus.CONFLICT, 'Conflict'],
  [UnavailableError, HttpStatus.SERVICE_UNAVAILABLE, 'Service Unavailable'],
];

/** Converte os erros de aplicação em 404, 400, 409 e 503, no mesmo formato das exceções do NestJS. */
@Catch()
export class ApplicationErrorFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const hit = STATUS.find(([type]) => exception instanceof type);
    if (!hit) return super.catch(exception, host);
    const res = host.switchToHttp().getResponse<Response>();
    res.status(hit[1]).json({ statusCode: hit[1], message: (exception as Error).message, error: hit[2] });
  }
}
