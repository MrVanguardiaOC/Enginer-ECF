import { isAxiosError } from 'axios';
import { DgiiApiError } from './DgiiApiError';

/**
 * Cómo se reintenta una petición que falló.
 *
 * Solo se reintentan fallos pasajeros, con espera exponencial y jitter
 * completo, para que muchos clientes no vuelvan a la DGII en el mismo instante.
 */
export interface RetryPolicy {
  /** Intentos extra después del primero. `0` apaga los reintentos. */
  retries: number;
  /** Espera antes del primer reintento, en ms. Se duplica en cada intento. */
  baseDelayMs: number;
  /** Tope de una sola espera, en ms. */
  maxDelayMs: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  retries: 2,
  baseDelayMs: 300,
  maxDelayMs: 5000,
};

/**
 * Si la petición se puede mandar dos veces sin riesgo.
 *
 * - `idempotent`: consultas (GET). Se reintenta cualquier fallo pasajero.
 * - `unsafe`: envíos (e-CF, RFCE, ACECF, ANECF). Un timeout o una conexión
 *   cortada pueden significar que la DGII ya recibió el documento, y un reenvío
 *   se responde `Rechazado` (e-NCF duplicado). Solo se reintentan los fallos que
 *   prueban que la petición nunca llegó a la DGII; para lo demás usa
 *   `ECF.checkDocumentStatus` antes de reenviar.
 */
export type RequestSafety = 'idempotent' | 'unsafe';

/** Errores de transporte ocurridos antes de que un solo byte llegara al servidor. */
const NEVER_SENT_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
]);

/** Errores de transporte que pueden pasar después de mandar la petición. */
const AMBIGUOUS_CODES = new Set([
  'ECONNRESET',
  'ECONNABORTED',
  'ETIMEDOUT',
  'EPIPE',
  'ERR_SOCKET_CONNECTION_TIMEOUT',
  'ERR_NETWORK',
]);

/** Códigos HTTP que significan "intenta más tarde" en una consulta. */
const TRANSIENT_STATUSES = new Set([408, 429, 502, 503, 504]);

const readFailure = (
  err: unknown
): { status?: number; code?: string; retryAfter?: unknown } => {
  if (err instanceof DgiiApiError) {
    const cause = (err as { cause?: unknown }).cause;
    const headers = isAxiosError(cause) ? cause.response?.headers : undefined;
    return {
      status: err.status,
      code: err.code,
      retryAfter: headers?.['retry-after'],
    };
  }
  if (isAxiosError(err)) {
    return {
      status: err.response?.status,
      code: err.code,
      retryAfter: err.response?.headers?.['retry-after'],
    };
  }
  return {};
};

/** Si vale la pena otro intento de `err` para una petición de este tipo. */
export const isRetryableError = (
  err: unknown,
  safety: RequestSafety
): boolean => {
  const { status, code } = readFailure(err);

  if (status === undefined) {
    if (!code) return false;
    if (NEVER_SENT_CODES.has(code)) return true;
    return safety === 'idempotent' && AMBIGUOUS_CODES.has(code);
  }

  // 429 es un "no se procesó, baja la velocidad" explícito.
  if (status === 429) return true;
  return safety === 'idempotent' && TRANSIENT_STATUSES.has(status);
};

/** `Retry-After` en ms (segundos o fecha HTTP), cuando el servidor lo manda. */
const retryAfterMs = (err: unknown): number | undefined => {
  const raw = readFailure(err).retryAfter;
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(String(raw));
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
};

export const backoffDelay = (attempt: number, policy: RetryPolicy): number => {
  const ceiling = Math.min(
    policy.maxDelayMs,
    policy.baseDelayMs * 2 ** attempt
  );
  return Math.round(Math.random() * ceiling);
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Ejecuta `operation` y reintenta los fallos pasajeros según `policy`.
 * El último error se vuelve a lanzar tal cual.
 */
export const withRetry = async <T>(
  operation: (attempt: number) => Promise<T>,
  safety: RequestSafety,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void
): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation(attempt);
    } catch (err) {
      if (attempt >= policy.retries || !isRetryableError(err, safety)) {
        throw err;
      }
      const delayMs = Math.min(
        policy.maxDelayMs,
        retryAfterMs(err) ?? backoffDelay(attempt, policy)
      );
      onRetry?.({ attempt: attempt + 1, delayMs, error: err });
      await sleep(delayMs);
    }
  }
};
