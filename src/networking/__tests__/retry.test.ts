import { AxiosError, AxiosHeaders } from 'axios';
import { isRetryableError, withRetry, backoffDelay } from '../retry';

const transport = (code: string) => new AxiosError('boom', code);
const http = (status: number, headers: Record<string, string> = {}) =>
  new AxiosError('boom', undefined, undefined, undefined, {
    status,
    statusText: '',
    data: {},
    headers,
    config: { headers: new AxiosHeaders() },
  });

describe('isRetryableError', () => {
  it.each(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN'])(
    'retries %s for any request (it never reached DGII)',
    (code) => {
      expect(isRetryableError(transport(code), 'idempotent')).toBe(true);
      expect(isRetryableError(transport(code), 'unsafe')).toBe(true);
    }
  );

  it.each(['ECONNABORTED', 'ECONNRESET', 'ETIMEDOUT'])(
    'retries %s only for queries, never for a submission',
    (code) => {
      expect(isRetryableError(transport(code), 'idempotent')).toBe(true);
      expect(isRetryableError(transport(code), 'unsafe')).toBe(false);
    }
  );

  it('retries 502/503/504 only for queries and 429 for both', () => {
    for (const status of [502, 503, 504]) {
      expect(isRetryableError(http(status), 'idempotent')).toBe(true);
      expect(isRetryableError(http(status), 'unsafe')).toBe(false);
    }
    expect(isRetryableError(http(429), 'unsafe')).toBe(true);
  });

  it('never retries business or auth errors', () => {
    for (const status of [400, 401, 403, 404, 500]) {
      expect(isRetryableError(http(status), 'idempotent')).toBe(false);
    }
    expect(isRetryableError(new Error('plain'), 'idempotent')).toBe(false);
  });
});

describe('withRetry', () => {
  const fast = { retries: 2, baseDelayMs: 1, maxDelayMs: 5 };

  it('gives up after the configured retries and rethrows the last error', async () => {
    const op = jest.fn().mockRejectedValue(http(503));
    await expect(withRetry(op, 'idempotent', fast)).rejects.toBeInstanceOf(
      AxiosError
    );
    expect(op).toHaveBeenCalledTimes(3);
  });

  it('returns as soon as an attempt succeeds', async () => {
    const op = jest
      .fn()
      .mockRejectedValueOnce(transport('ECONNRESET'))
      .mockResolvedValue('ok');
    await expect(withRetry(op, 'idempotent', fast)).resolves.toBe('ok');
    expect(op).toHaveBeenCalledTimes(2);
  });

  it('honours Retry-After (capped by maxDelayMs)', async () => {
    const onRetry = jest.fn();
    const op = jest
      .fn()
      .mockRejectedValueOnce(http(429, { 'retry-after': '120' }))
      .mockResolvedValue('ok');
    await withRetry(op, 'unsafe', fast, onRetry);
    expect(onRetry).toHaveBeenCalledWith(
      expect.objectContaining({ attempt: 1, delayMs: 5 })
    );
  });

  it('keeps backoff within the ceiling', () => {
    for (let i = 0; i < 50; i++) {
      const d = backoffDelay(10, {
        retries: 3,
        baseDelayMs: 300,
        maxDelayMs: 5000,
      });
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(5000);
    }
  });
});
