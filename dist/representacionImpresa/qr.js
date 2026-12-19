"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.crearCodigoQR = exports.VERSION_QR_DGII = exports.urlCodigoQR = exports.codificarCodigoSeguridad = exports.formatearMontoQR = void 0;
const qrcode_1 = __importDefault(require("qrcode"));
const restClient_1 = require("../networking/restClient");
/**
 * Monto con dos decimales y punto, como lo pide la DGII (`XXXX.XX`).
 */
const formatearMontoQR = (monto) => monto.toFixed(2);
exports.formatearMontoQR = formatearMontoQR;
/**
 * Caracteres reservados que la DGII pide escribir en hexadecimal en el código
 * de seguridad del QR. Descripción Técnica de Facturación Electrónica v1.6,
 * "Restricciones de Contenido y/o Caracteres en los XML", pág. 58.
 */
const RESERVADOS_CODIGO_SEGURIDAD = ' !#$&\'()*+,/:;=?@[]"-.<>\\^_`';
/**
 * Codifica el código de seguridad para la URL del QR según la tabla de la
 * DGII: cada carácter reservado pasa a `%XX` (incluidos `-`, `.` y `_`, que
 * `encodeURIComponent` deja como están). Cualquier otro carácter fuera de
 * ASCII también se codifica.
 */
const codificarCodigoSeguridad = (codigo) => Array.from(codigo)
    .map((c) => RESERVADOS_CODIGO_SEGURIDAD.includes(c)
    ? `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
    : /[A-Za-z0-9]/.test(c)
        ? c
        : encodeURIComponent(c))
    .join('');
exports.codificarCodigoSeguridad = codificarCodigoSeguridad;
/**
 * Codifica un valor común de la URL del QR (RNC, e-NCF, fechas, monto). Como
 * en el ejemplo de la DGII (`fechafirma=10-10-2020%2009:00:00`), el espacio
 * va como `%20` y los dos puntos quedan como están.
 */
const codificarValor = (valor) => encodeURIComponent(valor).replace(/%3A/gi, ':');
/**
 * Arma la URL del código QR de la representación impresa según la Descripción
 * Técnica de Facturación Electrónica v1.6 de la DGII (junio 2023), "Consulta
 * timbre" y "Consulta timbre FC", pág. 36 a 39. Los parámetros van en
 * minúsculas y en el orden del ejemplo oficial:
 *
 * - Factura de consumo menor de RD$250,000 (RFCE), sin RNC del comprador:
 *   `https://fc.dgii.gov.do/{ambiente}/consultatimbrefc?rncemisor=…&encf=…&montototal=…&codigoseguridad=…`
 * - Todos los demás e-CF:
 *   `https://ecf.dgii.gov.do/{ambiente}/consultatimbre?rncemisor=…&rnccomprador=…&encf=…&fechaemision=…&montototal=…&fechafirma=…&codigoseguridad=…`
 *
 * `rnccomprador` se omite cuando el e-CF no tiene comprador con RNC (por
 * ejemplo, tipos 43 y 47, o una factura de consumo de RD$250,000 o más sin
 * comprador identificado).
 *
 * @param datos Datos sacados con `extraerDatosImpresion`
 * @param ambiente Ambiente donde se envió el e-CF
 */
const urlCodigoQR = (datos, ambiente) => {
    const parametros = [
        ['rncemisor', codificarValor(datos.emisor.rnc)],
    ];
    if (datos.esConsumoMenor250k) {
        parametros.push(['encf', codificarValor(datos.encf)], ['montototal', (0, exports.formatearMontoQR)(datos.totales.montoTotal)], ['codigoseguridad', (0, exports.codificarCodigoSeguridad)(datos.codigoSeguridad)]);
    }
    else {
        const rncComprador = datos.comprador?.rnc;
        if (rncComprador && !/^E4[37]/i.test(datos.encf)) {
            parametros.push(['rnccomprador', codificarValor(rncComprador)]);
        }
        parametros.push(['encf', codificarValor(datos.encf)], ['fechaemision', codificarValor(datos.fechaEmision)], ['montototal', (0, exports.formatearMontoQR)(datos.totales.montoTotal)], ['fechafirma', codificarValor(datos.fechaFirma)], ['codigoseguridad', (0, exports.codificarCodigoSeguridad)(datos.codigoSeguridad)]);
    }
    const consulta = parametros
        .map(([clave, valor]) => `${clave}=${valor}`)
        .join('&');
    const base = datos.esConsumoMenor250k
        ? `${restClient_1.BaseUrl.CF}/${ambiente.toLowerCase()}/consultatimbrefc`
        : `${restClient_1.BaseUrl.ECF}/${ambiente.toLowerCase()}/consultatimbre`;
    return `${base}?${consulta}`;
};
exports.urlCodigoQR = urlCodigoQR;
/**
 * Versión de código QR que pide la DGII para la representación impresa
 * (Descripción Técnica v1.6, pág. 37 y 39).
 */
exports.VERSION_QR_DGII = 8;
/**
 * Crea el código QR de la representación impresa en la versión 8 que pide la
 * DGII. La versión 8 guarda hasta 152 bytes con corrección M y 192 con L; la
 * URL de un RFCE cabe siempre, pero la de un e-CF completo pasa de 200
 * caracteres (el propio ejemplo de la DGII no cabe). En ese caso se usa la
 * versión más pequeña que la contenga, con corrección M, para que el QR siga
 * leyéndose bien.
 */
const crearCodigoQR = (url) => {
    for (const errorCorrectionLevel of ['M', 'L']) {
        try {
            return qrcode_1.default.create(url, {
                version: exports.VERSION_QR_DGII,
                errorCorrectionLevel,
            });
        }
        catch {
            // No cabe con esta corrección: se prueba la siguiente
        }
    }
    return qrcode_1.default.create(url, { errorCorrectionLevel: 'M' });
};
exports.crearCodigoQR = crearCodigoQR;
//# sourceMappingURL=qr.js.map