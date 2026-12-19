import Transformer from '../transformers';
import { getCurrentFormattedDateTime } from '../utils/getCurrentFormattedDateTime';
import { parseMontoTotal } from '../utils/isSummaryInvoice';
import { desglosarENCF } from './encf';
import { validarRNCoCedula } from './identificadores';
import { fechaFormato } from '../formatos/comun';

/** Largo máximo del motivo de rechazo (Formato ACECF, campo 8). */
export const LARGO_MAXIMO_MOTIVO_RECHAZO = 250;

/**
 * Tipos de e-CF que no llevan aprobación comercial: "Aprobaciones comerciales
 * para los tipos de eCF 32, 41, 43, 46 y 47 no aplican para ser enviadas a
 * otro contribuyente" (Descripción Técnica de Facturación Electrónica v1.6 de
 * la DGII, pág. 44). La aprobación es opcional para el comprador (Formato
 * ACECF v1.0) y la DGII solo la recibe de un e-CF que ya aceptó.
 */
export const TIPOS_SIN_APROBACION_COMERCIAL: readonly number[] = [
  32, 41, 43, 46, 47,
];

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
  } else if (TIPOS_SIN_APROBACION_COMERCIAL.includes(encf.tipo)) {
    problemas.push(
      `Un e-CF tipo ${encf.tipo} no lleva aprobación comercial (Descripción Técnica de Facturación Electrónica de la DGII: no aplica a los tipos 32, 41, 43, 46 y 47)`
    );
  }
  if (
    !/^\d{2}-\d{2}-\d{4}$/.test(datos.fechaEmision) ||
    !fechaFormato(datos.fechaEmision)
  ) {
    problemas.push(
      `La fecha de emisión ${datos.fechaEmision} debe ser una fecha real con formato DD-MM-YYYY`
    );
  }
  const monto = parseMontoTotal(datos.montoTotal);
  if (monto === undefined || monto < 0) {
    problemas.push(`El monto total ${datos.montoTotal} no es válido`);
  } else if (Math.abs(Math.round(monto * 100) - monto * 100) > 1e-6) {
    // El XSD del ACECF pide el monto con dos decimales exactos
    problemas.push(
      `El monto total ${datos.montoTotal} tiene más de dos decimales; debe ser igual al del e-CF`
    );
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
  if (motivo && motivo.length > LARGO_MAXIMO_MOTIVO_RECHAZO) {
    problemas.push(
      `El motivo del rechazo tiene ${motivo.length} caracteres; el formato ACECF acepta hasta ${LARGO_MAXIMO_MOTIVO_RECHAZO}`
    );
  }
  if (problemas.length) {
    throw new Error(`Aprobación comercial inválida: ${problemas.join('; ')}`);
  }

  const detalle: Record<string, unknown> = {
    Version: '1.0',
    RNCEmisor: emisor.numero,
    eNCF: encf!.encf,
    FechaEmision: datos.fechaEmision,
    // El XSD pide dos decimales exactos: 1500 se escribe 1500.00
    MontoTotal: monto!.toFixed(2),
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
