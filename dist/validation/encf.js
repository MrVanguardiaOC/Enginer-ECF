"use strict";
/**
 * Tipos de e-CF y estructura del e-NCF.
 *
 * El e-NCF tiene 13 caracteres: la serie `E`, dos dígitos del tipo de
 * comprobante y una secuencia de 10 dígitos. Ejemplo: `E310000000001`.
 * Aviso 24-2019 de la DGII y Guía de Comprobantes Fiscales (Guía 5).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.nombreArchivoECF = exports.construirENCF = exports.esENCFValido = exports.desglosarENCF = exports.esTipoECF = exports.TIPOS_ECF = void 0;
/**
 * Tipos de comprobante fiscal electrónico y su nombre oficial. Del 31 al 45
 * vienen del Aviso 24-2019; el 46 y el 47, de la Guía de Comprobantes
 * Fiscales Especiales (NG 05-2019) y la Guía Informativa sobre NCF.
 */
exports.TIPOS_ECF = {
    31: 'Factura de Crédito Fiscal Electrónica',
    32: 'Factura de Consumo Electrónica',
    33: 'Nota de Débito Electrónica',
    34: 'Nota de Crédito Electrónica',
    41: 'Compras Electrónico',
    43: 'Gastos Menores Electrónico',
    44: 'Regímenes Especiales Electrónico',
    45: 'Gubernamental Electrónico',
    46: 'Exportación Electrónico',
    47: 'Pagos al Exterior Electrónico',
};
const PATRON_ENCF = /^E(\d{2})(\d{10})$/;
/** `true` si el código es un tipo de e-CF que existe. */
const esTipoECF = (tipo) => Object.prototype.hasOwnProperty.call(exports.TIPOS_ECF, Number(tipo));
exports.esTipoECF = esTipoECF;
/**
 * Separa un e-NCF en tipo y secuencia.
 *
 * @returns Las partes, o `undefined` si no tiene 13 caracteres, no empieza
 * por `E` o el tipo no existe
 */
const desglosarENCF = (encf) => {
    const limpio = String(encf ?? '')
        .trim()
        .toUpperCase();
    const partes = PATRON_ENCF.exec(limpio);
    if (!partes)
        return undefined;
    const tipo = Number(partes[1]);
    if (!(0, exports.esTipoECF)(tipo))
        return undefined;
    return {
        encf: limpio,
        tipo: tipo,
        nombreTipo: exports.TIPOS_ECF[tipo],
        secuencia: Number(partes[2]),
    };
};
exports.desglosarENCF = desglosarENCF;
/** `true` si el e-NCF tiene la forma correcta y un tipo que existe. */
const esENCFValido = (encf) => (0, exports.desglosarENCF)(encf) !== undefined;
exports.esENCFValido = esENCFValido;
/**
 * Arma un e-NCF a partir del tipo y la secuencia.
 *
 * @example construirENCF(31, 1) // 'E310000000001'
 * @throws Error si el tipo no existe o la secuencia no cabe en 10 dígitos
 */
const construirENCF = (tipo, secuencia) => {
    if (!(0, exports.esTipoECF)(tipo)) {
        throw new Error(`El tipo de e-CF ${tipo} no existe`);
    }
    if (!Number.isSafeInteger(secuencia) ||
        secuencia < 1 ||
        secuencia > 9_999_999_999) {
        throw new Error(`La secuencia ${secuencia} no es válida: debe ser un entero de 1 a 9999999999`);
    }
    return `E${tipo}${String(secuencia).padStart(10, '0')}`;
};
exports.construirENCF = construirENCF;
/**
 * Nombre del archivo XML que pide la DGII: RNC del emisor + e-NCF + `.xml`.
 *
 * @example nombreArchivoECF('101672919', 'E310000000001') // '101672919E310000000001.xml'
 * @throws Error si el RNC o el e-NCF no tienen la forma correcta
 */
const nombreArchivoECF = (rncEmisor, encf) => {
    const rnc = String(rncEmisor ?? '').replace(/[\s-]/g, '');
    if (!/^(\d{9}|\d{11})$/.test(rnc)) {
        throw new Error(`El RNC del emisor ${rncEmisor} debe tener 9 u 11 dígitos`);
    }
    const partes = (0, exports.desglosarENCF)(encf);
    if (!partes) {
        throw new Error(`El e-NCF ${encf} no es válido`);
    }
    return `${rnc}${partes.encf}.xml`;
};
exports.nombreArchivoECF = nombreArchivoECF;
//# sourceMappingURL=encf.js.map