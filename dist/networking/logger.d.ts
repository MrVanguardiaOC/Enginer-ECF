/**
 * Logger mínimo al que reporta el motor. La librería no escribe nada por defecto:
 * pasa `console`, pino, winston… para ver los reintentos y las reautenticaciones.
 */
export interface DgiiLogger {
    debug?: (message: string, meta?: Record<string, unknown>) => void;
    info?: (message: string, meta?: Record<string, unknown>) => void;
    warn?: (message: string, meta?: Record<string, unknown>) => void;
    error?: (message: string, meta?: Record<string, unknown>) => void;
}
export declare const silentLogger: DgiiLogger;
