import { ENVIRONMENT } from '../networking/restClient';
import { DatosImpresion } from './datos';
/**
 * Monto con dos decimales y punto, como lo pide la DGII (`XXXX.XX`).
 */
export declare const formatearMontoQR: (monto: number) => string;
/**
 * Arma la URL del código QR de la representación impresa, con el formato
 * publicado por la DGII en el Informe Técnico e-CF:
 *
 * - e-CF 32 menor de RD$250,000:
 *   `https://fc.dgii.gov.do/{ambiente}/ConsultaTimbreFC?RncEmisor=…&ENCF=…&MontoTotal=…&CodigoSeguridad=…`
 * - Todos los demás:
 *   `https://ecf.dgii.gov.do/{ambiente}/ConsultaTimbre?RncEmisor=…&RncComprador=…&ENCF=…&FechaEmision=…&MontoTotal=…&FechaFirma=…&CodigoSeguridad=…`
 *
 * Cada valor va codificado para URL: el código de seguridad sale de una firma
 * en base64 y puede traer `+`, `/` o `=`, que sin codificar rompen la consulta.
 * `RncComprador` se omite cuando el e-CF no tiene comprador con RNC (por
 * ejemplo, tipos 43 y 47).
 *
 * @param datos Datos sacados con `extraerDatosImpresion`
 * @param ambiente Ambiente donde se envió el e-CF
 */
export declare const urlCodigoQR: (datos: Pick<DatosImpresion, "encf" | "fechaEmision" | "fechaFirma" | "codigoSeguridad" | "esConsumoMenor250k" | "emisor" | "comprador" | "totales">, ambiente: ENVIRONMENT) => string;
