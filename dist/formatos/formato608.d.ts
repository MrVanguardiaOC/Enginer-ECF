import { ProblemaFormato } from './comun';
/**
 * Formato de Envío de Comprobantes Fiscales Anulados (608).
 *
 * Fuentes: Norma General 07-2018, artículo 5 y Anexo C (encabezado, detalle
 * y TXT separado por pipe), y el Instructivo de Llenado y Remisión del
 * Formato 608 de la DGII, febrero 2019. Rige desde el período de mayo 2018.
 */
/**
 * Tipos de anulación del 608, del 1 al 10, como los listan el Anexo C de la
 * NG 07-2018 y el instructivo de febrero 2019. La herramienta de 2015 traía
 * solo del 01 al 09, con otro orden.
 */
export declare const TIPOS_ANULACION_608: {
    readonly 1: "Deterioro de factura preimpresa";
    readonly 2: "Errores de impresión (factura preimpresa)";
    readonly 3: "Impresión defectuosa";
    readonly 4: "Corrección de la información";
    readonly 5: "Cambio de productos";
    readonly 6: "Devolución de productos";
    readonly 7: "Omisión de productos";
    readonly 8: "Errores en secuencia de NCF";
    readonly 9: "Por cese de operaciones";
    readonly 10: "Pérdida o hurto de talonarios";
};
export type TipoAnulacion608 = keyof typeof TIPOS_ANULACION_608;
/**
 * Series y tipos de NCF que acepta la herramienta de pre-validación del 608
 * de la DGII (macro `cmdValidar_Click` de la hoja de la NG 07-2018).
 */
export declare const SERIES_NCF_608: readonly ["A", "B", "P", "Q"];
export declare const TIPOS_NCF_608: readonly ["01", "02", "03", "04", "11", "12", "13", "14", "15", "16", "17"];
/**
 * `true` si el número tiene la forma de NCF que acepta el 608: 11
 * posiciones (serie + tipo en las posiciones 2 y 3 + 8 de secuencia) o 19
 * (formato anterior a 2019, con el tipo en las posiciones 10 y 11), de las
 * series A, B, P o Q. Los e-NCF no van en el 608: se anulan con la
 * Anulación de e-NCF (ANECF, `crearAnulacionENCF`).
 */
export declare const esNCFFormato608: (ncf: string) => boolean;
/** Máximo de registros por envío del 608, según el instructivo. */
export declare const MAXIMO_REGISTROS_608 = 4999;
/** Un comprobante anulado, tal como lo pasas. */
export interface Anulado608 {
    /** Número de comprobante fiscal que se anula. */
    ncf: string;
    /**
     * Fecha del campo "Fecha Comprobante": el Anexo C dice que es la fecha en
     * que se anuló el NCF. `AAAAMMDD`, `DD-MM-AAAA`, `AAAA-MM-DD` o `Date`.
     */
    fecha: string | Date;
    /** Razón de la anulación, del 1 al 10. */
    tipoAnulacion: number;
}
/** Un registro del 608 ya revisado, en el orden de columnas de la herramienta. */
export interface Registro608 {
    /** 1. Número de comprobante fiscal. */
    ncf: string;
    /** 2. Fecha de comprobante, `AAAAMMDD`. */
    fechaComprobante: string;
    /** 3. Tipo de anulación, del 1 al 10. */
    tipoAnulacion: number;
}
/** Resultado de `generarFormato608`. */
export interface Formato608 {
    encabezado: {
        rncOCedula: string;
        periodo: string;
        cantidadRegistros: number;
    };
    registros: Registro608[];
    /** Si hay errores, no se debe enviar. */
    errores: ProblemaFormato[];
    /** Nombre del TXT que genera la herramienta de la DGII. */
    nombreArchivo: string;
    /** Día 15 del mes siguiente al período, `AAAA-MM-DD`. */
    fechaLimite?: string;
    /**
     * Filas separadas por tabulador, en el orden de columnas de la "Herramienta
     * de Envío Formato 608", para pegarlas en el detalle si usas la herramienta.
     */
    planilla: string;
    /**
     * El TXT del Anexo C: encabezado `608|RNC|AAAAMM|cantidad` y una línea
     * `NCF|AAAAMMDD|tipo` por registro. Vacío si hay errores.
     */
    txt: string;
}
/**
 * Arma el Formato 608 de un período y revisa cada registro con las reglas de
 * la norma y del instructivo: período `AAAAMM` desde 201805, RNC o cédula del
 * remitente, fecha `AAAAMMDD`, tipo de anulación del 1 al 10 y no más de
 * 4,999 registros. Además, el motor marca como error un comprobante repetido
 * en el mismo envío. Si no hay errores, devuelve el TXT listo para subir.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`
 * @param anulados Comprobantes anulados del período
 */
export declare const generarFormato608: (rncOCedula: string, periodo: string, anulados: readonly Anulado608[]) => Formato608;
