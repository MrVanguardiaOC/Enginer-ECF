/**
 * Lectura de nodos de xml-js en modo compacto (`{ _text: '...' }`), que usan
 * los validadores de e-CF.
 */
export type Nodo = Record<string, unknown> | undefined;
/** Texto de un nodo, recortado; `undefined` si falta o está vacío. */
export declare const texto: (nodo: unknown) => string | undefined;
/** Hijo de un nodo por nombre. */
export declare const hijo: (nodo: Nodo, nombre: string) => Nodo;
/** xml-js deja un elemento repetido como arreglo y uno solo como objeto. */
export declare const comoLista: (valor: unknown) => unknown[];
/** Número de un nodo; `undefined` si falta o no es un número. */
export declare const numero: (nodo: unknown) => number | undefined;
/** Convierte `DD-MM-YYYY` en fecha UTC; `undefined` si no es una fecha real. */
export declare const leerFecha: (valor: string) => Date | undefined;
