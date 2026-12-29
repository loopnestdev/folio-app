import type { NextFunction, Request, Response } from 'express';
import { STATUS_CODES } from 'http';
import { env } from '../config/env';

// Safe, fixed client-facing messages, never the raw parser text (it can echo a snippet of the request body)
const MESSAGE_BY_TYPE: Record<string, string> = {
  'entity.parse.failed': 'Malformed request body',
  'entity.too.large': 'Request body too large',
  'encoding.unsupported': 'Unsupported content encoding',
  'charset.unsupported': 'Unsupported charset',
};

const MESSAGE_BY_STATUS: Record<number, string> = {
  400: 'Bad request',
  413: 'Request body too large',
  415: 'Unsupported media type',
};

function isClientErrorStatus(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 400 && value <= 499;
}

// errorStatus:
//   - Picks the HTTP status for an error thrown or passed to next() anywhere in the app
//   - body-parser / http-errors carry it as status or statusCode (400 bad JSON, 413 too large, 415 unsupported)
//   - multer's LIMIT_FILE_SIZE is 413; its other limit errors are client mistakes, so 400
//   - Anything without a 400-499 status (including non-Error throws) is a 500
export function errorStatus(err: unknown): number {
  if (typeof err !== 'object' || err === null) return 500;
  const e = err as { status?: unknown; statusCode?: unknown; code?: unknown; name?: unknown };
  if (isClientErrorStatus(e.status)) return e.status;
  if (isClientErrorStatus(e.statusCode)) return e.statusCode;
  if (e.name === 'MulterError' && typeof e.code === 'string') {
    return e.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  }
  return 500;
}

// errorMessage:
//   - 4xx responses get a fixed safe message, never the raw error text
//   - 5xx keeps the existing behaviour: the real message outside production, a generic one in production
export function errorMessage(err: unknown, status: number): string {
  if (status >= 500) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return env.NODE_ENV === 'production' ? 'Internal server error' : message;
  }
  const e = (err ?? {}) as { type?: unknown; code?: unknown };
  if (e.code === 'LIMIT_FILE_SIZE') return 'File too large';
  if (typeof e.type === 'string' && MESSAGE_BY_TYPE[e.type]) return MESSAGE_BY_TYPE[e.type];
  return MESSAGE_BY_STATUS[status] ?? STATUS_CODES[status] ?? 'Bad request';
}

// Global error handler (must stay registered last, with 4 arguments so Express treats it as one)
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  const status = errorStatus(err);
  if (status >= 500) {
    console.error(err);
  } else {
    // Client mistakes are not server faults: one warn line, no stack
    console.warn(`${req.method} ${req.path} -> ${status}: ${errorMessage(err, status)}`);
  }
  res.status(status).json({ error: errorMessage(err, status) });
}
