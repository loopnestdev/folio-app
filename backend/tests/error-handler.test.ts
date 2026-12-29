import express from 'express';
import multer from 'multer';
import request from 'supertest';

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.NODE_ENV = 'test';
delete process.env.ORIGIN_AUTH_SECRET;

jest.mock('../src/lib/supabase', () => ({ supabase: {} }));

import { app } from '../src/app';
import { errorHandler, errorMessage, errorStatus } from '../src/middleware/errorHandler';

describe('errorStatus', () => {
  it('uses a 4xx status or statusCode (body-parser / http-errors)', () => {
    expect(errorStatus({ status: 400 })).toBe(400);
    expect(errorStatus({ statusCode: 413 })).toBe(413);
    expect(errorStatus({ status: 415, statusCode: 415 })).toBe(415);
    expect(errorStatus({ status: 499 })).toBe(499);
  });

  it('prefers status over statusCode', () => {
    expect(errorStatus({ status: 400, statusCode: 413 })).toBe(400);
  });

  it('maps multer LIMIT_FILE_SIZE to 413 and its other limits to 400', () => {
    expect(errorStatus(new multer.MulterError('LIMIT_FILE_SIZE'))).toBe(413);
    expect(errorStatus(new multer.MulterError('LIMIT_UNEXPECTED_FILE'))).toBe(400);
    expect(errorStatus(new multer.MulterError('LIMIT_FILE_COUNT'))).toBe(400);
  });

  it('keeps 500 for errors without a client-error status', () => {
    expect(errorStatus(new Error('boom'))).toBe(500);
    expect(errorStatus({ status: 500 })).toBe(500);
    expect(errorStatus({ status: 503 })).toBe(500);
    expect(errorStatus({ status: 302 })).toBe(500);
    expect(errorStatus({ status: 399 })).toBe(500);
    expect(errorStatus({ status: 600 })).toBe(500);
  });

  it('ignores non-integer or non-number statuses', () => {
    expect(errorStatus({ status: '400' })).toBe(500);
    expect(errorStatus({ status: 400.5 })).toBe(500);
    expect(errorStatus({ status: NaN })).toBe(500);
    expect(errorStatus({ status: null })).toBe(500);
  });

  it('treats non-object throws as 500', () => {
    expect(errorStatus(undefined)).toBe(500);
    expect(errorStatus(null)).toBe(500);
    expect(errorStatus('oops')).toBe(500);
    expect(errorStatus(404)).toBe(500);
  });
});

describe('errorMessage', () => {
  it('uses fixed messages for client errors, not the raw error text', () => {
    const parse = { status: 400, type: 'entity.parse.failed', message: 'Unexpected token s in JSON: {"secret"' };
    expect(errorMessage(parse, 400)).toBe('Malformed request body');
    expect(errorMessage({ status: 413, type: 'entity.too.large' }, 413)).toBe('Request body too large');
    expect(errorMessage({ status: 415 }, 415)).toBe('Unsupported media type');
    expect(errorMessage(new multer.MulterError('LIMIT_FILE_SIZE'), 413)).toBe('File too large');
    expect(errorMessage({ status: 404 }, 404)).toBe('Not Found');
  });

  it('returns the real message for 5xx outside production', () => {
    expect(errorMessage(new Error('db exploded'), 500)).toBe('db exploded');
    expect(errorMessage('not an error', 500)).toBe('Internal server error');
  });
});

describe('error handler on the app', () => {
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('answers malformed JSON with 400 and no parser detail', async () => {
    const res = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"password": "hunter2", oops');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed request body' });
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('answers a JSON body over the 10mb limit with 413', async () => {
    const big = JSON.stringify({ pad: 'x'.repeat(11 * 1024 * 1024) });
    const res = await request(app).post('/api/anything').set('Content-Type', 'application/json').send(big);
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body too large' });
    expect(error).not.toHaveBeenCalled();
  });

  it('answers an unsupported content encoding with 415', async () => {
    const res = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'bogus')
      .send('{}');
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: 'Unsupported content encoding' });
  });

  it('does not leak stack traces or file paths in any client error body', async () => {
    const res = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{bad');
    const text = JSON.stringify(res.body);
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(text).not.toMatch(/stack|node_modules|\bat \w/);
  });
});

describe('errorHandler (isolated app)', () => {
  let error: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  function build() {
    const a = express();
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 } });
    a.post('/upload', upload.single('file'), (_req, res) => {
      res.json({ ok: true });
    });
    a.get('/boom', () => {
      throw new Error('secret db detail');
    });
    a.get('/boom-stack', () => {
      const e = new Error('oops');
      e.stack = 'Error: oops\n    at /srv/app/src/secret.ts:1:1';
      throw e;
    });
    a.get('/teapot', () => {
      throw Object.assign(new Error('nope'), { status: 418 });
    });
    a.use(errorHandler);
    return a;
  }

  it('answers a multer LIMIT_FILE_SIZE upload with 413', async () => {
    const res = await request(build()).post('/upload').attach('file', Buffer.alloc(100), 'big.pdf');
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'File too large' });
    expect(error).not.toHaveBeenCalled();
  });

  it('lets a file under the limit through', async () => {
    const res = await request(build()).post('/upload').attach('file', Buffer.alloc(5), 'ok.pdf');
    expect(res.status).toBe(200);
  });

  it('keeps an unknown error as 500 and logs it at error level', async () => {
    const res = await request(build()).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'secret db detail' });
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('never puts the stack in the body', async () => {
    const res = await request(build()).get('/boom-stack');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret.ts');
    expect(JSON.stringify(res.body)).not.toContain('    at ');
  });

  it('passes other 4xx statuses through with a generic message', async () => {
    const res = await request(build()).get('/teapot');
    expect(res.status).toBe(418);
    expect(res.body).toEqual({ error: "I'm a Teapot" });
  });
});
