"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validarECFAntesDeEnviar = void 0;
const transformers_1 = __importDefault(require("../transformers"));
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const encf_1 = require("./encf");
const identificadores_1 = require("./identificadores");
const xmlSeguro_1 = require("../utils/xmlSeguro");
/** Lee el texto de un nodo de xml-js en modo compacto (`{ _text: '...' }`). */
const texto = (nodo) => {
    if (nodo === undefined || nodo === null)
        return undefined;
    if (typeof nodo === 'string' || typeof nodo === 'number') {
        const t = String(nodo).trim();
        return t === '' ? undefined : t;
    }
    if (typeof nodo === 'object' && '_text' in nodo) {
        return texto(nodo._text);
    }
    return undefined;
};
const hijo = (nodo, nombre) => nodo?.[nombre] ?? undefined;
/** Convierte `DD-MM-YYYY` en fecha; `undefined` si el formato o el día no existen. */
const leerFecha = (valor) => {
    const partes = /^(\d{2})-(\d{2})-(\d{4})$/.exec(valor);
    if (!partes)
        return undefined;
    const [dia, mes, anio] = [
        Number(partes[1]),
        Number(partes[2]),
        Number(partes[3]),
    ];
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    if (fecha.getUTCFullYear() !== anio ||
        fecha.getUTCMonth() !== mes - 1 ||
        fecha.getUTCDate() !== dia) {
        return undefined;
    }
    return fecha;
};
/** Medianoche de hoy en República Dominicana (UTC-4, sin horario de verano). */
const hoyEnRD = (ahora) => {
    const rd = new Date(ahora.getTime() - 4 * 60 * 60 * 1000);
    return new Date(Date.UTC(rd.getUTCFullYear(), rd.getUTCMonth(), rd.getUTCDate()));
};
/**
 * Revisa un e-CF (XML) antes de enviarlo.
 *
 * Errores:
 * - El XML no se puede leer o su raíz no es `<ECF>`.
 * - Falta `TipoeCF`, `eNCF`, `RNCEmisor`, `FechaEmision` o `MontoTotal`.
 * - El e-NCF no tiene la forma `E` + tipo + 10 dígitos, o su tipo no
 *   coincide con `TipoeCF`.
 * - `RNCEmisor` o `RNCComprador` no tienen 9 u 11 dígitos.
 * - `FechaEmision` no es una fecha real en formato `DD-MM-YYYY`.
 * - `MontoTotal` no es un número o es negativo.
 * - No hay ningún `<Item>` en `DetallesItems`.
 * - Una factura de crédito fiscal (31) sin `RNCComprador`.
 * - Una factura de consumo (32) de RD$250,000 o más sin identificación del
 *   comprador.
 * - Falta la firma, cuando se pide `requiereFirma`.
 * - El XML trae `<!DOCTYPE>` o `<!ENTITY>`.
 * - Una nota de débito (33) o crédito (34) sin `NCFModificado` o
 *   `FechaNCFModificado`, o con una fecha modificada posterior a la nota.
 * - Una nota de crédito (34) sin `IndicadorNotaCredito`, o con un valor que
 *   no cuadra con los días pasados (1 si pasan de 30 días calendario).
 *
 * Advertencias:
 * - El RNC o la cédula no pasan el dígito verificador (hay números viejos
 *   válidos que no lo pasan).
 * - `FechaEmision` es una fecha futura.
 * - Una factura de consumo de RD$250,000 o más sin nombre del comprador.
 * - Una nota de crédito de más de 30 días, que ya no rebaja el ITBIS.
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesValidacionECF`
 */
const validarECFAntesDeEnviar = (xml, opciones = {}) => {
    const errores = [];
    const advertencias = [];
    const error = (campo, mensaje) => errores.push({ gravedad: 'error', campo, mensaje });
    const advertencia = (campo, mensaje) => advertencias.push({ gravedad: 'advertencia', campo, mensaje });
    const resultado = (extra = {}) => ({
        valido: errores.length === 0,
        errores,
        advertencias,
        ...extra,
    });
    if ((0, xmlSeguro_1.tieneDoctype)(xml)) {
        error('ECF', 'El XML trae una declaración DOCTYPE o ENTITY, que la DGII no acepta');
        return resultado();
    }
    let json;
    try {
        json = new transformers_1.default().xml2Json(xml);
    }
    catch {
        error('ECF', 'El XML no se puede leer: revisa que esté bien formado');
        return resultado();
    }
    const ecf = json?.ECF;
    if (!ecf) {
        error('ECF', 'La raíz del documento debe ser <ECF>');
        return resultado();
    }
    const encabezado = hijo(ecf, 'Encabezado');
    const idDoc = hijo(encabezado, 'IdDoc');
    const emisor = hijo(encabezado, 'Emisor');
    const comprador = hijo(encabezado, 'Comprador');
    const totales = hijo(encabezado, 'Totales');
    // Tipo y e-NCF
    const tipoTexto = texto(idDoc?.TipoeCF);
    const encfTexto = texto(idDoc?.eNCF);
    if (!tipoTexto)
        error('Encabezado/IdDoc/TipoeCF', 'Falta el tipo de e-CF');
    if (!encfTexto)
        error('Encabezado/IdDoc/eNCF', 'Falta el e-NCF');
    const encf = encfTexto ? (0, encf_1.desglosarENCF)(encfTexto) : undefined;
    if (encfTexto && !encf) {
        error('Encabezado/IdDoc/eNCF', `El e-NCF ${encfTexto} no es válido: debe ser E + tipo de 2 dígitos + secuencia de 10 dígitos`);
    }
    if (encf && tipoTexto && Number(tipoTexto) !== encf.tipo) {
        error('Encabezado/IdDoc/TipoeCF', `TipoeCF es ${tipoTexto} pero el e-NCF ${encf.encf} es de tipo ${encf.tipo}`);
    }
    const tipo = encf?.tipo ?? (tipoTexto ? Number(tipoTexto) : undefined);
    // Emisor
    const rncEmisorTexto = texto(emisor?.RNCEmisor);
    let rncEmisor;
    if (!rncEmisorTexto) {
        error('Encabezado/Emisor/RNCEmisor', 'Falta el RNC del emisor');
    }
    else {
        const id = (0, identificadores_1.validarRNCoCedula)(rncEmisorTexto);
        if (!id.formatoValido) {
            error('Encabezado/Emisor/RNCEmisor', `El RNC del emisor ${rncEmisorTexto} debe tener 9 u 11 dígitos`);
        }
        else {
            rncEmisor = id.numero;
            if (!id.digitoValido) {
                advertencia('Encabezado/Emisor/RNCEmisor', `El RNC del emisor ${id.numero} no pasa el dígito verificador`);
            }
        }
    }
    const fechaTexto = texto(emisor?.FechaEmision);
    let fechaEmision;
    if (!fechaTexto) {
        error('Encabezado/Emisor/FechaEmision', 'Falta la fecha de emisión');
    }
    else {
        const fecha = leerFecha(fechaTexto);
        fechaEmision = fecha;
        if (!fecha) {
            error('Encabezado/Emisor/FechaEmision', `La fecha de emisión ${fechaTexto} debe ser una fecha real en formato DD-MM-YYYY`);
        }
        else if (fecha.getTime() > hoyEnRD(opciones.ahora ?? new Date()).getTime()) {
            advertencia('Encabezado/Emisor/FechaEmision', `La fecha de emisión ${fechaTexto} es futura`);
        }
    }
    // Comprador
    const rncCompradorTexto = texto(comprador?.RNCComprador);
    const idExtranjero = texto(comprador?.IdentificadorExtranjero);
    if (rncCompradorTexto) {
        const id = (0, identificadores_1.validarRNCoCedula)(rncCompradorTexto);
        if (!id.formatoValido) {
            error('Encabezado/Comprador/RNCComprador', `El RNC o cédula del comprador ${rncCompradorTexto} debe tener 9 u 11 dígitos`);
        }
        else if (!id.digitoValido) {
            advertencia('Encabezado/Comprador/RNCComprador', `El RNC o cédula del comprador ${id.numero} no pasa el dígito verificador`);
        }
    }
    if (tipo === 31 && !rncCompradorTexto) {
        error('Encabezado/Comprador/RNCComprador', 'Una factura de crédito fiscal (31) necesita el RNC del comprador');
    }
    // Totales
    const montoTexto = texto(totales?.MontoTotal);
    const monto = (0, isSummaryInvoice_1.parseMontoTotal)(montoTexto);
    if (montoTexto === undefined) {
        error('Encabezado/Totales/MontoTotal', 'Falta el monto total');
    }
    else if (monto === undefined) {
        error('Encabezado/Totales/MontoTotal', `El monto total ${montoTexto} no es un número`);
    }
    else if (monto < 0) {
        error('Encabezado/Totales/MontoTotal', 'El monto total no puede ser negativo');
    }
    let destino;
    if (tipo !== undefined && monto !== undefined) {
        const encfParaRuta = encf?.encf ?? `E${tipo}`;
        destino = (0, isSummaryInvoice_1.isSummaryInvoice)(encfParaRuta, monto) ? 'RFCE' : 'ECF';
        if (tipo === 32 && monto >= isSummaryInvoice_1.SUMMARY_INVOICE_LIMIT) {
            if (!rncCompradorTexto && !idExtranjero) {
                error('Encabezado/Comprador', 'Una factura de consumo de RD$250,000 o más necesita el RNC, la cédula o el identificador extranjero del comprador');
            }
            if (!texto(comprador?.RazonSocialComprador)) {
                advertencia('Encabezado/Comprador/RazonSocialComprador', 'Una factura de consumo de RD$250,000 o más debe llevar el nombre del comprador');
            }
        }
    }
    // Notas de débito (33) y de crédito (34)
    if (tipo === 33 || tipo === 34) {
        const referencia = hijo(ecf, 'InformacionReferencia');
        const ncfModificado = texto(referencia?.NCFModificado);
        const fechaModTexto = texto(referencia?.FechaNCFModificado);
        const nombre = tipo === 33 ? 'nota de débito (33)' : 'nota de crédito (34)';
        if (!ncfModificado) {
            error('InformacionReferencia/NCFModificado', `Una ${nombre} debe indicar el comprobante que modifica`);
        }
        else if (/^E/i.test(ncfModificado) && !(0, encf_1.desglosarENCF)(ncfModificado)) {
            error('InformacionReferencia/NCFModificado', `El comprobante modificado ${ncfModificado} no es un e-NCF válido`);
        }
        let fechaMod;
        if (!fechaModTexto) {
            error('InformacionReferencia/FechaNCFModificado', `Una ${nombre} debe indicar la fecha del comprobante que modifica`);
        }
        else {
            fechaMod = leerFecha(fechaModTexto);
            if (!fechaMod) {
                error('InformacionReferencia/FechaNCFModificado', `La fecha ${fechaModTexto} debe ser una fecha real en formato DD-MM-YYYY`);
            }
            else if (fechaEmision && fechaMod.getTime() > fechaEmision.getTime()) {
                error('InformacionReferencia/FechaNCFModificado', 'El comprobante modificado no puede tener fecha posterior a la nota');
            }
        }
        // Nota de crédito: el indicador dice si pasaron más de 30 días calendario
        // desde la emisión del comprobante afectado (Reglamento 293-11, art. 8).
        // Después de 30 días la nota ya no rebaja el ITBIS.
        if (tipo === 34) {
            const indicador = texto(idDoc?.IndicadorNotaCredito);
            if (indicador === undefined) {
                error('Encabezado/IdDoc/IndicadorNotaCredito', 'Una nota de crédito debe llevar IndicadorNotaCredito (0 hasta 30 días, 1 si pasan de 30)');
            }
            else if (indicador !== '0' && indicador !== '1') {
                error('Encabezado/IdDoc/IndicadorNotaCredito', `IndicadorNotaCredito debe ser 0 o 1, no ${indicador}`);
            }
            else if (fechaMod && fechaEmision) {
                const dias = Math.round((fechaEmision.getTime() - fechaMod.getTime()) / 86_400_000);
                const esperado = dias > 30 ? '1' : '0';
                if (indicador !== esperado) {
                    error('Encabezado/IdDoc/IndicadorNotaCredito', `Pasaron ${dias} días desde el comprobante modificado, así que IndicadorNotaCredito debe ser ${esperado}`);
                }
                else if (esperado === '1') {
                    advertencia('Encabezado/IdDoc/IndicadorNotaCredito', `Pasaron ${dias} días desde el comprobante modificado: esta nota de crédito no rebaja el ITBIS`);
                }
            }
        }
    }
    // Detalle
    const items = hijo(ecf, 'DetallesItems')?.Item;
    const cantidadItems = Array.isArray(items) ? items.length : items ? 1 : 0;
    if (cantidadItems === 0) {
        error('DetallesItems/Item', 'El e-CF debe tener al menos un ítem');
    }
    // Firma
    if (opciones.requiereFirma && !ecf.Signature) {
        error('Signature', 'El e-CF no está firmado');
    }
    const nombreArchivo = rncEmisor && encf ? `${rncEmisor}${encf.encf}.xml` : undefined;
    return resultado({ destino, nombreArchivo });
};
exports.validarECFAntesDeEnviar = validarECFAntesDeEnviar;
//# sourceMappingURL=preEnvio.js.map