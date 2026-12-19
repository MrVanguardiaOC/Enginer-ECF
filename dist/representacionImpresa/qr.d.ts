import QRCode from 'qrcode';
import { ENVIRONMENT } from '../networking/restClient';
import { DatosImpresion } from './datos';
/**
 * Monto con dos decimales y punto, como lo pide la DGII (`XXXX.XX`).
 */
export declare const formatearMontoQR: (monto: number) => string;
/**
 * Codifica el código de seguridad para la URL del QR según la tabla de la
 * DGII: cada carácter reservado pasa a `%XX` (incluidos `-`, `.` y `_`, que
 * `encodeURIComponent` deja como están). Cualquier otro carácter fuera de
 * ASCII también se codifica.
 */
export declare const codificarCodigoSeguridad: (codigo: string) => string;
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
export declare const urlCodigoQR: (datos: Pick<DatosImpresion, "encf" | "fechaEmision" | "fechaFirma" | "codigoSeguridad" | "esConsumoMenor250k" | "emisor" | "comprador" | "totales">, ambiente: ENVIRONMENT) => string;
/**
 * Versión de código QR que pide la DGII para la representación impresa
 * (Descripción Técnica v1.6, pág. 37 y 39).
 */
export declare const VERSION_QR_DGII = 8;
/**
 * Crea el código QR de la representación impresa en la versión 8 que pide la
 * DGII. La versión 8 guarda hasta 152 bytes con corrección M y 192 con L; la
 * URL de un RFCE cabe siempre, pero la de un e-CF completo pasa de 200
 * caracteres (el propio ejemplo de la DGII no cabe). En ese caso se usa la
 * versión más pequeña que la contenga, con corrección M, para que el QR siga
 * leyéndose bien.
 */
export declare const crearCodigoQR: (url: string) => QRCode.QRCode;
