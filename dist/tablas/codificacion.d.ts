import { PROVINCIAS_MUNICIPIOS } from './ubicaciones';
/**
 * Tablas de codificación del Formato e-CF v1.0 de la DGII (anexos, págs. 59
 * a 87, versión de octubre 2025):
 *
 * - Tabla I: tipos de impuestos adicionales.
 * - Tabla II: monedas.
 * - Tabla III: provincias y municipios (en `ubicaciones.ts`).
 * - Tabla IV: unidades de medida.
 *
 * Los códigos coinciden con las listas cerradas de los XSD v1.0.
 */
/** Cómo se expresa la tasa de un impuesto adicional. */
export type TipoTasaImpuestoAdicional = 
/** Porcentaje sobre el monto (`10` es 10 %). */
'porcentaje'
/**
 * Monto fijo por unidad de referencia (ISC específico). La DGII lo ajusta
 * cada trimestre por inflación (Formato e-CF, Tabla I, nota 82), así que el
 * valor de la tabla es solo el de octubre 2025.
 */
 | 'especifico';
/** Un código de la Tabla I. */
export interface ImpuestoAdicional {
    /** Grupo del impuesto, como lo nombra la tabla. */
    tipo: string;
    /** Abreviatura de la tabla, cuando la trae. */
    abreviatura?: string;
    descripcion: string;
    /** Tasa del Formato e-CF v1.0 (octubre 2025). */
    tasa: number;
    tipoTasa: TipoTasaImpuestoAdicional;
}
/** Tabla I. Codificación tipos de impuestos adicionales (códigos 001 a 039). */
export declare const IMPUESTOS_ADICIONALES: Readonly<Record<string, ImpuestoAdicional>>;
/** Grupo de un código de impuesto adicional, según los rangos del Formato e-CF. */
export type GrupoImpuestoAdicional = 
/** 001 a 005: van en `MontoOtrosImpuestosAdicionales`. */
'otros'
/** 006 a 022: van en `MontoImpuestoSelectivoConsumoEspecifico`. */
 | 'iscEspecifico'
/** 023 a 039: van en `MontoImpuestoSelectivoConsumoAdvalorem`. */
 | 'iscAdvalorem';
/**
 * Grupo de un código de la Tabla I, o `undefined` si el código no existe.
 * Los rangos salen de los campos 107 a 109 del Formato e-CF v1.0.
 */
export declare const grupoImpuestoAdicional: (codigo: string) => GrupoImpuestoAdicional | undefined;
/** Tabla II. Codificación monedas (código ISO → nombre). */
export declare const MONEDAS: Readonly<Record<string, string>>;
/** Una unidad de la Tabla IV. */
export interface UnidadMedida {
    abreviatura: string;
    nombre: string;
}
/** Tabla IV. Codificación unidad de medida (código 1 a 62). */
export declare const UNIDADES_MEDIDA: Readonly<Record<string, UnidadMedida>>;
/** Código de la unidad "Granel" (Tabla IV): el ISC específico no se calcula. */
export declare const UNIDAD_GRANEL = "18";
/** Abreviatura de una unidad de medida (`'43'` → `'UND'`), o `undefined`. */
export declare const abreviaturaUnidadMedida: (codigo: string | number | undefined) => string | undefined;
/** `true` si el código existe en la Tabla IV. */
export declare const esUnidadMedida: (codigo: string | number) => boolean;
/** `true` si el código existe en la Tabla III. */
export declare const esCodigoUbicacion: (codigo: string) => boolean;
/**
 * Nombre de un código de la Tabla III, para imprimirlo: sin el prefijo
 * "PROVINCIA" o "MUNICIPIO", sin el punto final y en mayúsculas iniciales
 * (`'320100'` → `'Santo Domingo Este'`). Devuelve `undefined` si el código no
 * existe.
 */
export declare const nombreUbicacion: (codigo: string) => string | undefined;
/**
 * Tipo de un código de la Tabla III: provincia (`XX0000`), municipio
 * (`XXYY00`) o distrito municipal (`XXYYZZ`).
 */
export declare const tipoUbicacion: (codigo: string) => "provincia" | "municipio" | "distritoMunicipal" | undefined;
/** Código de la provincia a la que pertenece un código de la Tabla III. */
export declare const provinciaDe: (codigo: string) => string | undefined;
export { PROVINCIAS_MUNICIPIOS };
