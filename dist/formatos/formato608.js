"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarFormato608 = exports.MAXIMO_REGISTROS_608 = exports.esNCFFormato608 = exports.TIPOS_NCF_608 = exports.SERIES_NCF_608 = exports.TIPOS_ANULACION_608 = void 0;
const comun_1 = require("./comun");
/**
 * Formato de Envío de Comprobantes Fiscales Anulados (608).
 *
 * Fuentes: Norma General 07-2018, artículo 5 y Anexo C (encabezado, detalle
 * y TXT separado por pipe), y el Instructivo de Llenado y Remisión del
 * Formato 608 de la DGII, febrero 2019. Rige desde el período de mayo 2018.
 */
/**
 * Tipos de anulación del 608, del 1 al 10, como los listan el Anexo C de la
 * NG 07-2018 y el instructivo de febrero 2019. La herramienta de 2015 traía
 * solo del 01 al 09, con otro orden.
 */
exports.TIPOS_ANULACION_608 = {
    1: 'Deterioro de factura preimpresa',
    2: 'Errores de impresión (factura preimpresa)',
    3: 'Impresión defectuosa',
    4: 'Corrección de la información',
    5: 'Cambio de productos',
    6: 'Devolución de productos',
    7: 'Omisión de productos',
    8: 'Errores en secuencia de NCF',
    9: 'Por cese de operaciones',
    10: 'Pérdida o hurto de talonarios',
};
/**
 * Series y tipos de NCF que acepta la herramienta de pre-validación del 608
 * de la DGII (macro `cmdValidar_Click` de la hoja de la NG 07-2018).
 */
exports.SERIES_NCF_608 = ['A', 'B', 'P', 'Q'];
exports.TIPOS_NCF_608 = [
    '01',
    '02',
    '03',
    '04',
    '11',
    '12',
    '13',
    '14',
    '15',
    '16',
    '17',
];
/**
 * `true` si el número tiene la forma de NCF que acepta el 608: 11
 * posiciones (serie + tipo en las posiciones 2 y 3 + 8 de secuencia) o 19
 * (formato anterior a 2019, con el tipo en las posiciones 10 y 11), de las
 * series A, B, P o Q. Los e-NCF no van en el 608: se anulan con la
 * Anulación de e-NCF (ANECF, `crearAnulacionENCF`).
 */
const esNCFFormato608 = (ncf) => {
    const tipos = exports.TIPOS_NCF_608.join('|');
    return (new RegExp(`^[ABPQ](${tipos})\\d{8}$`).test(ncf) ||
        new RegExp(`^[ABPQ]\\d{8}(${tipos})\\d{8}$`).test(ncf));
};
exports.esNCFFormato608 = esNCFFormato608;
/** Máximo de registros por envío del 608, según el instructivo. */
exports.MAXIMO_REGISTROS_608 = 4999;
/**
 * Arma el Formato 608 de un período y revisa cada registro con las reglas de
 * la norma y del instructivo: período `AAAAMM` desde 201805, RNC o cédula del
 * remitente, fecha `AAAAMMDD`, tipo de anulación del 1 al 10 y no más de
 * 4,999 registros. Además, el motor marca como error un comprobante repetido
 * en el mismo envío. Si no hay errores, devuelve el TXT listo para subir.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`
 * @param anulados Comprobantes anulados del período
 */
const generarFormato608 = (rncOCedula, periodo, anulados) => {
    const errores = [];
    const remitente = (0, comun_1.revisarRemitente)(rncOCedula);
    if (remitente.error) {
        errores.push({ linea: 0, campo: 'RNC o Cédula', mensaje: remitente.error });
    }
    const errorPeriodo = (0, comun_1.revisarPeriodoNG0718)(periodo);
    if (errorPeriodo) {
        errores.push({ linea: 0, campo: 'Período', mensaje: errorPeriodo });
    }
    if (anulados.length === 0) {
        errores.push({
            linea: 0,
            campo: 'Cantidad Registros',
            mensaje: 'No hay registros: sin operaciones, el 608 se presenta como informativo en cero (artículo 8, párrafo II de la NG 07-2018), por "Declaraciones en Cero" de la Oficina Virtual',
        });
    }
    if (anulados.length > exports.MAXIMO_REGISTROS_608) {
        errores.push({
            linea: 0,
            campo: 'Cantidad Registros',
            mensaje: `El 608 acepta hasta ${exports.MAXIMO_REGISTROS_608} registros por envío; hay ${anulados.length}`,
        });
    }
    const vistos = new Map();
    const registros = anulados.map((a, i) => {
        const linea = i + 1;
        const ncf = String(a.ncf ?? '')
            .trim()
            .toUpperCase();
        if (/^E\d{12}$/.test(ncf)) {
            errores.push({
                linea,
                campo: 'Número de Comprobante Fiscal',
                mensaje: `${ncf} es un e-NCF: los e-NCF no se reportan en el 608, se anulan enviando a la DGII una Anulación de e-NCF (ANECF, crearAnulacionENCF). La herramienta del 608 solo acepta NCF de 11 o 19 posiciones`,
            });
        }
        else if (!(0, exports.esNCFFormato608)(ncf)) {
            errores.push({
                linea,
                campo: 'Número de Comprobante Fiscal',
                mensaje: `${ncf || '(vacío)'} no tiene forma de NCF del 608: 11 o 19 posiciones, serie A, B, P o Q y tipo ${exports.TIPOS_NCF_608.join(', ')}`,
            });
        }
        const previo = vistos.get(ncf);
        if (ncf && previo !== undefined) {
            errores.push({
                linea,
                campo: 'Número de Comprobante Fiscal',
                mensaje: `${ncf} ya está en la línea ${previo}`,
            });
        }
        else if (ncf) {
            vistos.set(ncf, linea);
        }
        const fecha = (0, comun_1.fechaFormato)(a.fecha);
        if (!fecha) {
            errores.push({
                linea,
                campo: 'Fecha de Comprobante',
                mensaje: `${String(a.fecha)} no es una fecha real`,
            });
        }
        else if (Number(fecha.slice(0, 4)) < 2007) {
            errores.push({
                linea,
                campo: 'Fecha de Comprobante',
                mensaje: `${fecha} es anterior a 2007; la herramienta del 608 no lo acepta`,
            });
        }
        else if (!errorPeriodo && fecha.slice(0, 6) < periodo) {
            errores.push({
                linea,
                campo: 'Fecha de Comprobante',
                mensaje: `${fecha} es anterior al período ${periodo}: la herramienta del 608 lo marca "fuera del período"`,
            });
        }
        if (!(a.tipoAnulacion in exports.TIPOS_ANULACION_608) ||
            !Number.isInteger(a.tipoAnulacion)) {
            errores.push({
                linea,
                campo: 'Tipo de Anulación',
                mensaje: `El tipo de anulación ${a.tipoAnulacion} no existe; van del 1 al 10`,
            });
        }
        return {
            ncf,
            fechaComprobante: fecha ?? '',
            tipoAnulacion: a.tipoAnulacion,
        };
    });
    return {
        encabezado: {
            rncOCedula: remitente.numero,
            periodo,
            cantidadRegistros: registros.length,
        },
        registros,
        errores,
        nombreArchivo: (0, comun_1.nombreArchivoFormato)('608', remitente.numero, periodo),
        fechaLimite: errorPeriodo ? undefined : (0, comun_1.fechaLimiteEnvioFormato)(periodo),
        planilla: registros
            .map((r) => [r.ncf, r.fechaComprobante, r.tipoAnulacion].join('\t'))
            .join('\n'),
        txt: errores.length
            ? ''
            : (0, comun_1.armarTxtFormato)('608', remitente.numero, periodo, registros.map((r) => [
                r.ncf,
                r.fechaComprobante,
                (0, comun_1.codigoDosPosiciones)(r.tipoAnulacion),
            ])),
    };
};
exports.generarFormato608 = generarFormato608;
//# sourceMappingURL=formato608.js.map