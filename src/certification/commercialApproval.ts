import * as fs from 'fs';
import csvParser from 'csv-parser';
import Transformer from '../transformers';
import { getCurrentFormattedDateTime } from '../utils/getCurrentFormattedDateTime';

/** Una fila del CSV de aprobaciones comerciales que entrega la DGII en la certificación. */
export interface CommercialApprovalData {
  Version: string;
  RNCEmisor: string;
  eNCF: string;
  FechaEmision: string;
  MontoTotal: number;
  RNCComprador: string;
  /** 1 = aprobado, 2 = rechazado. */
  Estado: string;
  DetalleMotivoRechazo: string;
  FechaHoraAprobacionComercial: string;
}

/**
 * Lee el CSV de aprobaciones comerciales del set de pruebas de la DGII.
 *
 * @param csvFilePath Ruta del archivo CSV
 */
export const getCommercialApprovalData = (
  csvFilePath: string
): Promise<CommercialApprovalData[]> => {
  return new Promise((resolve, reject) => {
    const resultados: CommercialApprovalData[] = [];

    fs.createReadStream(csvFilePath)
      .on('error', reject)
      // El CSV de la DGII trae BOM: sin quitarlo, la primera columna se
      // llamaría "\uFEFFVersion" y `record.Version` saldría vacío.
      .pipe(
        csvParser({
          mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim(),
        })
      )
      .on('data', (fila: CommercialApprovalData) => resultados.push(fila))
      .on('end', () => resolve(resultados))
      .on('error', reject);
  });
};

/** Resultado de `generateACECFXml`: un XML ACECF (sin firmar) por fila. */
export interface GenerateACECFXmlResult {
  xml: string;
  comprador: string;
  encf: string;
}

const textoNoVacio = (valor: unknown): string | undefined => {
  if (valor === undefined || valor === null) return undefined;
  const texto = String(valor).trim();
  return texto === '' ? undefined : texto;
};

/**
 * Arma el XML de aprobación comercial (ACECF) de cada fila, listo para firmar.
 *
 * Correcciones respecto al original:
 * - La fecha `FechaHoraAprobacionComercial` estaba fija en `13-11-2023
 *   19:40:32` para todas las filas. Ahora se usa la del CSV y, si viene
 *   vacía, la hora actual de República Dominicana.
 * - Se perdía `DetalleMotivoRechazo`, que hace falta cuando `Estado` es 2
 *   (rechazo). Ahora se incluye cuando viene en el CSV.
 *
 * @param data Filas leídas con `getCommercialApprovalData`
 * @param ahora Fecha a usar cuando la fila no trae una (útil en pruebas)
 */
export const generateACECFXml = (
  data: CommercialApprovalData[],
  ahora: Date = new Date()
): GenerateACECFXmlResult[] => {
  const transform = new Transformer();

  return data.map((record) => {
    const motivoRechazo = textoNoVacio(record.DetalleMotivoRechazo);
    const detalle: Record<string, unknown> = {
      Version: textoNoVacio(record.Version) ?? '1.0',
      RNCEmisor: record.RNCEmisor,
      eNCF: record.eNCF,
      FechaEmision: record.FechaEmision,
      MontoTotal: record.MontoTotal,
      RNCComprador: record.RNCComprador,
      Estado: record.Estado,
    };
    if (motivoRechazo) {
      detalle.DetalleMotivoRechazo = motivoRechazo;
    }
    detalle.FechaHoraAprobacionComercial =
      textoNoVacio(record.FechaHoraAprobacionComercial) ??
      getCurrentFormattedDateTime(ahora);

    const xml = transform.json2xml({
      ACECF: { DetalleAprobacionComercial: detalle },
    });
    return { xml, comprador: record.RNCComprador, encf: record.eNCF };
  });
};

/**
 * Nombre original, con la falta de ortografía. Se mantiene para no romper
 * el código que ya lo usa; el nuevo es `generateACECFXml`.
 * @deprecated Usa `generateACECFXml`.
 */
export const genrateACECFXml = generateACECFXml;
