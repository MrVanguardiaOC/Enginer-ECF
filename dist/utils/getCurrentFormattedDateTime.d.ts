/**
 * Fecha y hora actuales en la zona America/Santo_Domingo (GMT-4), en el
 * formato que pide la DGII.
 *
 * @param fecha Fecha a formatear; por defecto, ahora mismo
 * @returns La fecha en formato `DD-MM-YYYY HH:mm:ss`
 */
export declare const getCurrentFormattedDateTime: (fecha?: Date) => string;
/**
 * Fecha actual en la zona America/Santo_Domingo (GMT-4).
 *
 * @param fecha Fecha a formatear; por defecto, hoy
 * @returns La fecha en formato `DD-MM-YYYY`
 */
export declare const getCurrentFormattedDate: (fecha?: Date) => string;
