/**
 * Lectura de nodos de xml-js en modo compacto (`{ _text: '...' }`), que usan
 * los validadores de e-CF.
 */

export type Nodo = Record<string, unknown> | undefined;

/** Texto de un nodo, recortado; `undefined` si falta o está vacío. */
export const texto = (nodo: unknown): string | undefined => {
  if (nodo === undefined || nodo === null) return undefined;
  if (typeof nodo === 'string' || typeof nodo === 'number') {
    const t = String(nodo).trim();
    return t === '' ? undefined : t;
  }
  if (typeof nodo === 'object' && '_text' in (nodo as object)) {
    return texto((nodo as { _text: unknown })._text);
  }
  return undefined;
};

/** Hijo de un nodo por nombre. */
export const hijo = (nodo: Nodo, nombre: string): Nodo =>
  (nodo?.[nombre] as Nodo) ?? undefined;

/** xml-js deja un elemento repetido como arreglo y uno solo como objeto. */
export const comoLista = (valor: unknown): unknown[] =>
  valor === undefined || valor === null
    ? []
    : Array.isArray(valor)
      ? valor
      : [valor];

/** Número de un nodo; `undefined` si falta o no es un número. */
export const numero = (nodo: unknown): number | undefined => {
  const t = texto(nodo);
  if (t === undefined || !/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return Number(t);
};

/** Convierte `DD-MM-YYYY` en fecha UTC; `undefined` si no es una fecha real. */
export const leerFecha = (valor: string): Date | undefined => {
  const partes = /^(\d{2})-(\d{2})-(\d{4})$/.exec(valor);
  if (!partes) return undefined;
  const [dia, mes, anio] = [
    Number(partes[1]),
    Number(partes[2]),
    Number(partes[3]),
  ];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return undefined;
  }
  return fecha;
};
