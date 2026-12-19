import type { ItemCola } from './tipos';
/**
 * Plazo para que la DGII comunique el resultado de un e-CF En proceso.
 * Norma General 01-2020, art. 3, literal b, numeral iv.
 */
export declare const PLAZO_EN_PROCESO_MS: number;
/**
 * Días hábiles para subsanar la irregularidad de un e-CF Aceptado
 * Condicional, desde que se notifica. La Norma General 01-2020, art. 3,
 * literal b, numeral iii, da "un plazo de quince (15) días" sin decir de qué
 * clase. La Ley 107-13 (procedimiento administrativo), art. 20, párrafo I,
 * suple: los plazos se cuentan a partir del día siguiente a la notificación
 * y, si no se dice otra cosa, en días hábiles, sin sábados, domingos ni
 * feriados. Ver `sumarDiasHabiles`.
 */
export declare const DIAS_PARA_SUBSANAR = 15;
/**
 * Plazo para enviar a la DGII un e-CF generado sin conexión, contado desde la
 * firma. Instructivo de Contingencia de Facturación Electrónica de la DGII
 * (febrero 2026), con base en el Reglamento 587-24, art. 40: en contingencia
 * por falta de conectividad los e-CF se generan fuera de línea y se envían en
 * un plazo no mayor a setenta y dos (72) horas.
 */
export declare const PLAZO_ENVIO_CONTINGENCIA_MS: number;
/**
 * Días calendario como máximo que se puede facturar en serie B (papel o
 * impresora fiscal) cuando es imposible emitir e-CF. Instructivo de
 * Contingencia de Facturación Electrónica, con base en el Reglamento 587-24,
 * art. 40. La contingencia se informa a la DGII por la Oficina Virtual.
 */
export declare const DIAS_MAXIMOS_CONTINGENCIA_SERIE_B = 15;
/**
 * Días calendario, desde que termina la contingencia, para enviar a la DGII
 * los e-CF que sustituyen a los comprobantes de serie B emitidos durante ella
 * (solo a la DGII, no al comprador). Instructivo de Contingencia de
 * Facturación Electrónica.
 */
export declare const DIAS_ENVIO_SUSTITUTOS_CONTINGENCIA = 30;
/**
 * Días hábiles de una contingencia de la propia DGII a partir de los cuales
 * la Oficina Virtual habilita los libros de compras y ventas. Instructivo de
 * Contingencia de Facturación Electrónica.
 */
export declare const DIAS_HABILES_CONTINGENCIA_DGII = 15;
/** Cuánto antes del vencimiento de las 72 horas empieza el aviso. */
export declare const AVISO_ENVIO_CONTINGENCIA_MS: number;
/**
 * Lee `FechaHoraFirma` (`DD-MM-YYYY HH:mm:ss`, hora de República Dominicana)
 * y la devuelve en epoch ms. Devuelve `undefined` si falta o no es una fecha
 * real.
 */
export declare const leerFechaHoraFirma: (texto: string | undefined) => number | undefined;
/**
 * Suma días hábiles a una fecha como lo pide la Ley 107-13, art. 20, párrafo
 * I: se empieza a contar el día siguiente y se saltan sábados, domingos y
 * los feriados que se pasen. Devuelve el final (23:59:59.999, hora de RD) del
 * último día hábil, en epoch ms.
 *
 * El motor no trae el calendario de feriados porque cambia cada año (y la
 * Ley 139-97 mueve varios al lunes): pásalo en `feriados` como fechas
 * `YYYY-MM-DD`.
 *
 * @param desde Momento de la notificación (epoch ms)
 * @param dias Días hábiles que se suman
 * @param feriados Días no laborables, en `YYYY-MM-DD`
 */
export declare const sumarDiasHabiles: (desde: number, dias: number, feriados?: readonly string[]) => number;
/**
 * Suma días calendario a una fecha: se empieza a contar el día siguiente y
 * se devuelve el final (23:59:59.999, hora de RD) del último día.
 */
export declare const sumarDiasCalendario: (desde: number, dias: number) => number;
/**
 * Feriados de República Dominicana de un año (`YYYY-MM-DD`), calculados con
 * la Ley 139-97: los Santos Reyes (6 de enero), Duarte (26 de enero), el Día
 * del Trabajo (1 de mayo) y la Constitución (6 de noviembre) se pasan al
 * lunes anterior si caen martes o miércoles, y al lunes siguiente si caen
 * jueves o viernes. Año Nuevo, la Altagracia (21 de enero), la
 * Independencia (27 de febrero), el Viernes Santo, Corpus Christi, la
 * Restauración (16 de agosto), las Mercedes (24 de septiembre) y Navidad no
 * se mueven.
 *
 * Es el cálculo de la ley. El Ministerio de Trabajo publica cada año el
 * calendario oficial y a veces decide otra cosa: compáralo antes de usarlo.
 */
export declare const feriadosRD: (anio: number) => string[];
/** Fechas límite de una contingencia en la que no se pueden emitir e-CF. */
export interface PlazosContingencia {
    /** Último momento para seguir facturando en serie B. */
    finSerieB: number;
    /**
     * Último momento para enviar a la DGII los e-CF sustitutos, si la
     * contingencia termina en `finSerieB`. Usa `fin` para el día real.
     */
    envioSustitutos: number;
}
/**
 * Plazos de una contingencia en la que es imposible emitir e-CF (Instructivo
 * de Contingencia de Facturación Electrónica, Reglamento 587-24, art. 40):
 * hasta 15 días calendario en serie B y, cuando termina, 30 días calendario
 * para enviar a la DGII los e-CF que los sustituyen.
 *
 * @param inicio Momento en que empezó la contingencia (epoch ms)
 * @param fin Momento en que terminó, si ya terminó
 */
export declare const plazosContingencia: (inicio: number, fin?: number) => PlazosContingencia;
/** Un plazo de la DGII que pide atención. */
export interface AlertaPlazo {
    tipo: 'enProcesoVencido' | 'subsanacionPendiente' | 'subsanacionVencida' | 'envioPorVencer' | 'envioFueraDePlazo';
    /** Momento (epoch ms) en que vence o venció el plazo. */
    vence: number;
    mensaje: string;
}
/**
 * Campos de plazo que se agregan al cambiar de estado. Se llama dentro de la
 * cola cada vez que un documento cambia; no hace falta llamarla a mano.
 */
export declare const marcasDePlazo: (anterior: ItemCola, cambios: Partial<ItemCola>, ahora: number, feriados?: readonly string[]) => Partial<ItemCola>;
/**
 * Revisa los plazos de la DGII de un documento de la cola.
 *
 * - En proceso por más de 24 horas: la DGII debió comunicar el resultado.
 *   Conviene consultarlo por el portal o la mesa de ayuda.
 * - Aceptado Condicional: cuánto queda de los 15 días hábiles para subsanar, o si ya
 *   pasaron. La subsanación se hace con una nota de crédito o débito.
 * - Firmado y sin llegar a la DGII (sin trackId): avisa cuando faltan menos
 *   de 24 horas para las 72 horas desde la firma, y otra vez cuando pasaron.
 *   Es el plazo de envío en contingencia por falta de conectividad.
 *
 * @param item Documento de la cola
 * @param ahora Momento de referencia (epoch ms). Por defecto, ahora.
 */
export declare const revisarPlazosDGII: (item: ItemCola, ahora?: number) => AlertaPlazo[];
