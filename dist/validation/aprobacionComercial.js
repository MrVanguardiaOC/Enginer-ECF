"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.crearAprobacionComercial = exports.EstadoAprobacionComercial = exports.TIPOS_SIN_APROBACION_COMERCIAL = exports.LARGO_MAXIMO_MOTIVO_RECHAZO = void 0;
const transformers_1 = __importDefault(require("../transformers"));
const getCurrentFormattedDateTime_1 = require("../utils/getCurrentFormattedDateTime");
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const encf_1 = require("./encf");
const identificadores_1 = require("./identificadores");
const comun_1 = require("../formatos/comun");
/** Largo máximo del motivo de rechazo (Formato ACECF, campo 8). */
exports.LARGO_MAXIMO_MOTIVO_RECHAZO = 250;
/**
 * Tipos de e-CF que no llevan aprobación comercial: "Aprobaciones comerciales
 * para los tipos de eCF 32, 41, 43, 46 y 47 no aplican para ser enviadas a
 * otro contribuyente" (Descripción Técnica de Facturación Electrónica v1.6 de
 * la DGII, pág. 44). La aprobación es opcional para el comprador (Formato
 * ACECF v1.0) y la DGII solo la recibe de un e-CF que ya aceptó.
 */
exports.TIPOS_SIN_APROBACION_COMERCIAL = [
    32, 41, 43, 46, 47,
];
/** Estado de una aprobación comercial (ACECF): 1 aprobado, 2 rechazado. */
var EstadoAprobacionComercial;
(function (EstadoAprobacionComercial) {
    EstadoAprobacionComercial["APROBADO"] = "1";
    EstadoAprobacionComercial["RECHAZADO"] = "2";
})(EstadoAprobacionComercial || (exports.EstadoAprobacionComercial = EstadoAprobacionComercial = {}));
/**
 * Arma el XML (sin firmar) de una aprobación comercial (ACECF): la respuesta
 * del comprador que acepta o rechaza un e-CF recibido. Después se firma con
 * `new Signature(key, cert).signXml(xml, 'ACECF')` y se envía con
 * `ecf.sendCommercialApproval(xmlFirmado, nombreArchivo)`.
 *
 * Revisa antes de armarlo que los datos tengan forma válida, que la fecha
 * exista, que el monto tenga dos decimales como mucho (se escribe con dos,
 * como pide el XSD) y que un rechazo traiga su motivo de hasta 250
 * caracteres (Formato ACECF v1.0), y que el tipo de e-CF admita aprobación
 * comercial (`TIPOS_SIN_APROBACION_COMERCIAL`). Lanza un error con todos los
 * problemas juntos.
 *
 * La DGII no fija un plazo para la aprobación comercial: es opcional (Formato
 * ACECF; Informe Técnico de e-CF, §8, paso 5) y su centro de ayuda responde
 * que "Para este proceso no se tiene un tiempo establecido". Si no se envía,
 * el e-CF se considera aceptado cuando el comprador lo reporta en el 606
 * (hasta el día 15 del mes siguiente). Una vez enviada, la respuesta no se
 * puede cambiar; un rechazo se resuelve con una nota de crédito del emisor
 * (Informe Técnico, §10).
 */
const crearAprobacionComercial = (datos) => {
    const problemas = [];
    const emisor = (0, identificadores_1.validarRNCoCedula)(datos.rncEmisor);
    if (!emisor.formatoValido) {
        problemas.push(`El RNC del emisor ${datos.rncEmisor} debe tener 9 u 11 dígitos`);
    }
    const comprador = (0, identificadores_1.validarRNCoCedula)(datos.rncComprador);
    if (!comprador.formatoValido) {
        problemas.push(`El RNC del comprador ${datos.rncComprador} debe tener 9 u 11 dígitos`);
    }
    const encf = (0, encf_1.desglosarENCF)(datos.encf);
    if (!encf) {
        problemas.push(`El e-NCF ${datos.encf} no es válido`);
    }
    else if (exports.TIPOS_SIN_APROBACION_COMERCIAL.includes(encf.tipo)) {
        problemas.push(`Un e-CF tipo ${encf.tipo} no lleva aprobación comercial (Descripción Técnica de Facturación Electrónica de la DGII: no aplica a los tipos 32, 41, 43, 46 y 47)`);
    }
    if (!/^\d{2}-\d{2}-\d{4}$/.test(datos.fechaEmision) ||
        !(0, comun_1.fechaFormato)(datos.fechaEmision)) {
        problemas.push(`La fecha de emisión ${datos.fechaEmision} debe ser una fecha real con formato DD-MM-YYYY`);
    }
    const monto = (0, isSummaryInvoice_1.parseMontoTotal)(datos.montoTotal);
    if (monto === undefined || monto < 0) {
        problemas.push(`El monto total ${datos.montoTotal} no es válido`);
    }
    else if (Math.abs(Math.round(monto * 100) - monto * 100) > 1e-6) {
        // El XSD del ACECF pide el monto con dos decimales exactos
        problemas.push(`El monto total ${datos.montoTotal} tiene más de dos decimales; debe ser igual al del e-CF`);
    }
    if (datos.estado !== EstadoAprobacionComercial.APROBADO &&
        datos.estado !== EstadoAprobacionComercial.RECHAZADO) {
        problemas.push(`El estado debe ser 1 (aprobado) o 2 (rechazado)`);
    }
    const motivo = datos.motivoRechazo?.trim();
    if (datos.estado === EstadoAprobacionComercial.RECHAZADO && !motivo) {
        problemas.push('Un rechazo comercial necesita el motivo del rechazo');
    }
    if (motivo && motivo.length > exports.LARGO_MAXIMO_MOTIVO_RECHAZO) {
        problemas.push(`El motivo del rechazo tiene ${motivo.length} caracteres; el formato ACECF acepta hasta ${exports.LARGO_MAXIMO_MOTIVO_RECHAZO}`);
    }
    if (problemas.length) {
        throw new Error(`Aprobación comercial inválida: ${problemas.join('; ')}`);
    }
    const detalle = {
        Version: '1.0',
        RNCEmisor: emisor.numero,
        eNCF: encf.encf,
        FechaEmision: datos.fechaEmision,
        // El XSD pide dos decimales exactos: 1500 se escribe 1500.00
        MontoTotal: monto.toFixed(2),
        RNCComprador: comprador.numero,
        Estado: datos.estado,
    };
    if (datos.estado === EstadoAprobacionComercial.RECHAZADO) {
        detalle.DetalleMotivoRechazo = motivo;
    }
    detalle.FechaHoraAprobacionComercial = (0, getCurrentFormattedDateTime_1.getCurrentFormattedDateTime)(datos.fecha ?? new Date());
    return new transformers_1.default().json2xml({
        ACECF: { DetalleAprobacionComercial: detalle },
    });
};
exports.crearAprobacionComercial = crearAprobacionComercial;
//# sourceMappingURL=aprobacionComercial.js.map