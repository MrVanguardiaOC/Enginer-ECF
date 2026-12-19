/**
 * Piezas comunes de los formatos de envío de datos de la DGII (606, 607 y
 * 608), según la Norma General 07-2018 (Anexos A, B y C) y los instructivos
 * de llenado.
 */
/** Un problema encontrado al armar un formato. */
export interface ProblemaFormato {
    /** Número de registro (desde 1); `0` para el encabezado. */
    linea: number;
    campo: string;
    mensaje: string;
}
/**
 * Revisa un período `AAAAMM` (6 posiciones numéricas, mes de 01 a 12).
 * Devuelve el mensaje de error o `undefined` si está bien.
 */
export declare const revisarPeriodo: (periodo: string) => string | undefined;
/**
 * Fecha límite de envío de un período: el día 15 del mes siguiente (Norma
 * General 07-2018, según los instructivos de llenado de los formatos 606 y
 * 608). Se devuelve como `AAAA-MM-DD`. Si el día 15 cae en fin de semana o
 * feriado, la DGII puede correrlo; el motor no lo calcula.
 */
export declare const fechaLimiteEnvioFormato: (periodo: string) => string;
/**
 * Convierte una fecha a `AAAAMMDD`. Acepta `AAAAMMDD`, `DD-MM-AAAA` (la de los
 * e-CF), `AAAA-MM-DD` o un `Date` (se toma su fecha UTC). Devuelve `undefined`
 * si no es una fecha real.
 */
export declare const fechaFormato: (valor: string | Date) => string | undefined;
/**
 * Revisa el RNC o la cédula de quien remite el formato.
 * Devuelve el número limpio y, si algo falla, el mensaje.
 */
export declare const revisarRemitente: (rncOCedula: string) => {
    numero: string;
    error?: string;
};
/**
 * Forma del número de comprobante: NCF serie B (11 posiciones), e-NCF (13) o
 * NCF anterior a 2019 (19). Solo revisa la forma; la DGII valida que exista.
 */
export declare const esNumeroComprobante: (ncf: string) => boolean;
/**
 * Nombre del archivo que genera la herramienta de la DGII:
 * `DGII_F_<formato>_<RNC o cédula>_<AAAAMM>.TXT`.
 */
export declare const nombreArchivoFormato: (formato: "606" | "607" | "608", rncOCedula: string, periodo: string) => string;
/**
 * Primer período que cubren los formatos de la Norma General 07-2018: mayo
 * de 2018 (artículo 14 de la norma).
 */
export declare const PRIMER_PERIODO_NG_07_2018 = "201805";
/**
 * Como `revisarPeriodo`, pero además rechaza los períodos anteriores a mayo
 * de 2018, que se envían con los formatos viejos.
 */
export declare const revisarPeriodoNG0718: (periodo: string) => string | undefined;
/** Largo máximo de un monto en el TXT, con el punto incluido (N12). */
export declare const LARGO_MONTO_FORMATO = 12;
/**
 * Lee un monto de un formato: número o texto con punto decimal, sin
 * separador de miles. Devuelve `undefined` si no es un número finito.
 */
export declare const leerMonto: (valor: number | string | null | undefined) => number | undefined;
/**
 * Escribe un monto como lo piden los anexos de la NG 07-2018: con punto
 * decimal y dos decimales, sin separador de miles. Ejemplo: `1500.00`.
 */
export declare const montoFormato: (monto: number) => string;
/**
 * Revisa un monto de un formato: que sea un número, no negativo, con dos
 * decimales como mucho y que quepa en 12 posiciones con el punto.
 * Devuelve el mensaje de error o `undefined`.
 */
export declare const revisarMonto: (valor: number | string | null | undefined) => string | undefined;
/** Código de una tabla con dos posiciones (N2 o A2): `1` → `01`. */
export declare const codigoDosPosiciones: (codigo: number) => string;
/**
 * Fin de línea del TXT. Las herramientas de pre-validación de la DGII
 * (hojas de Excel de la NG 07-2018) escriben el archivo con `Print #` de VBA,
 * que termina cada línea en CR+LF; la última línea se escribe con `;` y queda
 * sin salto final.
 */
export declare const FIN_LINEA_TXT = "\r\n";
/**
 * Arma el TXT de un formato de envío: primero el encabezado (código de
 * información, RNC o cédula, período y cantidad de registros, sin contar el
 * encabezado, sin ceros a la izquierda) y después una línea por registro.
 * Los campos van separados por pipe (`|`), como dice la nota de cada anexo de
 * la NG 07-2018, y sin espacios (la herramienta les aplica `Trim`). Un campo
 * que no aplica queda vacío entre dos pipes. Las líneas terminan en CR+LF,
 * sin salto después de la última, como el archivo de la herramienta.
 */
export declare const armarTxtFormato: (codigo: "606" | "607" | "608", rncOCedula: string, periodo: string, filas: readonly (readonly string[])[]) => string;
/**
 * Umbral de las facturas de consumo que se detallan en el 607 (artículo 4
 * de la NG 07-2018): RD$50,000 en mayo y junio de 2018, y RD$250,000 desde
 * julio de 2018 por la Norma General 10-2018 (así lo dice la Guía
 * informativa sobre los formatos de envío de datos de la DGII). Las de menos
 * van resumidas en el módulo de la Oficina Virtual.
 */
export declare const umbralConsumo607: (periodo: string) => number;
