"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withRetry = exports.backoffDelay = exports.isRetryableError = exports.DEFAULT_RETRY_POLICY = void 0;
const axios_1 = require("axios");
const DgiiApiError_1 = require("./DgiiApiError");
exports.DEFAULT_RETRY_POLICY = {
    retries: 2,
    baseDelayMs: 300,
    maxDelayMs: 5000,
};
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
const readFailure = (err) => {
    if (err instanceof DgiiApiError_1.DgiiApiError) {
        const cause = err.cause;
        const headers = (0, axios_1.isAxiosError)(cause) ? cause.response?.headers : undefined;
        return {
            status: err.status,
            code: err.code,
            retryAfter: headers?.['retry-after'],
        };
    }
    if ((0, axios_1.isAxiosError)(err)) {
        return {
            status: err.response?.status,
            code: err.code,
            retryAfter: err.response?.headers?.['retry-after'],
        };
    }
    return {};
};
/** Si vale la pena otro intento de `err` para una petición de este tipo. */
const isRetryableError = (err, safety) => {
    const { status, code } = readFailure(err);
    if (status === undefined) {
        if (!code)
            return false;
        if (NEVER_SENT_CODES.has(code))
            return true;
        return safety === 'idempotent' && AMBIGUOUS_CODES.has(code);
    }
    // 429 es un "no se procesó, baja la velocidad" explícito.
    if (status === 429)
        return true;
    return safety === 'idempotent' && TRANSIENT_STATUSES.has(status);
};
exports.isRetryableError = isRetryableError;
/** `Retry-After` en ms (segundos o fecha HTTP), cuando el servidor lo manda. */
const retryAfterMs = (err) => {
    const raw = readFailure(err).retryAfter;
    if (typeof raw !== 'string' && typeof raw !== 'number')
        return undefined;
    const seconds = Number(raw);
    if (Number.isFinite(seconds))
        return Math.max(0, seconds * 1000);
    const date = Date.parse(String(raw));
    return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
};
const backoffDelay = (attempt, policy) => {
    const ceiling = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** attempt);
    return Math.round(Math.random() * ceiling);
};
exports.backoffDelay = backoffDelay;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/**
 * Ejecuta `operation` y reintenta los fallos pasajeros según `policy`.
 * El último error se vuelve a lanzar tal cual.
 */
const withRetry = async (operation, safety, policy = exports.DEFAULT_RETRY_POLICY, onRetry) => {
    for (let attempt = 0;; attempt++) {
        try {
            return await operation(attempt);
        }
        catch (err) {
            if (attempt >= policy.retries || !(0, exports.isRetryableError)(err, safety)) {
                throw err;
            }
            const delayMs = Math.min(policy.maxDelayMs, retryAfterMs(err) ?? (0, exports.backoffDelay)(attempt, policy));
            onRetry?.({ attempt: attempt + 1, delayMs, error: err });
            await sleep(delayMs);
        }
    }
};
exports.withRetry = withRetry;
//# sourceMappingURL=retry.js.map