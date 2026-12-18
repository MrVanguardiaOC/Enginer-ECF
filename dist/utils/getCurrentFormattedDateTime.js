"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentFormattedDate = exports.getCurrentFormattedDateTime = void 0;
const ZONA_HORARIA_RD = 'America/Santo_Domingo';
/**
 * Partes de la fecha y hora actuales en la zona de República Dominicana
 * (GMT-4), con reloj de 24 horas.
 *
 * Se usa `hourCycle: 'h23'` y no `hour12: false`: con `hour12: false`
 * algunos motores de JavaScript escriben la medianoche como `24:00:00`, una
 * hora que la DGII rechaza.
 */
const partesFechaActual = (fecha = new Date()) => {
    const formateador = new Intl.DateTimeFormat('es-DO', {
        timeZone: ZONA_HORARIA_RD,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    });
    return formateador.formatToParts(fecha).reduce((acc, parte) => {
        acc[parte.type] = parte.value;
        return acc;
    }, {});
};
/**
 * Fecha y hora actuales en la zona America/Santo_Domingo (GMT-4), en el
 * formato que pide la DGII.
 *
 * @param fecha Fecha a formatear; por defecto, ahora mismo
 * @returns La fecha en formato `DD-MM-YYYY HH:mm:ss`
 */
const getCurrentFormattedDateTime = (fecha = new Date()) => {
    const p = partesFechaActual(fecha);
    return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`;
};
exports.getCurrentFormattedDateTime = getCurrentFormattedDateTime;
/**
 * Fecha actual en la zona America/Santo_Domingo (GMT-4).
 *
 * @param fecha Fecha a formatear; por defecto, hoy
 * @returns La fecha en formato `DD-MM-YYYY`
 */
const getCurrentFormattedDate = (fecha = new Date()) => {
    const p = partesFechaActual(fecha);
    return `${p.day}-${p.month}-${p.year}`;
};
exports.getCurrentFormattedDate = getCurrentFormattedDate;
//# sourceMappingURL=getCurrentFormattedDateTime.js.map