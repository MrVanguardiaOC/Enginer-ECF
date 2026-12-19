import type { Mensaje } from '../networking/types';
/**
 * En qué va cada e-CF de la cola.
 *
 * - `pendiente`: esperando su turno para enviarse (o reenviarse).
 * - `enviando`: se está enviando ahora mismo. Si el proceso se cae en este
 *   punto, la próxima pasada consulta a la DGII antes de volver a enviar.
 * - `esperandoResultado`: la DGII dio trackId y se consulta hasta que decida.
 * - `aceptado`, `aceptadoCondicional`, `rechazado`: lo que decidió la DGII.
 * - `fallido`: se acabaron los intentos sin poder enviarlo. Hay que revisarlo a mano.
 */
export type EstadoCola = 'pendiente' | 'enviando' | 'esperandoResultado' | 'aceptado' | 'aceptadoCondicional' | 'rechazado' | 'fallido';
/** Estados donde la cola ya no hace nada más con el documento. */
export declare const ESTADOS_FINALES: readonly EstadoCola[];
/** Un e-CF dentro de la cola. */
export interface ItemCola {
    /** `rncEmisor-eNCF`. Es la llave de idempotencia: un e-NCF entra una sola vez. */
    id: string;
    rncEmisor: string;
    encf: string;
    tipo: number;
    montoTotal: number;
    /** `ECF` va a recepción con trackId; `RFCE` es el resumen de un e-CF 32 menor de RD$250,000. */
    destino: 'ECF' | 'RFCE';
    /** e-CF firmado, tal como se recibió. */
    xml: string;
    /** Resumen RFCE ya firmado (solo cuando `destino` es `RFCE`). Se firma una vez para que cada reintento mande los mismos bytes. */
    rfce?: string;
    /** Código de seguridad (primeros 6 caracteres de la firma). */
    codigoSeguridad?: string;
    rncComprador?: string;
    /** Huella SHA-256 del XML, para saber si te pasan otro XML con el mismo e-NCF. */
    huella: string;
    nombreArchivo: string;
    estado: EstadoCola;
    /** Envíos hechos (no cuenta las consultas). */
    intentos: number;
    /** Consultas de resultado hechas. */
    consultas: number;
    /** Momento (epoch ms) desde el que se puede volver a tocar. */
    proximoIntento: number;
    /** Momento en que se marcó `enviando`. */
    enviandoDesde?: number;
    /**
     * `true` cuando un envío pudo haber llegado a la DGII aunque no hubo
     * respuesta (timeout, conexión cortada, 5xx, proceso caído). Antes de
     * reenviar se consulta a la DGII.
     */
    envioIncierto: boolean;
    trackId?: string;
    /**
     * Momento en que la DGII dio el trackId y el documento quedó En proceso. La
     * DGII debe comunicar el resultado en 24 horas (Norma 01-20, art. 3, literal b, iv).
     */
    enProcesoDesde?: number;
    /**
     * Momento en que se supo que quedó Aceptado Condicional. Desde la
     * notificación hay 15 días hábiles para subsanar la irregularidad
     * (Norma 01-20, art. 3, literal b, iii). Ver `revisarPlazosDGII`.
     */
    aceptadoCondicionalEn?: number;
    /**
     * Final del día 15 hábil (hora de RD) desde `aceptadoCondicionalEn`, sin
     * sábados, domingos ni los `feriados` de la cola (Ley 107-13, art. 20).
     */
    subsanarAntesDe?: number;
    /**
     * Momento (epoch ms) de la firma, leído de `FechaHoraFirma` como hora de
     * República Dominicana (UTC-4). Sirve para el plazo de 72 horas de envío en
     * contingencia. Ver `revisarPlazosDGII`.
     */
    firmadoEn?: number;
    mensajes?: Mensaje[];
    ultimoError?: string;
    creado: number;
    actualizado: number;
    /** Sube con cada cambio; el almacén lo usa para no pisar cambios de otro proceso. */
    version: number;
    /** Datos tuyos que viajan con el documento (id de tu factura, etc.). No pongas secretos. */
    datos?: Record<string, unknown>;
}
/**
 * Dónde guarda la cola sus documentos. Vienen dos: `AlmacenMemoria` (pruebas)
 * y `AlmacenArchivo` (un archivo JSON). Para producción con varios procesos,
 * implementa esta interfaz sobre tu base de datos con `id` como llave única y
 * `version` como control de concurrencia optimista.
 */
export interface AlmacenCola {
    /** Agrega el item si no existe un item con el mismo `id`. Devuelve el que quedó guardado. */
    agregarSiNoExiste(item: ItemCola): Promise<{
        creado: boolean;
        item: ItemCola;
    }>;
    obtener(id: string): Promise<ItemCola | undefined>;
    /**
     * Guarda el item solo si la versión guardada es `versionEsperada`.
     * Devuelve `false` si otro proceso lo cambió antes.
     */
    actualizar(item: ItemCola, versionEsperada: number): Promise<boolean>;
    /** Items en esos estados (todos si no se pasa ninguno). */
    listar(estados?: readonly EstadoCola[]): Promise<ItemCola[]>;
    /** Borra un item. Solo lo usa `ColaEnvios.eliminar`. */
    eliminar(id: string): Promise<void>;
}
