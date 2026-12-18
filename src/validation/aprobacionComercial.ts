import Transformer from '../transformers';
import { getCurrentFormattedDateTime } from '../utils/getCurrentFormattedDateTime';
import { parseMontoTotal } from '../utils/isSummaryInvoice';
import { desglosarENCF } from './encf';
import { validarRNCoCedula } from './identificadores';

/** Estado de una aprobación comercial (ACECF): 1 aprobado, 2 rechazado. */
export enum EstadoAprobacionComercial {
  APROBADO = '1',
  RECHAZADO = '2',
}

/** Datos para armar una aprobación comercial (ACECF). */
export interface DatosAprobacionComercial {
  /** RNC de quien emitió el e-CF que se aprueba o rechaza. */
  rncEmisor: string;
  /** e-NCF del comprobante recibido. */
  encf: string;
  /** Fecha de emisión del e-CF, `DD-MM-YYYY`, igual que en el comprobante. */
  fechaEmision: string;
  /** Monto total del e-CF, igual que en el comprobante. */
  montoTotal: string | number;
  /** RNC del comprador, es decir, el tuyo. */
  rncComprador: string;
  estado: EstadoAprobacionComercial;
  /** Obligatorio cuando se rechaza. */
  motivoRechazo?: string;
  /** Fecha y hora de la aprobación. Por defecto, ahora (hora de RD). */
  fecha?: Date;
}

/**
 * Arma el XML (sin firmar) de una aprobación comercial (ACECF): la respuesta
 * del comprador que acepta o rechaza un e-CF recibido. Después se firma con
 * `new Signature(key, cert).signXml(xml, 'ACECF')` y se envía con
 * `ecf.sendCommercialApproval(xmlFirmado, nombreArchivo)`.
 *
 * Revisa antes de armarlo que los datos tengan forma válida y que un rechazo
 * traiga su motivo; lanza un error con todos los problemas juntos.
 */
export const crearAprobacionComercial = (
  datos: DatosAprobacionComercial
): string => {
  const problemas: string[] = [];

  const emisor = validarRNCoCedula(datos.rncEmisor);
  if (!emisor.formatoValido) {
    problemas.push(
      `El RNC del emisor ${datos.rncEmisor} debe tener 9 u 11 dígitos`
    );
  }
  const comprador = validarRNCoCedula(datos.rncComprador);
  if (!comprador.formatoValido) {
    problemas.push(
      `El RNC del comprador ${datos.rncComprador} debe tener 9 u 11 dígitos`
    );
  }
  const encf = desglosarENCF(datos.encf);
  if (!encf) {
    problemas.push(`El e-NCF ${datos.encf} no es válido`);
  }
  if (!/^\d{2}-\d{2}-\d{4}$/.test(datos.fechaEmision)) {
    problemas.push(
      `La fecha de emisión ${datos.fechaEmision} debe tener formato DD-MM-YYYY`
    );
  }
  const monto = parseMontoTotal(datos.montoTotal);
  if (monto === undefined || monto < 0) {
    problemas.push(`El monto total ${datos.montoTotal} no es válido`);
  }
  if (
    datos.estado !== EstadoAprobacionComercial.APROBADO &&
    datos.estado !== EstadoAprobacionComercial.RECHAZADO
  ) {
    problemas.push(`El estado debe ser 1 (aprobado) o 2 (rechazado)`);
  }
  const motivo = datos.motivoRechazo?.trim();
  if (datos.estado === EstadoAprobacionComercial.RECHAZADO && !motivo) {
    problemas.push('Un rechazo comercial necesita el motivo del rechazo');
  }
  if (problemas.length) {
    throw new Error(`Aprobación comercial inválida: ${problemas.join('; ')}`);
  }

  const detalle: Record<string, unknown> = {
    Version: '1.0',
    RNCEmisor: emisor.numero,
    eNCF: encf!.encf,
    FechaEmision: datos.fechaEmision,
    MontoTotal: String(datos.montoTotal),
    RNCComprador: comprador.numero,
    Estado: datos.estado,
  };
  if (datos.estado === EstadoAprobacionComercial.RECHAZADO) {
    detalle.DetalleMotivoRechazo = motivo;
  }
  detalle.FechaHoraAprobacionComercial = getCurrentFormattedDateTime(
    datos.fecha ?? new Date()
  );

  return new Transformer().json2xml({
    ACECF: { DetalleAprobacionComercial: detalle },
  });
};
