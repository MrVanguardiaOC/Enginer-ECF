import { validarRNCoCedula } from '../validation/identificadores';
import { esENCFValido } from '../validation/encf';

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
export const revisarPeriodo = (periodo: string): string | undefined => {
  if (!/^\d{6}$/.test(periodo)) {
    return `El período ${periodo} debe tener 6 posiciones numéricas, en formato AAAAMM`;
  }
  const mes = Number(periodo.slice(4));
  if (mes < 1 || mes > 12) return `El mes del período ${periodo} no existe`;
  return undefined;
};

/**
 * Fecha límite de envío de un período: el día 15 del mes siguiente (Norma
 * General 07-2018, según los instructivos de llenado de los formatos 606 y
 * 608). Se devuelve como `AAAA-MM-DD`. Si el día 15 cae en fin de semana o
 * feriado, la DGII puede correrlo; el motor no lo calcula.
 */
export const fechaLimiteEnvioFormato = (periodo: string): string => {
  const error = revisarPeriodo(periodo);
  if (error) throw new Error(error);
  let anio = Number(periodo.slice(0, 4));
  let mes = Number(periodo.slice(4)) + 1;
  if (mes === 13) {
    mes = 1;
    anio += 1;
  }
  return `${anio}-${String(mes).padStart(2, '0')}-15`;
};

/**
 * Convierte una fecha a `AAAAMMDD`. Acepta `AAAAMMDD`, `DD-MM-AAAA` (la de los
 * e-CF), `AAAA-MM-DD` o un `Date` (se toma su fecha UTC). Devuelve `undefined`
 * si no es una fecha real.
 */
export const fechaFormato = (valor: string | Date): string | undefined => {
  let anio: number, mes: number, dia: number;
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return undefined;
    anio = valor.getUTCFullYear();
    mes = valor.getUTCMonth() + 1;
    dia = valor.getUTCDate();
  } else {
    const t = valor.trim();
    let m: RegExpExecArray | null;
    if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(t))) {
      [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    } else if ((m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(t))) {
      [dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])];
    } else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) {
      [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    } else {
      return undefined;
    }
    const d = new Date(Date.UTC(anio, mes - 1, dia));
    if (
      d.getUTCFullYear() !== anio ||
      d.getUTCMonth() !== mes - 1 ||
      d.getUTCDate() !== dia
    ) {
      return undefined;
    }
  }
  return `${anio}${String(mes).padStart(2, '0')}${String(dia).padStart(2, '0')}`;
};

/**
 * Revisa el RNC o la cédula de quien remite el formato.
 * Devuelve el número limpio y, si algo falla, el mensaje.
 */
export const revisarRemitente = (
  rncOCedula: string
): { numero: string; error?: string } => {
  const r = validarRNCoCedula(rncOCedula);
  if (!r.formatoValido) {
    return {
      numero: r.numero,
      error: `${rncOCedula} no es un RNC (9 dígitos) ni una cédula (11 dígitos)`,
    };
  }
  if (!r.digitoValido) {
    return {
      numero: r.numero,
      error: `El dígito verificador de ${r.numero} no cuadra`,
    };
  }
  return { numero: r.numero };
};

/**
 * Forma del número de comprobante: NCF serie B (11 posiciones), e-NCF (13) o
 * NCF anterior a 2019 (19). Solo revisa la forma; la DGII valida que exista.
 */
export const esNumeroComprobante = (ncf: string): boolean =>
  /^B\d{10}$/.test(ncf) || esENCFValido(ncf) || /^[A-Z]\d{18}$/.test(ncf);

/**
 * Nombre del archivo que genera la herramienta de la DGII:
 * `DGII_F_<formato>_<RNC o cédula>_<AAAAMM>.TXT`.
 */
export const nombreArchivoFormato = (
  formato: '606' | '607' | '608',
  rncOCedula: string,
  periodo: string
): string => `DGII_F_${formato}_${rncOCedula}_${periodo}.TXT`;

/**
 * Primer período que cubren los formatos de la Norma General 07-2018: mayo
 * de 2018 (artículo 14 de la norma).
 */
export const PRIMER_PERIODO_NG_07_2018 = '201805';

/**
 * Como `revisarPeriodo`, pero además rechaza los períodos anteriores a mayo
 * de 2018, que se envían con los formatos viejos.
 */
export const revisarPeriodoNG0718 = (periodo: string): string | undefined => {
  const error = revisarPeriodo(periodo);
  if (error) return error;
  if (periodo < PRIMER_PERIODO_NG_07_2018) {
    return `El período ${periodo} es anterior a mayo 2018: esos meses van con los formatos viejos, no con los de la Norma General 07-2018`;
  }
  return undefined;
};

/** Largo máximo de un monto en el TXT, con el punto incluido (N12). */
export const LARGO_MONTO_FORMATO = 12;

/**
 * Lee un monto de un formato: número o texto con punto decimal, sin
 * separador de miles. Devuelve `undefined` si no es un número finito.
 */
export const leerMonto = (
  valor: number | string | null | undefined
): number | undefined => {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : undefined;
  }
  if (typeof valor !== 'string' || valor.trim() === '') return undefined;
  const t = valor.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t);
};

/**
 * Escribe un monto como lo piden los anexos de la NG 07-2018: con punto
 * decimal y dos decimales, sin separador de miles. Ejemplo: `1500.00`.
 */
export const montoFormato = (monto: number): string =>
  (Math.round(monto * 100) / 100).toFixed(2);

/**
 * Revisa un monto de un formato: que sea un número, no negativo, con dos
 * decimales como mucho y que quepa en 12 posiciones con el punto.
 * Devuelve el mensaje de error o `undefined`.
 */
export const revisarMonto = (
  valor: number | string | null | undefined
): string | undefined => {
  const monto = leerMonto(valor);
  if (monto === undefined) return `${String(valor)} no es un monto válido`;
  if (monto < 0) return `${String(valor)} es negativo`;
  if (Math.abs(Math.round(monto * 100) - monto * 100) > 1e-6) {
    return `${String(valor)} tiene más de dos decimales`;
  }
  if (montoFormato(monto).length > LARGO_MONTO_FORMATO) {
    return `${String(valor)} no cabe en ${LARGO_MONTO_FORMATO} posiciones`;
  }
  return undefined;
};

/** Código de una tabla con dos posiciones (N2 o A2): `1` → `01`. */
export const codigoDosPosiciones = (codigo: number): string =>
  String(codigo).padStart(2, '0');

/**
 * Fin de línea del TXT. Las herramientas de pre-validación de la DGII
 * (hojas de Excel de la NG 07-2018) escriben el archivo con `Print #` de VBA,
 * que termina cada línea en CR+LF; la última línea se escribe con `;` y queda
 * sin salto final.
 */
export const FIN_LINEA_TXT = '\r\n';

/**
 * Arma el TXT de un formato de envío: primero el encabezado (código de
 * información, RNC o cédula, período y cantidad de registros, sin contar el
 * encabezado, sin ceros a la izquierda) y después una línea por registro.
 * Los campos van separados por pipe (`|`), como dice la nota de cada anexo de
 * la NG 07-2018, y sin espacios (la herramienta les aplica `Trim`). Un campo
 * que no aplica queda vacío entre dos pipes. Las líneas terminan en CR+LF,
 * sin salto después de la última, como el archivo de la herramienta.
 */
export const armarTxtFormato = (
  codigo: '606' | '607' | '608',
  rncOCedula: string,
  periodo: string,
  filas: readonly (readonly string[])[]
): string =>
  [
    [codigo, rncOCedula, periodo, String(filas.length)].join('|'),
    ...filas.map((f) => f.map((c) => c.trim()).join('|')),
  ].join(FIN_LINEA_TXT);

/**
 * Umbral de las facturas de consumo que se detallan en el 607 (artículo 4
 * de la NG 07-2018): RD$50,000 en mayo y junio de 2018, y RD$250,000 desde
 * julio de 2018 por la Norma General 10-2018 (así lo dice la Guía
 * informativa sobre los formatos de envío de datos de la DGII). Las de menos
 * van resumidas en el módulo de la Oficina Virtual.
 */
export const umbralConsumo607 = (periodo: string): number =>
  periodo < '201807' ? 50000 : 250000;
