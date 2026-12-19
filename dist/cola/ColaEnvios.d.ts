import type ECF from '../ecf';
import { AlmacenCola, EstadoCola, ItemCola } from './tipos';
/** Lo que la cola necesita de `ECF`. Así puedes pasar un doble en pruebas. */
export type ClienteDGIICola = Pick<ECF, 'sendElectronicDocument' | 'sendSummary' | 'statusTrackId' | 'checkDocumentStatus'>;
/** Lo que la cola necesita para firmar el resumen RFCE. `Signature` ya lo cumple. */
export interface FirmanteRFCE {
    signXml(xml: string, raiz?: string): string;
}
export interface OpcionesColaEnvios {
    /** Dónde se guardan los documentos. Por defecto, en memoria. */
    almacen?: AlmacenCola;
    /** Para firmar los resúmenes RFCE de los e-CF 32 menores de RD$250,000. */
    firmante?: FirmanteRFCE;
    /** Envíos máximos de un mismo e-CF antes de marcarlo `fallido`. Por defecto 8. */
    maxIntentos?: number;
    /** Primera espera entre reintentos, en ms. Se duplica en cada intento. Por defecto 5 000. */
    esperaInicialMs?: number;
    /** Tope de la espera entre reintentos y consultas, en ms. Por defecto 10 minutos. */
    esperaMaximaMs?: number;
    /** Espera entre consultas de resultado, en ms. Crece hasta `esperaMaximaMs`. Por defecto 3 000. */
    intervaloConsultaMs?: number;
    /**
     * Si un item lleva más que esto en `enviando`, se asume que el proceso que
     * lo enviaba se cayó, y se consulta a la DGII antes de reenviar. Por defecto 5 minutos.
     */
    vencimientoEnvioMs?: number;
    /** Documentos que se procesan al mismo tiempo en una pasada. Por defecto 4. */
    concurrencia?: number;
    /** Cada cuánto corre `procesar()` con `iniciar()`, en ms. Por defecto 2 000. */
    intervaloMs?: number;
    /** Reloj. Por defecto `Date.now`; cámbialo en pruebas. */
    ahora?: () => number;
    /** Se llama cada vez que un documento cambia de estado. */
    alCambiarEstado?: (item: ItemCola, anterior: EstadoCola | undefined) => void;
    /** Se llama si `procesar()` falla en una pasada automática. */
    alError?: (error: unknown) => void;
    /**
     * Feriados (`YYYY-MM-DD`) que no cuentan en los 15 días hábiles para
     * subsanar un Aceptado Condicional. Sábados y domingos ya se saltan.
     */
    feriados?: readonly string[];
}
export interface OpcionesEncolar {
    /** Datos tuyos que viajan con el documento. No pongas secretos. */
    datos?: Record<string, unknown>;
    /** Saltar `validarECFAntesDeEnviar`. Por defecto se valida y un error impide encolar. */
    sinValidar?: boolean;
}
/** Lo lanza `encolar` cuando el e-NCF ya está en la cola con otro XML. */
export declare class ENCFDuplicadoError extends Error {
    readonly item: ItemCola;
    constructor(item: ItemCola);
}
/** Resumen de una pasada de `procesar()`. */
export interface ResultadoPasada {
    revisados: number;
    enviados: number;
    consultados: number;
    finalizados: number;
}
/**
 * Cola de envíos a la DGII con reintentos, que nunca manda dos veces el mismo
 * e-CF.
 *
 * - **Idempotencia por e-NCF.** La llave es RNC emisor + e-NCF. Encolar el
 *   mismo XML dos veces devuelve el mismo item; encolar otro XML con un e-NCF
 *   que ya está lanza `ENCFDuplicadoError`.
 * - **Sin duplicados por respuestas perdidas.** Si un envío se corta sin
 *   respuesta, o el proceso se cae a mitad, antes de reenviar se pregunta a
 *   la DGII (`checkDocumentStatus`) si ya lo tiene.
 * - **Reintentos con espera exponencial**, hasta `maxIntentos`.
 * - **Consulta del resultado** por trackId hasta que la DGII decida.
 * - **Almacén intercambiable**: memoria, archivo JSON o tu base de datos.
 *
 * @example
 * const cola = new ColaEnvios(ecf, {
 *   almacen: new AlmacenArchivo('./datos/cola-ecf.json'),
 *   firmante: new Signature(key, cert),
 *   alCambiarEstado: (item) => console.log(item.encf, item.estado),
 * });
 * await cola.encolar(xmlFirmado);
 * cola.iniciar();
 */
export declare class ColaEnvios {
    private readonly dgii;
    private readonly opciones;
    private readonly almacen;
    private readonly op;
    private pasada?;
    private temporizador?;
    constructor(dgii: ClienteDGIICola, opciones?: OpcionesColaEnvios);
    /**
     * Mete un e-CF firmado en la cola. No envía nada: eso lo hace `procesar()`.
     *
     * @returns El item guardado (el que ya estaba, si es el mismo XML)
     * @throws ENCFDuplicadoError si el e-NCF ya está con otro XML
     * @throws Error si el XML no pasa `validarECFAntesDeEnviar`, o si es un
     *   e-CF 32 menor de RD$250,000 y no hay `firmante` para el RFCE
     */
    encolar(xmlFirmado: string, opciones?: OpcionesEncolar): Promise<ItemCola>;
    /** Un documento por su e-NCF. */
    obtener(rncEmisor: string, encf: string): Promise<ItemCola | undefined>;
    /** Documentos en esos estados (todos si no se pasa ninguno). */
    listar(estados?: readonly EstadoCola[]): Promise<ItemCola[]>;
    /**
     * Vuelve a poner en `pendiente` un documento `fallido` para darle otra
     * tanda de intentos. Antes de reenviar se consulta a la DGII, como siempre
     * que hubo dudas.
     */
    reintentar(rncEmisor: string, encf: string): Promise<ItemCola>;
    /**
     * Una pasada: envía lo pendiente que ya toca y consulta lo que espera
     * resultado. Si ya hay una pasada corriendo, devuelve esa misma.
     */
    procesar(): Promise<ResultadoPasada>;
    /** Corre `procesar()` cada `intervaloMs` hasta `detener()`. */
    iniciar(): void;
    /** Para las pasadas automáticas y espera la que esté corriendo. */
    detener(): Promise<void>;
    /**
     * Saca un documento de la cola. Solo se permite en estados finales, para
     * no perder la pista de algo que la DGII pudo haber recibido.
     */
    eliminar(rncEmisor: string, encf: string): Promise<void>;
    private mismoODuplicado;
    private avisar;
    /** Guarda cambios con control de versión. `undefined` si otro proceso se adelantó. */
    private cambiar;
    private espera;
    private unaPasada;
    private procesarItem;
    private enviar;
    private consultarResultado;
}
export default ColaEnvios;
