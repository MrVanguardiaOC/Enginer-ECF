import { Mensaje } from './types';
export interface DgiiApiErrorContext {
    /** Ruta que se pidió, por ejemplo `/TesteCF/autenticacion/...`. */
    resource?: string;
    /** Método HTTP de la petición. */
    method?: string;
    /** URL base de la petición. */
    baseURL?: string;
    /**
     * Mensaje a usar cuando la DGII no mandó ninguna descripción en el cuerpo.
     * Por defecto, el estado HTTP o el mensaje de axios.
     */
    fallbackMessage?: string;
}
interface DgiiApiErrorOptions extends DgiiApiErrorContext {
    status?: number;
    statusText?: string;
    code?: string;
    data?: unknown;
    mensajes?: Mensaje[];
    cause?: unknown;
}
/**
 * Saca el error legible que mandó la DGII en el cuerpo de la respuesta.
 *
 * Los servicios de la DGII no son constantes: una autenticación fallida llega
 * como un texto suelto (`"El RNC ... del certificado no está delegado para
 * realizar transaciones."`), otros servicios responden `{ mensajes: [...] }`,
 * un `ProblemDetails`/`ModelState` de ASP.NET o una página HTML de error.
 * Todas esas formas se reducen aquí a un solo texto, así quien llama nunca
 * tiene que conformarse con el mensaje genérico de axios.
 */
export declare const extractDgiiErrorMessage: (data: unknown, seen?: WeakSet<object>) => string | undefined;
/**
 * Error que lanzan todos los métodos de `RestApi` cuando falla una petición a la DGII.
 *
 * `message` lleva la descripción que mandó la DGII siempre que el servicio
 * dio una, así registrar `error.message` ya no muestra el opaco
 * `Request failed with status code 400`. El cuerpo crudo, el estado HTTP y
 * el recurso pedido siguen disponibles para logs estructurados.
 */
export declare class DgiiApiError extends Error {
    /** Estado HTTP que devolvió la DGII, cuando la petición llegó al servicio. */
    readonly status?: number;
    /** Texto del estado HTTP que devolvió la DGII. */
    readonly statusText?: string;
    /** Código de error de axios (`ECONNABORTED`, `ETIMEDOUT`, ...) en fallos de transporte. */
    readonly code?: string;
    /** Recurso que se pidió. */
    readonly resource?: string;
    /** Método HTTP de la petición. */
    readonly method?: string;
    /** URL base de la petición. */
    readonly baseURL?: string;
    /** Cuerpo de la respuesta tal como lo mandó la DGII. */
    readonly data?: unknown;
    /** `mensajes` que devolvió la DGII, cuando el cuerpo los traía. */
    readonly mensajes?: Mensaje[];
    constructor(message: string, options?: DgiiApiErrorOptions);
    /**
     * Los errores se serializan como `{}` con `JSON.stringify`, que es como
     * terminan guardados por quienes los usan (registros de seguimiento, logs de
     * CloudWatch), así que los campos útiles se exponen a mano.
     */
    toJSON(): {
        name: string;
        message: string;
        status: number | undefined;
        statusText: string | undefined;
        code: string | undefined;
        resource: string | undefined;
        method: string | undefined;
        mensajes: Mensaje[] | undefined;
        data: unknown;
    };
}
/**
 * Convierte cualquier cosa que lance axios (o nuestro propio código) en un
 * `DgiiApiError` con la descripción real de la DGII.
 */
export declare const toDgiiApiError: (err: unknown, context?: DgiiApiErrorContext) => DgiiApiError;
export default DgiiApiError;
