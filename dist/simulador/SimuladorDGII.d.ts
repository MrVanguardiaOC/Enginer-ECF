import type { UrlsBaseDGII } from '../networking/RestApi';
import type { Mensaje, TrackStatusCode } from '../networking/types';
/**
 * Falla que la DGII simulada mete en las próximas peticiones.
 *
 * - `caida`: responde HTTP 503, como cuando la DGII está fuera de servicio.
 * - `error500`: responde HTTP 500.
 * - `lenta`: espera `demoraMs` antes de atender (sirve para probar timeouts).
 * - `cortarConexion`: cierra la conexión sin responder y sin procesar nada.
 * - `perderRespuesta`: procesa la petición (el documento queda recibido) y
 *   luego cierra la conexión sin responder. Es el caso peligroso: el emisor no
 *   sabe si la DGII lo recibió.
 * - `tokenVencido`: responde 401 aunque el token sea bueno.
 */
export type TipoFallaSimulada = 'caida' | 'error500' | 'lenta' | 'cortarConexion' | 'perderRespuesta' | 'tokenVencido';
export interface FallaSimulada {
    tipo: TipoFallaSimulada;
    /** Solo afecta las rutas que contienen este texto (sin importar mayúsculas). Por defecto, todas. */
    ruta?: string;
    /** Cuántas peticiones afecta. Por defecto 1. */
    veces?: number;
    /** Para `lenta`: milisegundos de espera. Por defecto 2 000. */
    demoraMs?: number;
}
/** Resultado que la DGII simulada le da a un documento. */
export interface ResultadoSimulado {
    /** 1 Aceptado, 2 Rechazado, 4 Aceptado Condicional. */
    codigo: 1 | 2 | 4;
    mensajes?: Mensaje[];
}
/** Documento que recibió la DGII simulada. */
export interface DocumentoSimulado {
    trackId?: string;
    servicio: 'recepcion' | 'recepcionfc' | 'aprobacioncomercial' | 'anulacion';
    rncEmisor: string;
    encf: string;
    tipo?: number;
    montoTotal?: number;
    codigoSeguridad?: string;
    nombreArchivo: string;
    xml: string;
    codigo: TrackStatusCode;
    mensajes: Mensaje[];
    fechaRecepcion: string;
    /** Consultas que todavía responden `En Proceso`. */
    consultasEnProceso: number;
}
export interface OpcionesSimuladorDGII {
    /** Ambiente que se simula en las rutas. Por defecto `TesteCF`. */
    ambiente?: string;
    /** Verificar las firmas de semillas y documentos. Por defecto `true`. */
    verificarFirmas?: boolean;
    /** Correr `validarECFAntesDeEnviar` y rechazar con sus errores. Por defecto `true`. */
    validarContenido?: boolean;
    /** Cuántas consultas de resultado responden `En Proceso` antes del final. Por defecto 1. */
    consultasEnProceso?: number;
    /** Duración del token en ms. Por defecto una hora, como la DGII. */
    duracionTokenMs?: number;
    /**
     * Regla propia para decidir el resultado de un documento. Si devuelve
     * `undefined`, se usan las reglas normales.
     */
    decidir?: (doc: DocumentoSimulado) => ResultadoSimulado | undefined;
}
/** Una petición que llegó, sin el token. */
export interface PeticionSimulada {
    metodo: string;
    ruta: string;
    estado: number | 'sin respuesta';
}
/**
 * Servidor falso de la DGII para pruebas: autenticación por semilla,
 * recepción de e-CF y RFCE, consulta de resultado, ConsultaTrackIds,
 * ConsultaEstado, aprobación comercial y anulación, con rechazos, documentos
 * en proceso, e-NCF duplicados, tokens vencidos y caídas a pedido.
 *
 * Corre en tu propia máquina (`127.0.0.1`) y nunca habla con la DGII de
 * verdad. Sus respuestas imitan la forma de las de la DGII, pero los textos
 * y códigos de rechazo son inventados.
 *
 * @example
 * const dgii = new SimuladorDGII();
 * await dgii.iniciar();
 * const ecf = new ECF(cert, ENVIRONMENT.DEV, { urlsBase: dgii.urlsBase });
 * dgii.programarFalla({ tipo: 'caida', ruta: 'recepcion' });
 * // ... tus pruebas ...
 * await dgii.detener();
 */
export declare class SimuladorDGII {
    private servidor?;
    private base?;
    private readonly opciones;
    private readonly semillas;
    private readonly tokens;
    private readonly docs;
    private readonly fallas;
    private readonly peticiones;
    private readonly conexiones;
    constructor(opciones?: OpcionesSimuladorDGII);
    /** Arranca el servidor. Devuelve su URL, por ejemplo `http://127.0.0.1:53211`. */
    iniciar(puerto?: number): Promise<string>;
    /** Apaga el servidor y cierra las conexiones abiertas. */
    detener(): Promise<void>;
    /** URL del servidor. */
    get url(): string;
    /** Para pasar en `new ECF(cert, env, { urlsBase })`. */
    get urlsBase(): UrlsBaseDGII;
    /** Mete una falla en las próximas peticiones que coincidan. */
    programarFalla(falla: FallaSimulada): void;
    /** Documentos recibidos, en orden de llegada. */
    get documentos(): DocumentoSimulado[];
    /** Peticiones atendidas, en orden (sin tokens ni cuerpos). */
    get historial(): PeticionSimulada[];
    /** Cuántos documentos recibió de un e-NCF. */
    envios(encf: string): number;
    /** Borra documentos, tokens, semillas, fallas e historial. */
    reiniciar(): void;
    private tomarFalla;
    private atender;
    private tokenValido;
    private enrutar;
    private semilla;
    private validarSemilla;
    private recibir;
    private resultado;
    private trackIds;
    private estado;
}
export default SimuladorDGII;
