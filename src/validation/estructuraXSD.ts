/**
 * Reglas de estructura de cada tipo de e-CF, sacadas de los XSD oficiales de
 * la DGII (e-CF 31 a 47 v1.0, RFCE 32 v1.0).
 *
 * El XSD de cada tipo dice qué elementos lleva, cuáles son obligatorios y
 * cuáles no existen en ese tipo. Un elemento que sobra o que falta hace que
 * la DGII rechace el documento entero, y el e-NCF queda gastado. Estas
 * reglas atrapan esos casos antes de enviar, sin necesitar un validador de
 * XSD.
 */

/** Si un elemento va siempre, puede ir o no existe en el tipo. */
export type PresenciaXSD = 'obligatorio' | 'opcional' | 'no-aplica';

/** Reglas de estructura de un tipo de e-CF. */
export interface ReglasTipoECF {
  /** `<Comprador>` dentro de `<Encabezado>`. */
  comprador: PresenciaXSD;
  /** `<RNCComprador>` dentro de `<Comprador>`. */
  rncComprador: PresenciaXSD;
  /** `<RazonSocialComprador>` dentro de `<Comprador>`. */
  razonSocialComprador: PresenciaXSD;
  /** `<TipoIngresos>` dentro de `<IdDoc>`. */
  tipoIngresos: PresenciaXSD;
  /** `<TipoPago>` dentro de `<IdDoc>`. */
  tipoPago: PresenciaXSD;
  /** `<IndicadorMontoGravado>` dentro de `<IdDoc>`. */
  indicadorMontoGravado: PresenciaXSD;
  /** Cada `<Item>` lleva `<Retencion>` (compras 41 y pagos al exterior 47). */
  retencionPorItem: boolean;
  /** Elementos de `<Totales>` que el XSD de este tipo no tiene. */
  totalesNoPermitidos: readonly string[];
}

const GRAVADO_E_ITBIS = [
  'MontoGravadoTotal',
  'MontoGravadoI1',
  'MontoGravadoI2',
  'MontoGravadoI3',
  'ITBIS1',
  'ITBIS2',
  'ITBIS3',
  'TotalITBIS',
  'TotalITBIS1',
  'TotalITBIS2',
  'TotalITBIS3',
] as const;
const RETENCIONES = [
  'TotalITBISRetenido',
  'TotalISRRetencion',
  'TotalITBISPercepcion',
  'TotalISRPercepcion',
] as const;
const IMPUESTOS_ADICIONALES = [
  'MontoImpuestoAdicional',
  'ImpuestosAdicionales',
] as const;

/**
 * Reglas por tipo de e-CF, según los XSD oficiales v1.0. Los tipos 33 y 34
 * (notas) heredan la estructura del comprobante que modifican, así que casi
 * todo es opcional en ellos.
 */
export const REGLAS_XSD_POR_TIPO: Readonly<Record<number, ReglasTipoECF>> = {
  31: {
    comprador: 'obligatorio',
    rncComprador: 'obligatorio',
    razonSocialComprador: 'obligatorio',
    tipoIngresos: 'obligatorio',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: false,
    totalesNoPermitidos: [],
  },
  32: {
    comprador: 'obligatorio',
    rncComprador: 'opcional',
    razonSocialComprador: 'opcional',
    tipoIngresos: 'obligatorio',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: false,
    totalesNoPermitidos: [...RETENCIONES],
  },
  33: {
    comprador: 'opcional',
    rncComprador: 'opcional',
    razonSocialComprador: 'opcional',
    tipoIngresos: 'opcional',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: false,
    totalesNoPermitidos: [],
  },
  34: {
    comprador: 'opcional',
    rncComprador: 'opcional',
    razonSocialComprador: 'opcional',
    tipoIngresos: 'opcional',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: false,
    totalesNoPermitidos: [],
  },
  41: {
    comprador: 'obligatorio',
    rncComprador: 'obligatorio',
    razonSocialComprador: 'obligatorio',
    tipoIngresos: 'no-aplica',
    tipoPago: 'opcional',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: true,
    totalesNoPermitidos: [...IMPUESTOS_ADICIONALES, 'MontoNoFacturable'],
  },
  43: {
    comprador: 'no-aplica',
    rncComprador: 'no-aplica',
    razonSocialComprador: 'no-aplica',
    tipoIngresos: 'no-aplica',
    tipoPago: 'opcional',
    indicadorMontoGravado: 'no-aplica',
    retencionPorItem: false,
    totalesNoPermitidos: [
      ...GRAVADO_E_ITBIS,
      ...RETENCIONES,
      ...IMPUESTOS_ADICIONALES,
      'MontoNoFacturable',
    ],
  },
  44: {
    comprador: 'obligatorio',
    rncComprador: 'opcional',
    razonSocialComprador: 'obligatorio',
    tipoIngresos: 'obligatorio',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'no-aplica',
    retencionPorItem: false,
    totalesNoPermitidos: [...GRAVADO_E_ITBIS, ...RETENCIONES],
  },
  45: {
    comprador: 'obligatorio',
    rncComprador: 'obligatorio',
    razonSocialComprador: 'obligatorio',
    tipoIngresos: 'obligatorio',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'opcional',
    retencionPorItem: false,
    totalesNoPermitidos: [...RETENCIONES],
  },
  46: {
    comprador: 'obligatorio',
    rncComprador: 'opcional',
    razonSocialComprador: 'obligatorio',
    tipoIngresos: 'obligatorio',
    tipoPago: 'obligatorio',
    indicadorMontoGravado: 'no-aplica',
    retencionPorItem: false,
    // Exportaciones: solo tasa 0 % (MontoGravadoI3, ITBIS3) y sin exento
    totalesNoPermitidos: [
      'MontoGravadoI1',
      'MontoGravadoI2',
      'ITBIS1',
      'ITBIS2',
      'TotalITBIS1',
      'TotalITBIS2',
      'MontoExento',
      ...RETENCIONES,
      ...IMPUESTOS_ADICIONALES,
    ],
  },
  47: {
    comprador: 'opcional',
    rncComprador: 'no-aplica',
    razonSocialComprador: 'opcional',
    tipoIngresos: 'no-aplica',
    tipoPago: 'opcional',
    indicadorMontoGravado: 'no-aplica',
    retencionPorItem: true,
    totalesNoPermitidos: [
      ...GRAVADO_E_ITBIS,
      'TotalITBISRetenido',
      'TotalITBISPercepcion',
      'TotalISRPercepcion',
      ...IMPUESTOS_ADICIONALES,
      'MontoNoFacturable',
    ],
  },
};

/** Valores que aceptan los campos de lista de los XSD v1.0. */
export const VALORES_XSD = {
  TipoIngresos: ['01', '02', '03', '04', '05', '06'],
  TipoPago: ['1', '2', '3'],
  FormaPago: ['1', '2', '3', '4', '5', '6', '7', '8'],
  IndicadorFacturacion: ['0', '1', '2', '3', '4'],
  IndicadorBienoServicio: ['1', '2'],
  IndicadorMontoGravado: ['0', '1'],
  IndicadorEnvioDiferido: ['1'],
  IndicadorAgenteRetencionoPercepcion: ['1', '2'],
  CodigoModificacion: ['1', '2', '3', '4', '5'],
  TipoMoneda: [
    'BRL',
    'CAD',
    'CHF',
    'CHY',
    'XDR',
    'DKK',
    'EUR',
    'GBP',
    'JPY',
    'NOK',
    'SCP',
    'SEK',
    'USD',
    'VEF',
    'HTG',
    'MXN',
    'COP',
  ],
} as const satisfies Record<string, readonly string[]>;

/** Máximo de líneas de detalle de un e-CF (`NumeroLinea` 1 a 1000). */
export const MAXIMO_ITEMS_ECF = 1000;

/**
 * Máximo de líneas de detalle por tipo, según `NumeroLineaType` de cada XSD
 * v1.0: 10,000 en las notas de débito (33) y crédito (34) y 1,000 en los
 * demás. La factura de consumo menor de RD$250,000 puede tener hasta 10,000
 * líneas (Formato e-CF, nota 48), pero esa se resume en un RFCE.
 */
export const maximoItemsPorTipo = (tipo: number | undefined): number =>
  tipo === 33 || tipo === 34 ? 10000 : MAXIMO_ITEMS_ECF;

/**
 * Forma de un monto según el XSD: hasta 16 enteros y hasta 2 decimales, sin
 * signo (`Decimal18D1or2ValidationType`).
 */
export const PATRON_MONTO_XSD = /^\d{1,16}(\.\d{1,2})?$/;

/** Teléfono como lo pide el XSD: `809-555-0100`. */
export const PATRON_TELEFONO_XSD = /^\d{3}-\d{3}-\d{4}$/;

/**
 * Comprobante modificado de una nota (`NCFModificado`, 11 a 19 caracteres):
 * un e-NCF de 13 (`E310000000001`), un NCF de 11 (`B0100000001`, Aviso
 * 13-18) o un NCF viejo de 19.
 */
export const LARGOS_NCF_MODIFICADO: readonly number[] = [11, 13, 19];
