import { getCodeSixDigitfromSignature } from './getCodeSixDigitfromSignature';
import Transformer from '../transformers';
import { IECF, ImpuestoAdicional } from '../types/IECF';

/**
 * Crea el resumen RFCE de una factura de consumo e-CF 32 para enviarlo a la DGII.
 *
 * @param rcf32Xml XML del e-CF 32 original, ya firmado
 * @returns El XML del RFCE y el código de seguridad (primeros 6 caracteres
 * de la firma)
 * @throws Error si el XML no es un e-CF, no es tipo 32 o no está firmado
 */
export function convertECF32ToRFCE(rcf32Xml: string): {
  xml: string;
  securityCode: string;
} {
  const transform = new Transformer();

  const rcf32 = transform.xml2Json(rcf32Xml) as IECF;

  // Antes, un XML sin raíz <ECF> fallaba con un TypeError poco claro
  if (!rcf32?.ECF?.Encabezado) {
    throw new Error('El XML no es un e-CF: falta <ECF><Encabezado>');
  }
  const tipo = String(
    (rcf32.ECF.Encabezado.IdDoc?.TipoeCF as unknown as { _text?: string })
      ?._text ??
      rcf32.ECF.Encabezado.IdDoc?.TipoeCF ??
      ''
  ).trim();
  if (tipo !== '' && tipo !== '32') {
    throw new Error(
      `Solo un e-CF 32 (factura de consumo) se resume como RFCE; este es tipo ${tipo}`
    );
  }

  // Los primeros 6 caracteres de SignatureValue son el código de seguridad
  const CodigoSeguridadeCF = getCodeSixDigitfromSignature(rcf32Xml);

  if (!CodigoSeguridadeCF) {
    throw new Error(
      'No se pudo sacar el código de seguridad: el e-CF no tiene SignatureValue'
    );
  }

  // xml2Json convierte un <ImpuestoAdicional> solo en objeto y no en arreglo
  const impuestosAdicionales = toArray(
    rcf32.ECF.Encabezado?.Totales?.ImpuestosAdicionales?.ImpuestoAdicional
  );

  // Estructura del RFCE
  const rfce = removeEmptyValues({
    RFCE: {
      Encabezado: {
        Version: rcf32.ECF.Encabezado?.Version,
        IdDoc: {
          TipoeCF: rcf32.ECF.Encabezado?.IdDoc?.TipoeCF,
          eNCF: rcf32.ECF.Encabezado?.IdDoc?.eNCF,
          TipoIngresos: rcf32.ECF.Encabezado?.IdDoc?.TipoIngresos,
          TipoPago: rcf32.ECF.Encabezado?.IdDoc?.TipoPago,
          TablaFormasPago: rcf32.ECF.Encabezado?.IdDoc?.TablaFormasPago,
        },
        Emisor: {
          RNCEmisor: rcf32.ECF.Encabezado?.Emisor?.RNCEmisor,
          RazonSocialEmisor: rcf32.ECF.Encabezado?.Emisor?.RazonSocialEmisor,
          FechaEmision: rcf32.ECF.Encabezado?.Emisor?.FechaEmision,
        },
        Comprador: {
          RNCComprador: rcf32.ECF.Encabezado?.Comprador?.RNCComprador,
          IdentificadorExtranjero:
            rcf32.ECF.Encabezado?.Comprador?.IdentificadorExtranjero,
          RazonSocialComprador:
            rcf32.ECF.Encabezado?.Comprador?.RazonSocialComprador,
        },
        Totales: {
          MontoGravadoTotal: rcf32.ECF.Encabezado?.Totales?.MontoGravadoTotal,
          MontoGravadoI1: rcf32.ECF.Encabezado?.Totales?.MontoGravadoI1,
          MontoGravadoI2: rcf32.ECF.Encabezado?.Totales?.MontoGravadoI2,
          MontoGravadoI3: rcf32.ECF.Encabezado?.Totales?.MontoGravadoI3,
          MontoExento: rcf32.ECF.Encabezado?.Totales?.MontoExento,
          TotalITBIS: rcf32.ECF.Encabezado?.Totales?.TotalITBIS,
          TotalITBIS1: rcf32.ECF.Encabezado?.Totales?.TotalITBIS1,
          TotalITBIS2: rcf32.ECF.Encabezado?.Totales?.TotalITBIS2,
          TotalITBIS3: rcf32.ECF.Encabezado?.Totales?.TotalITBIS3,
          MontoImpuestoAdicional:
            rcf32.ECF.Encabezado?.Totales?.MontoImpuestoAdicional,
          ImpuestosAdicionales: {
            ImpuestoAdicional: impuestosAdicionales.map(
              (impuesto: ImpuestoAdicional) => ({
                TipoImpuesto: impuesto?.TipoImpuesto,
                MontoImpuestoSelectivoConsumoEspecifico:
                  impuesto?.MontoImpuestoSelectivoConsumoEspecifico,
                MontoImpuestoSelectivoConsumoAdvalorem:
                  impuesto?.MontoImpuestoSelectivoConsumoAdvalorem,
                OtrosImpuestosAdicionales: impuesto?.OtrosImpuestosAdicionales,
              })
            ),
          },
          MontoTotal: rcf32.ECF.Encabezado?.Totales?.MontoTotal,
          MontoNoFacturable: rcf32.ECF.Encabezado?.Totales?.MontoNoFacturable,
          MontoPeriodo: rcf32.ECF.Encabezado?.Totales?.MontoPeriodo,
        },
        CodigoSeguridadeCF: CodigoSeguridadeCF,
      },
    },
  });

  return { xml: transform.json2xml(rfce), securityCode: CodigoSeguridadeCF };
}

const toArray = <T>(value: T | T[] | undefined | null): T[] => {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
};

const removeEmptyValues = (obj: any): any => {
  return Object.entries(obj).reduce((acc, [key, value]) => {
    if (value === null || value === undefined || value === '') {
      return acc;
    }

    if (Array.isArray(value)) {
      // También se limpian los objetos, para que un campo ausente no quede como etiqueta vacía
      const filtered = value
        .map((item) =>
          item !== null && typeof item === 'object'
            ? removeEmptyValues(item)
            : item
        )
        .filter(
          (item) =>
            item !== null &&
            item !== undefined &&
            item !== '' &&
            !(typeof item === 'object' && Object.keys(item).length === 0)
        );
      if (filtered.length > 0) {
        acc[key] = filtered;
      }
      return acc;
    }

    if (typeof value === 'object') {
      const cleaned = removeEmptyValues(value);
      if (Object.keys(cleaned).length > 0) {
        acc[key] = cleaned;
      }
      return acc;
    }

    acc[key] = value;
    return acc;
  }, {} as any);
};
