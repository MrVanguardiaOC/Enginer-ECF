"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.crearAprobacionComercial = exports.EstadoAprobacionComercial = void 0;
const transformers_1 = __importDefault(require("../transformers"));
const getCurrentFormattedDateTime_1 = require("../utils/getCurrentFormattedDateTime");
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const encf_1 = require("./encf");
const identificadores_1 = require("./identificadores");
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
 * Revisa antes de armarlo que los datos tengan forma válida y que un rechazo
 * traiga su motivo; lanza un error con todos los problemas juntos.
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
    if (!/^\d{2}-\d{2}-\d{4}$/.test(datos.fechaEmision)) {
        problemas.push(`La fecha de emisión ${datos.fechaEmision} debe tener formato DD-MM-YYYY`);
    }
    const monto = (0, isSummaryInvoice_1.parseMontoTotal)(datos.montoTotal);
    if (monto === undefined || monto < 0) {
        problemas.push(`El monto total ${datos.montoTotal} no es válido`);
    }
    if (datos.estado !== EstadoAprobacionComercial.APROBADO &&
        datos.estado !== EstadoAprobacionComercial.RECHAZADO) {
        problemas.push(`El estado debe ser 1 (aprobado) o 2 (rechazado)`);
    }
    const motivo = datos.motivoRechazo?.trim();
    if (datos.estado === EstadoAprobacionComercial.RECHAZADO && !motivo) {
        problemas.push('Un rechazo comercial necesita el motivo del rechazo');
    }
    if (problemas.length) {
        throw new Error(`Aprobación comercial inválida: ${problemas.join('; ')}`);
    }
    const detalle = {
        Version: '1.0',
        RNCEmisor: emisor.numero,
        eNCF: encf.encf,
        FechaEmision: datos.fechaEmision,
        MontoTotal: String(datos.montoTotal),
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