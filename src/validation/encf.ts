/**
 * Tipos de e-CF y estructura del e-NCF.
 *
 * El e-NCF tiene 13 caracteres: la serie `E`, dos dígitos del tipo de
 * comprobante y una secuencia de 10 dígitos. Ejemplo: `E310000000001`.
 * Aviso 24-2019 de la DGII y Guía de Comprobantes Fiscales (Guía 5).
 */

/**
 * Tipos de comprobante fiscal electrónico y su nombre oficial. Del 31 al 45
 * vienen del Aviso 24-2019; el 46 y el 47, de la Guía de Comprobantes
 * Fiscales Especiales (NG 05-2019) y la Guía Informativa sobre NCF.
 */
export const TIPOS_ECF = {
  31: 'Factura de Crédito Fiscal Electrónica',
  32: 'Factura de Consumo Electrónica',
  33: 'Nota de Débito Electrónica',
  34: 'Nota de Crédito Electrónica',
  41: 'Compras Electrónico',
  43: 'Gastos Menores Electrónico',
  44: 'Regímenes Especiales Electrónico',
  45: 'Gubernamental Electrónico',
  46: 'Exportación Electrónico',
  47: 'Pagos al Exterior Electrónico',
} as const;

/** Código numérico de un tipo de e-CF. */
export type TipoECF = keyof typeof TIPOS_ECF;

const PATRON_ENCF = /^E(\d{2})(\d{10})$/;

/** Partes de un e-NCF válido. */
export interface ENCFDesglosado {
  encf: string;
  tipo: TipoECF;
  nombreTipo: string;
  /** Secuencia como número, sin los ceros de la izquierda. */
  secuencia: number;
}

/** `true` si el código es un tipo de e-CF que existe. */
export const esTipoECF = (tipo: number | string): boolean =>
  Object.prototype.hasOwnProperty.call(TIPOS_ECF, Number(tipo));

/**
 * Separa un e-NCF en tipo y secuencia.
 *
 * @returns Las partes, o `undefined` si no tiene 13 caracteres, no empieza
 * por `E` o el tipo no existe
 */
export const desglosarENCF = (encf: string): ENCFDesglosado | undefined => {
  const limpio = String(encf ?? '')
    .trim()
    .toUpperCase();
  const partes = PATRON_ENCF.exec(limpio);
  if (!partes) return undefined;
  const tipo = Number(partes[1]);
  if (!esTipoECF(tipo)) return undefined;
  return {
    encf: limpio,
    tipo: tipo as TipoECF,
    nombreTipo: TIPOS_ECF[tipo as TipoECF],
    secuencia: Number(partes[2]),
  };
};

/** `true` si el e-NCF tiene la forma correcta y un tipo que existe. */
export const esENCFValido = (encf: string): boolean =>
  desglosarENCF(encf) !== undefined;

/**
 * Arma un e-NCF a partir del tipo y la secuencia.
 *
 * @example construirENCF(31, 1) // 'E310000000001'
 * @throws Error si el tipo no existe o la secuencia no cabe en 10 dígitos
 */
export const construirENCF = (
  tipo: TipoECF | number,
  secuencia: number
): string => {
  if (!esTipoECF(tipo)) {
    throw new Error(`El tipo de e-CF ${tipo} no existe`);
  }
  if (
    !Number.isSafeInteger(secuencia) ||
    secuencia < 1 ||
    secuencia > 9_999_999_999
  ) {
    throw new Error(
      `La secuencia ${secuencia} no es válida: debe ser un entero de 1 a 9999999999`
    );
  }
  return `E${tipo}${String(secuencia).padStart(10, '0')}`;
};

/**
 * Nombre del archivo XML que pide la DGII: RNC del emisor + e-NCF + `.xml`.
 *
 * @example nombreArchivoECF('101672919', 'E310000000001') // '101672919E310000000001.xml'
 * @throws Error si el RNC o el e-NCF no tienen la forma correcta
 */
export const nombreArchivoECF = (rncEmisor: string, encf: string): string => {
  const rnc = String(rncEmisor ?? '').replace(/[\s-]/g, '');
  if (!/^(\d{9}|\d{11})$/.test(rnc)) {
    throw new Error(`El RNC del emisor ${rncEmisor} debe tener 9 u 11 dígitos`);
  }
  const partes = desglosarENCF(encf);
  if (!partes) {
    throw new Error(`El e-NCF ${encf} no es válido`);
  }
  return `${rnc}${partes.encf}.xml`;
};
