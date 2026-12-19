"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.revisarPlazosDGII = exports.marcasDePlazo = exports.plazosContingencia = exports.feriadosRD = exports.sumarDiasCalendario = exports.sumarDiasHabiles = exports.leerFechaHoraFirma = exports.AVISO_ENVIO_CONTINGENCIA_MS = exports.DIAS_HABILES_CONTINGENCIA_DGII = exports.DIAS_ENVIO_SUSTITUTOS_CONTINGENCIA = exports.DIAS_MAXIMOS_CONTINGENCIA_SERIE_B = exports.PLAZO_ENVIO_CONTINGENCIA_MS = exports.DIAS_PARA_SUBSANAR = exports.PLAZO_EN_PROCESO_MS = void 0;
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
/**
 * Plazo para que la DGII comunique el resultado de un e-CF En proceso.
 * Norma General 01-2020, art. 3, literal b, numeral iv.
 */
exports.PLAZO_EN_PROCESO_MS = 24 * HORA_MS;
/**
 * Días hábiles para subsanar la irregularidad de un e-CF Aceptado
 * Condicional, desde que se notifica. La Norma General 01-2020, art. 3,
 * literal b, numeral iii, da "un plazo de quince (15) días" sin decir de qué
 * clase. La Ley 107-13 (procedimiento administrativo), art. 20, párrafo I,
 * suple: los plazos se cuentan a partir del día siguiente a la notificación
 * y, si no se dice otra cosa, en días hábiles, sin sábados, domingos ni
 * feriados. Ver `sumarDiasHabiles`.
 */
exports.DIAS_PARA_SUBSANAR = 15;
/**
 * Plazo para enviar a la DGII un e-CF generado sin conexión, contado desde la
 * firma. Instructivo de Contingencia de Facturación Electrónica de la DGII
 * (febrero 2026), con base en el Reglamento 587-24, art. 40: en contingencia
 * por falta de conectividad los e-CF se generan fuera de línea y se envían en
 * un plazo no mayor a setenta y dos (72) horas.
 */
exports.PLAZO_ENVIO_CONTINGENCIA_MS = 72 * HORA_MS;
/**
 * Días calendario como máximo que se puede facturar en serie B (papel o
 * impresora fiscal) cuando es imposible emitir e-CF. Instructivo de
 * Contingencia de Facturación Electrónica, con base en el Reglamento 587-24,
 * art. 40. La contingencia se informa a la DGII por la Oficina Virtual.
 */
exports.DIAS_MAXIMOS_CONTINGENCIA_SERIE_B = 15;
/**
 * Días calendario, desde que termina la contingencia, para enviar a la DGII
 * los e-CF que sustituyen a los comprobantes de serie B emitidos durante ella
 * (solo a la DGII, no al comprador). Instructivo de Contingencia de
 * Facturación Electrónica.
 */
exports.DIAS_ENVIO_SUSTITUTOS_CONTINGENCIA = 30;
/**
 * Días hábiles de una contingencia de la propia DGII a partir de los cuales
 * la Oficina Virtual habilita los libros de compras y ventas. Instructivo de
 * Contingencia de Facturación Electrónica.
 */
exports.DIAS_HABILES_CONTINGENCIA_DGII = 15;
/** Cuánto antes del vencimiento de las 72 horas empieza el aviso. */
exports.AVISO_ENVIO_CONTINGENCIA_MS = 24 * HORA_MS;
/** Desfase de República Dominicana con UTC. No tiene horario de verano. */
const DESFASE_RD_MS = -4 * HORA_MS;
/**
 * Lee `FechaHoraFirma` (`DD-MM-YYYY HH:mm:ss`, hora de República Dominicana)
 * y la devuelve en epoch ms. Devuelve `undefined` si falta o no es una fecha
 * real.
 */
const leerFechaHoraFirma = (texto) => {
    const m = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(texto?.trim() ?? '');
    if (!m)
        return undefined;
    const [dia, mes, anio, hora, minuto, segundo] = m.slice(1).map(Number);
    const utc = Date.UTC(anio, mes - 1, dia, hora, minuto, segundo);
    const d = new Date(utc);
    if (d.getUTCFullYear() !== anio ||
        d.getUTCMonth() !== mes - 1 ||
        d.getUTCDate() !== dia ||
        hora > 23 ||
        minuto > 59 ||
        segundo > 59) {
        return undefined;
    }
    return utc - DESFASE_RD_MS;
};
exports.leerFechaHoraFirma = leerFechaHoraFirma;
/** Fecha `YYYY-MM-DD` en hora de República Dominicana. */
const diaRD = (ms) => new Date(ms + DESFASE_RD_MS).toISOString().slice(0, 10);
/** Último milisegundo (hora de RD) del día `YYYY-MM-DD`. */
const finDelDiaRD = (dia) => Date.parse(`${dia}T23:59:59.999Z`) - DESFASE_RD_MS;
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
const sumarDiasHabiles = (desde, dias, feriados = []) => {
    const libres = new Set(feriados);
    let dia = diaRD(desde);
    let contados = 0;
    while (contados < dias) {
        dia = new Date(Date.parse(`${dia}T00:00:00Z`) + DIA_MS)
            .toISOString()
            .slice(0, 10);
        const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
        if (semana !== 0 && semana !== 6 && !libres.has(dia))
            contados++;
    }
    return finDelDiaRD(dia);
};
exports.sumarDiasHabiles = sumarDiasHabiles;
/**
 * Suma días calendario a una fecha: se empieza a contar el día siguiente y
 * se devuelve el final (23:59:59.999, hora de RD) del último día.
 */
const sumarDiasCalendario = (desde, dias) => finDelDiaRD(diaRD(desde + dias * DIA_MS));
exports.sumarDiasCalendario = sumarDiasCalendario;
/** Domingo de Pascua de un año (algoritmo gregoriano anónimo). */
const domingoPascua = (anio) => {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(anio, mes - 1, dia));
};
const isoDia = (d) => d.toISOString().slice(0, 10);
const masDias = (d, dias) => new Date(d.getTime() + dias * DIA_MS);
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
const feriadosRD = (anio) => {
    const fecha = (mes, dia) => new Date(Date.UTC(anio, mes - 1, dia));
    const trasladable = (d) => {
        const semana = d.getUTCDay();
        if (semana === 2)
            return masDias(d, -1);
        if (semana === 3)
            return masDias(d, -2);
        if (semana === 4)
            return masDias(d, 4);
        if (semana === 5)
            return masDias(d, 3);
        return d;
    };
    const pascua = domingoPascua(anio);
    return [
        fecha(1, 1),
        trasladable(fecha(1, 6)),
        fecha(1, 21),
        trasladable(fecha(1, 26)),
        fecha(2, 27),
        masDias(pascua, -2),
        trasladable(fecha(5, 1)),
        masDias(pascua, 60),
        fecha(8, 16),
        fecha(9, 24),
        trasladable(fecha(11, 6)),
        fecha(12, 25),
    ]
        .map(isoDia)
        .sort();
};
exports.feriadosRD = feriadosRD;
/**
 * Plazos de una contingencia en la que es imposible emitir e-CF (Instructivo
 * de Contingencia de Facturación Electrónica, Reglamento 587-24, art. 40):
 * hasta 15 días calendario en serie B y, cuando termina, 30 días calendario
 * para enviar a la DGII los e-CF que los sustituyen.
 *
 * @param inicio Momento en que empezó la contingencia (epoch ms)
 * @param fin Momento en que terminó, si ya terminó
 */
const plazosContingencia = (inicio, fin) => {
    const finSerieB = (0, exports.sumarDiasCalendario)(inicio, exports.DIAS_MAXIMOS_CONTINGENCIA_SERIE_B);
    return {
        finSerieB,
        envioSustitutos: (0, exports.sumarDiasCalendario)(fin ?? finSerieB, exports.DIAS_ENVIO_SUSTITUTOS_CONTINGENCIA),
    };
};
exports.plazosContingencia = plazosContingencia;
/** Estados en los que el e-CF todavía no ha llegado a la DGII. */
const SIN_LLEGAR = ['pendiente', 'enviando', 'fallido'];
/**
 * Campos de plazo que se agregan al cambiar de estado. Se llama dentro de la
 * cola cada vez que un documento cambia; no hace falta llamarla a mano.
 */
const marcasDePlazo = (anterior, cambios, ahora, feriados = []) => {
    const estado = cambios.estado ?? anterior.estado;
    const marcas = {};
    if (estado === 'esperandoResultado' &&
        cambios.trackId &&
        cambios.trackId !== anterior.trackId) {
        marcas.enProcesoDesde = ahora;
    }
    if (estado === 'aceptadoCondicional' &&
        anterior.estado !== 'aceptadoCondicional') {
        marcas.aceptadoCondicionalEn = ahora;
        marcas.subsanarAntesDe = (0, exports.sumarDiasHabiles)(ahora, exports.DIAS_PARA_SUBSANAR, feriados);
    }
    return marcas;
};
exports.marcasDePlazo = marcasDePlazo;
const fechaLegible = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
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
const revisarPlazosDGII = (item, ahora = Date.now()) => {
    const alertas = [];
    if (item.estado === 'esperandoResultado' && item.enProcesoDesde) {
        const vence = item.enProcesoDesde + exports.PLAZO_EN_PROCESO_MS;
        if (ahora > vence) {
            alertas.push({
                tipo: 'enProcesoVencido',
                vence,
                mensaje: `El e-NCF ${item.encf} lleva más de 24 horas En proceso (trackId ${item.trackId}). La DGII debía comunicar el resultado antes del ${fechaLegible(vence)} (Norma 01-20, art. 3, literal b, iv).`,
            });
        }
    }
    if (item.estado === 'aceptadoCondicional' && item.subsanarAntesDe) {
        const vence = item.subsanarAntesDe;
        alertas.push(ahora > vence
            ? {
                tipo: 'subsanacionVencida',
                vence,
                mensaje: `El plazo de 15 días hábiles para subsanar el e-NCF ${item.encf} venció el ${fechaLegible(vence)}. Se puede pedir una ampliación a la DGII (Norma 01-20, art. 3, literal b, iii).`,
            }
            : {
                tipo: 'subsanacionPendiente',
                vence,
                mensaje: `El e-NCF ${item.encf} quedó Aceptado Condicional: hay hasta el ${fechaLegible(vence)} para subsanar la irregularidad: 15 días hábiles (Norma 01-20, art. 3, literal b, iii; Ley 107-13, art. 20).`,
            });
    }
    if (item.firmadoEn !== undefined &&
        !item.trackId &&
        SIN_LLEGAR.includes(item.estado)) {
        const vence = item.firmadoEn + exports.PLAZO_ENVIO_CONTINGENCIA_MS;
        if (ahora > vence) {
            alertas.push({
                tipo: 'envioFueraDePlazo',
                vence,
                mensaje: `El e-NCF ${item.encf} se firmó hace más de 72 horas y todavía no llega a la DGII. En contingencia por falta de conectividad el plazo de envío venció el ${fechaLegible(vence)} (Instructivo de Contingencia de Facturación Electrónica, DGII; Reglamento 587-24, art. 40).`,
            });
        }
        else if (ahora > vence - exports.AVISO_ENVIO_CONTINGENCIA_MS) {
            alertas.push({
                tipo: 'envioPorVencer',
                vence,
                mensaje: `El e-NCF ${item.encf} todavía no llega a la DGII y el plazo de 72 horas desde la firma vence el ${fechaLegible(vence)} (Instructivo de Contingencia de Facturación Electrónica, DGII; Reglamento 587-24, art. 40).`,
            });
        }
    }
    return alertas;
};
exports.revisarPlazosDGII = revisarPlazosDGII;
//# sourceMappingURL=plazos.js.map