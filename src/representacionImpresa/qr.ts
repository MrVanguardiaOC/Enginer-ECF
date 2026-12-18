import { ENVIRONMENT, BaseUrl } from '../networking/restClient';
import { DatosImpresion } from './datos';

/**
 * Monto con dos decimales y punto, como lo pide la DGII (`XXXX.XX`).
 */
export const formatearMontoQR = (monto: number): string => monto.toFixed(2);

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
export const urlCodigoQR = (
  datos: Pick<
    DatosImpresion,
    | 'encf'
    | 'fechaEmision'
    | 'fechaFirma'
    | 'codigoSeguridad'
    | 'esConsumoMenor250k'
    | 'emisor'
    | 'comprador'
    | 'totales'
  >,
  ambiente: ENVIRONMENT
): string => {
  const parametros: [string, string][] = [['RncEmisor', datos.emisor.rnc]];
  if (datos.esConsumoMenor250k) {
    parametros.push(
      ['ENCF', datos.encf],
      ['MontoTotal', formatearMontoQR(datos.totales.montoTotal)],
      ['CodigoSeguridad', datos.codigoSeguridad]
    );
  } else {
    const rncComprador = datos.comprador?.rnc;
    if (rncComprador && !/^E4[37]/i.test(datos.encf)) {
      parametros.push(['RncComprador', rncComprador]);
    }
    parametros.push(
      ['ENCF', datos.encf],
      ['FechaEmision', datos.fechaEmision],
      ['MontoTotal', formatearMontoQR(datos.totales.montoTotal)],
      ['FechaFirma', datos.fechaFirma],
      ['CodigoSeguridad', datos.codigoSeguridad]
    );
  }
  const consulta = parametros
    .map(([clave, valor]) => `${clave}=${encodeURIComponent(valor)}`)
    .join('&');
  const base = datos.esConsumoMenor250k
    ? `${BaseUrl.CF}/${ambiente}/ConsultaTimbreFC`
    : `${BaseUrl.ECF}/${ambiente}/ConsultaTimbre`;
  return `${base}?${consulta}`;
};
