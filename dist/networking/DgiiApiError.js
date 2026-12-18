"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toDgiiApiError = exports.DgiiApiError = exports.extractDgiiErrorMessage = void 0;
const axios_1 = __importDefault(require("axios"));
/**
 * Máximo de caracteres que se guardan de un cuerpo de respuesta que no se
 * pudo resumir en un mensaje legible. Así el error sigue sirviendo en los logs
 * y en los registros de seguimiento sin volcar una página HTML entera.
 */
const MAX_RAW_LENGTH = 1000;
const truncate = (value) => value.length > MAX_RAW_LENGTH ? `${value.slice(0, MAX_RAW_LENGTH)}…` : value;
const collapseWhitespace = (value) => value.replace(/\s+/g, ' ').trim();
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const looksLikeHtml = (value) => /^\s*<(?:!doctype|html|body|head)\b/i.test(value);
const stripHtml = (value) => collapseWhitespace(value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '));
/**
 * La DGII devuelve `mensajes` como objetos `{ valor, codigo }` o como textos
 * sueltos según el servicio, así que aquí se normalizan las dos formas.
 */
const readMensajes = (value) => {
    if (!Array.isArray(value) || value.length === 0) {
        return undefined;
    }
    const mensajes = value
        .map((item) => {
        if (typeof item === 'string' && item.trim()) {
            return { valor: item.trim(), codigo: 0 };
        }
        if (isPlainObject(item) && typeof item.valor === 'string') {
            return {
                valor: item.valor,
                codigo: typeof item.codigo === 'number' ? item.codigo : 0,
            };
        }
        return undefined;
    })
        .filter((item) => item !== undefined);
    return mensajes.length ? mensajes : undefined;
};
/**
 * Claves que usa la DGII (y el ASP.NET que tiene detrás) para la descripción
 * del error, en el orden en que se prefieren.
 */
const MESSAGE_KEYS = [
    'mensaje',
    'Mensaje',
    'message',
    'Message',
    'error',
    'Error',
    'errorMessage',
    'error_description',
    'detail',
    'Detail',
    'title',
    'Title',
    'descripcion',
    'Descripcion',
];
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
const extractDgiiErrorMessage = (data, 
// `toDgiiApiError` acepta cualquier valor lanzado, así que un cuerpo que se
// referencia a sí mismo haría recursión hasta reventar la pila, y se perdería
// el fallo original, que es justo lo que este módulo existe para evitar.
seen = new WeakSet()) => {
    if (data === undefined || data === null) {
        return undefined;
    }
    if (typeof data === 'string') {
        const trimmed = data.trim();
        if (!trimmed) {
            return undefined;
        }
        // Algunos servicios responden un cuerpo en JSON pero con tipo text/plain, así
        // que axios entrega el texto crudo en vez del valor ya leído.
        if (/^[[{"]/.test(trimmed)) {
            try {
                return (0, exports.extractDgiiErrorMessage)(JSON.parse(trimmed), seen);
            }
            catch {
                // Al final no era JSON: se sigue y se usa el texto crudo.
            }
        }
        if (looksLikeHtml(trimmed)) {
            const text = stripHtml(trimmed);
            return text ? truncate(text) : undefined;
        }
        return truncate(collapseWhitespace(trimmed));
    }
    if (typeof data === 'number' || typeof data === 'boolean') {
        return String(data);
    }
    if (Buffer.isBuffer(data)) {
        return (0, exports.extractDgiiErrorMessage)(data.toString('utf8'), seen);
    }
    if (data instanceof Uint8Array) {
        return (0, exports.extractDgiiErrorMessage)(Buffer.from(data).toString('utf8'), seen);
    }
    if (data instanceof Error) {
        return data.message || undefined;
    }
    if (Array.isArray(data)) {
        if (seen.has(data)) {
            return undefined;
        }
        seen.add(data);
        const parts = data
            .map((item) => (0, exports.extractDgiiErrorMessage)(item, seen))
            .filter((item) => !!item);
        return parts.length ? truncate(parts.join(' | ')) : undefined;
    }
    if (isPlainObject(data)) {
        if (seen.has(data)) {
            return undefined;
        }
        seen.add(data);
        const mensajes = readMensajes(data.mensajes ?? data.Mensajes);
        if (mensajes) {
            return truncate(mensajes.map((mensaje) => mensaje.valor).join(' | '));
        }
        for (const key of MESSAGE_KEYS) {
            const value = data[key];
            if (typeof value === 'string' && value.trim()) {
                return truncate(collapseWhitespace(value));
            }
            // ProblemDetails mete los errores de validación dentro de `errors`.
            if (key === 'error' && (isPlainObject(value) || Array.isArray(value))) {
                const nested = (0, exports.extractDgiiErrorMessage)(value, seen);
                if (nested) {
                    return nested;
                }
            }
        }
        // ModelState de ASP.NET: { errors: { campo: ['msg', ...] }, ... }
        const errors = data.errors ?? data.Errors;
        if (isPlainObject(errors)) {
            const parts = Object.entries(errors)
                .map(([field, value]) => {
                const nested = (0, exports.extractDgiiErrorMessage)(value, seen);
                return nested ? `${field}: ${nested}` : undefined;
            })
                .filter((item) => !!item);
            if (parts.length) {
                return truncate(parts.join(' | '));
            }
        }
        else if (errors) {
            const nested = (0, exports.extractDgiiErrorMessage)(errors, seen);
            if (nested) {
                return nested;
            }
        }
        try {
            const serialized = JSON.stringify(data);
            if (serialized && serialized !== '{}') {
                return truncate(serialized);
            }
        }
        catch {
            // Cuerpo circular o que no se puede serializar.
            return undefined;
        }
    }
    return undefined;
};
exports.extractDgiiErrorMessage = extractDgiiErrorMessage;
/**
 * Error que lanzan todos los métodos de `RestApi` cuando falla una petición a la DGII.
 *
 * `message` lleva la descripción que mandó la DGII siempre que el servicio
 * dio una, así registrar `error.message` ya no muestra el opaco
 * `Request failed with status code 400`. El cuerpo crudo, el estado HTTP y
 * el recurso pedido siguen disponibles para logs estructurados.
 */
class DgiiApiError extends Error {
    /** Estado HTTP que devolvió la DGII, cuando la petición llegó al servicio. */
    status;
    /** Texto del estado HTTP que devolvió la DGII. */
    statusText;
    /** Código de error de axios (`ECONNABORTED`, `ETIMEDOUT`, ...) en fallos de transporte. */
    code;
    /** Recurso que se pidió. */
    resource;
    /** Método HTTP de la petición. */
    method;
    /** URL base de la petición. */
    baseURL;
    /** Cuerpo de la respuesta tal como lo mandó la DGII. */
    data;
    /** `mensajes` que devolvió la DGII, cuando el cuerpo los traía. */
    mensajes;
    constructor(message, options = {}) {
        super(message);
        this.name = 'DgiiApiError';
        // Hace falta para que `instanceof` siga funcionando cuando quien usa el
        // paquete lo compila a ES5.
        Object.setPrototypeOf(this, DgiiApiError.prototype);
        this.status = options.status;
        this.statusText = options.statusText;
        this.code = options.code;
        this.resource = options.resource;
        this.method = options.method;
        this.baseURL = options.baseURL;
        this.data = options.data;
        this.mensajes = options.mensajes;
        if (options.cause !== undefined) {
            // `cause` no está en la librería ES2020 que usa este paquete. Guarda el
            // error crudo de axios, cuya petición es circular, así que se deja no
            // enumerable (como el `cause` nativo) para el código que copia las
            // propiedades propias de un error, por ejemplo Jest al pasar un fallo entre procesos.
            Object.defineProperty(this, 'cause', {
                value: options.cause,
                enumerable: false,
                writable: true,
                configurable: true,
            });
        }
    }
    /**
     * Los errores se serializan como `{}` con `JSON.stringify`, que es como
     * terminan guardados por quienes los usan (registros de seguimiento, logs de
     * CloudWatch), así que los campos útiles se exponen a mano.
     */
    toJSON() {
        return {
            name: this.name,
            message: this.message,
            status: this.status,
            statusText: this.statusText,
            code: this.code,
            resource: this.resource,
            method: this.method,
            mensajes: this.mensajes,
            data: this.data,
        };
    }
}
exports.DgiiApiError = DgiiApiError;
/** Encabezados que llevan credenciales y nunca deben quedar en un error. */
const ENCABEZADOS_SENSIBLES = [
    'authorization',
    'proxy-authorization',
    'cookie',
];
const taparEncabezados = (headers) => {
    if (!headers || typeof headers !== 'object')
        return;
    const h = headers;
    for (const nombre of Object.keys(h)) {
        if (ENCABEZADOS_SENSIBLES.includes(nombre.toLowerCase()) && h[nombre]) {
            h[nombre] = '[oculto]';
        }
    }
};
/**
 * Quita las credenciales de un error de axios antes de guardarlo como `cause`.
 *
 * El error trae la configuración de la petición (con `Authorization: Bearer …`)
 * y el `ClientRequest` de Node, cuyo `_header` repite todos los encabezados.
 * Cualquiera que registre `error.cause` filtraría el token de la DGII, que
 * sirve para enviar comprobantes a nombre de la empresa durante una hora.
 */
const ocultarCredenciales = (err) => {
    taparEncabezados(err.config?.headers);
    taparEncabezados(err.response?.config?.headers);
    for (const destino of [err, err.response].filter(Boolean)) {
        if (destino.request !== undefined) {
            Object.defineProperty(destino, 'request', {
                value: undefined,
                enumerable: false,
                writable: true,
                configurable: true,
            });
        }
    }
    return err;
};
/**
 * Convierte cualquier cosa que lance axios (o nuestro propio código) en un
 * `DgiiApiError` con la descripción real de la DGII.
 */
const toDgiiApiError = (err, context = {}) => {
    if (err instanceof DgiiApiError) {
        return err;
    }
    if (axios_1.default.isAxiosError(err)) {
        ocultarCredenciales(err);
        const response = err.response;
        const data = response?.data;
        const dgiiMessage = (0, exports.extractDgiiErrorMessage)(data);
        const status = response?.status;
        const statusText = response?.statusText;
        const fallback = context.fallbackMessage ||
            (status
                ? `DGII request failed with status code ${status}${statusText ? ` (${statusText})` : ''}`
                : err.message || 'DGII request failed');
        return new DgiiApiError(dgiiMessage || fallback, {
            status,
            statusText,
            code: err.code,
            data,
            mensajes: isPlainObject(data)
                ? readMensajes(data.mensajes ?? data.Mensajes)
                : undefined,
            resource: context.resource ?? err.config?.url,
            method: (context.method ?? err.config?.method)?.toUpperCase(),
            baseURL: context.baseURL ?? err.config?.baseURL,
            cause: err,
        });
    }
    if (err instanceof Error) {
        return new DgiiApiError(err.message || context.fallbackMessage || 'DGII request failed', {
            ...context,
            cause: err,
        });
    }
    // Se lanzó el cuerpo de la DGII mismo (o cualquier otra cosa).
    const message = (0, exports.extractDgiiErrorMessage)(err) ||
        context.fallbackMessage ||
        'DGII request failed';
    const status = isPlainObject(err) && typeof err.status === 'number'
        ? err.status
        : undefined;
    return new DgiiApiError(message, {
        ...context,
        status,
        data: err,
        mensajes: isPlainObject(err)
            ? readMensajes(err.mensajes ?? err.Mensajes)
            : undefined,
        cause: err,
    });
};
exports.toDgiiApiError = toDgiiApiError;
exports.default = DgiiApiError;
//# sourceMappingURL=DgiiApiError.js.map