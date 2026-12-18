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
export declare const DEFAULT_RETRY_POLICY: RetryPolicy;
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
/** Si vale la pena otro intento de `err` para una petición de este tipo. */
export declare const isRetryableError: (err: unknown, safety: RequestSafety) => boolean;
export declare const backoffDelay: (attempt: number, policy: RetryPolicy) => number;
/**
 * Ejecuta `operation` y reintenta los fallos pasajeros según `policy`.
 * El último error se vuelve a lanzar tal cual.
 */
export declare const withRetry: <T>(operation: (attempt: number) => Promise<T>, safety: RequestSafety, policy?: RetryPolicy, onRetry?: (info: {
    attempt: number;
    delayMs: number;
    error: unknown;
}) => void) => Promise<T>;
