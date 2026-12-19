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
export declare const TIPOS_ECF: {
    readonly 31: "Factura de Crédito Fiscal Electrónica";
    readonly 32: "Factura de Consumo Electrónica";
    readonly 33: "Nota de Débito Electrónica";
    readonly 34: "Nota de Crédito Electrónica";
    readonly 41: "Compras Electrónico";
    readonly 43: "Gastos Menores Electrónico";
    readonly 44: "Regímenes Especiales Electrónico";
    readonly 45: "Gubernamental Electrónico";
    readonly 46: "Exportación Electrónico";
    readonly 47: "Pagos al Exterior Electrónico";
};
/** Código numérico de un tipo de e-CF. */
export type TipoECF = keyof typeof TIPOS_ECF;
/** Partes de un e-NCF válido. */
export interface ENCFDesglosado {
    encf: string;
    tipo: TipoECF;
    nombreTipo: string;
    /** Secuencia como número, sin los ceros de la izquierda. */
    secuencia: number;
}
/** `true` si el código es un tipo de e-CF que existe. */
export declare const esTipoECF: (tipo: number | string) => boolean;
/**
 * Separa un e-NCF en tipo y secuencia.
 *
 * @returns Las partes, o `undefined` si no tiene 13 caracteres, no empieza
 * por `E` o el tipo no existe
 */
export declare const desglosarENCF: (encf: string) => ENCFDesglosado | undefined;
/** `true` si el e-NCF tiene la forma correcta y un tipo que existe. */
export declare const esENCFValido: (encf: string) => boolean;
/**
 * Arma un e-NCF a partir del tipo y la secuencia.
 *
 * @example construirENCF(31, 1) // 'E310000000001'
 * @throws Error si el tipo no existe o la secuencia no cabe en 10 dígitos
 */
export declare const construirENCF: (tipo: TipoECF | number, secuencia: number) => string;
/**
 * Nombre del archivo XML que pide la DGII: RNC del emisor + e-NCF + `.xml`.
 *
 * @example nombreArchivoECF('101672919', 'E310000000001') // '101672919E310000000001.xml'
 * @throws Error si el RNC o el e-NCF no tienen la forma correcta
 */
export declare const nombreArchivoECF: (rncEmisor: string, encf: string) => string;
