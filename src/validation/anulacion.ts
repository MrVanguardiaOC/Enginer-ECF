import Transformer from '../transformers';
import { getCurrentFormattedDateTime } from '../utils/getCurrentFormattedDateTime';
import { desglosarENCF } from './encf';
import { validarRNCoCedula } from './identificadores';

/** Máximo de bloques de anulación (uno por tipo de e-CF), según el formato ANECF. */
export const MAXIMO_TIPOS_ANULACION = 10;
/** Máximo de rangos por tipo de e-CF, según el formato ANECF. */
export const MAXIMO_RANGOS_POR_TIPO = 10000;

/** Un rango de e-NCF que se anula. Si no pasas `hasta`, se anula solo `desde`. */
export interface RangoAnulacionENCF {
  desde: string;
  hasta?: string;
}

/** Datos para armar una anulación de secuencias (ANECF). */
export interface DatosAnulacionENCF {
  /** RNC del emisor que anula. */
  rncEmisor: string;
  rangos: readonly RangoAnulacionENCF[];
  /** Fecha y hora de generación. Por defecto, ahora (hora de RD). */
  fecha?: Date;
}

interface RangoRevisado {
  tipo: number;
  desde: string;
  hasta: string;
  inicio: number;
  fin: number;
}

/**
 * Arma el XML (sin firmar) de una anulación de secuencias de e-NCF (ANECF),
 * según el Formato Anulación de e-NCF v1.0 de la DGII. Después se firma con
 * `new Signature(key, cert).signXml(xml, 'ANECF')` y se envía con
 * `ecf.voidENCF(xmlFirmado, nombreArchivo)`.
 *
 * Ojo con lo que dice el formato: se anulan secuencias que no se usaron o
 * facturas que no se enviaron ni a la DGII ni al receptor. Una factura que ya
 * se envió se anula con una nota de crédito electrónica.
 *
 * Revisa que cada e-NCF tenga forma válida, que `desde` y `hasta` sean del
 * mismo tipo, que `desde` no pase de `hasta`, que los rangos de un mismo tipo
 * no se crucen y los límites del formato (10 tipos, 10,000 rangos por tipo).
 * Agrupa por tipo, numera las líneas y calcula las cantidades por tipo y en
 * total. Lanza un error con todos los problemas juntos.
 */
export const crearAnulacionENCF = (datos: DatosAnulacionENCF): string => {
  const problemas: string[] = [];

  const emisor = validarRNCoCedula(datos.rncEmisor);
  if (!emisor.formatoValido) {
    problemas.push(
      `El RNC del emisor ${datos.rncEmisor} debe tener 9 u 11 dígitos`
    );
  }
  if (!datos.rangos?.length) {
    problemas.push('No hay rangos que anular');
  }

  const revisados: RangoRevisado[] = [];
  (datos.rangos ?? []).forEach((rango, i) => {
    const n = i + 1;
    const desde = desglosarENCF(rango.desde);
    const hasta = desglosarENCF(rango.hasta ?? rango.desde);
    if (!desde) {
      problemas.push(`Rango ${n}: el e-NCF desde ${rango.desde} no es válido`);
    }
    if (!hasta) {
      problemas.push(`Rango ${n}: el e-NCF hasta ${rango.hasta} no es válido`);
    }
    if (!desde || !hasta) return;
    if (desde.tipo !== hasta.tipo) {
      problemas.push(
        `Rango ${n}: ${desde.encf} y ${hasta.encf} son de tipos distintos`
      );
      return;
    }
    if (desde.secuencia < 1) {
      problemas.push(`Rango ${n}: la secuencia debe ser mayor que cero`);
      return;
    }
    if (desde.secuencia > hasta.secuencia) {
      problemas.push(`Rango ${n}: ${desde.encf} es mayor que ${hasta.encf}`);
      return;
    }
    revisados.push({
      tipo: desde.tipo,
      desde: desde.encf,
      hasta: hasta.encf,
      inicio: desde.secuencia,
      fin: hasta.secuencia,
    });
  });

  const porTipo = new Map<number, RangoRevisado[]>();
  for (const r of revisados) {
    porTipo.set(r.tipo, [...(porTipo.get(r.tipo) ?? []), r]);
  }
  if (porTipo.size > MAXIMO_TIPOS_ANULACION) {
    problemas.push(
      `El formato acepta hasta ${MAXIMO_TIPOS_ANULACION} tipos de e-CF por archivo`
    );
  }
  const tipos = [...porTipo.keys()].sort((a, b) => a - b);
  for (const tipo of tipos) {
    const lista = porTipo.get(tipo)!.sort((a, b) => a.inicio - b.inicio);
    if (lista.length > MAXIMO_RANGOS_POR_TIPO) {
      problemas.push(
        `El tipo ${tipo} tiene ${lista.length} rangos; el formato acepta hasta ${MAXIMO_RANGOS_POR_TIPO}`
      );
    }
    for (let i = 1; i < lista.length; i++) {
      if (lista[i].inicio <= lista[i - 1].fin) {
        problemas.push(
          `Los rangos ${lista[i - 1].desde}-${lista[i - 1].hasta} y ${lista[i].desde}-${lista[i].hasta} se cruzan`
        );
      }
    }
  }
  if (problemas.length) {
    throw new Error(`Anulación de e-NCF inválida: ${problemas.join('; ')}`);
  }

  let total = 0;
  const anulaciones = tipos.map((tipo, i) => {
    const lista = porTipo.get(tipo)!;
    const cantidad = lista.reduce((s, r) => s + (r.fin - r.inicio + 1), 0);
    total += cantidad;
    return {
      NoLinea: String(i + 1),
      TipoeCF: String(tipo),
      TablaRangoSecuenciasAnuladaseNCF: {
        Secuencias: lista.map((r) => ({
          SecuenciaeNCFDesde: r.desde,
          SecuenciaeNCFHasta: r.hasta,
        })),
      },
      CantidadeNCFAnulados: String(cantidad),
    };
  });

  return new Transformer().json2xml({
    ANECF: {
      Encabezado: {
        Version: '1.0',
        RncEmisor: emisor.numero,
        CantidadeNCFAnulados: String(total),
        FechaHoraAnulacioneNCF: getCurrentFormattedDateTime(
          datos.fecha ?? new Date()
        ),
      },
      DetalleAnulacion: { Anulacion: anulaciones },
    },
  });
};
