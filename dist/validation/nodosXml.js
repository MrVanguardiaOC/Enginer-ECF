"use strict";
/**
 * Lectura de nodos de xml-js en modo compacto (`{ _text: '...' }`), que usan
 * los validadores de e-CF.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.leerFecha = exports.numero = exports.comoLista = exports.hijo = exports.texto = void 0;
/** Texto de un nodo, recortado; `undefined` si falta o está vacío. */
const texto = (nodo) => {
    if (nodo === undefined || nodo === null)
        return undefined;
    if (typeof nodo === 'string' || typeof nodo === 'number') {
        const t = String(nodo).trim();
        return t === '' ? undefined : t;
    }
    if (typeof nodo === 'object' && '_text' in nodo) {
        return (0, exports.texto)(nodo._text);
    }
    return undefined;
};
exports.texto = texto;
/** Hijo de un nodo por nombre. */
const hijo = (nodo, nombre) => nodo?.[nombre] ?? undefined;
exports.hijo = hijo;
/** xml-js deja un elemento repetido como arreglo y uno solo como objeto. */
const comoLista = (valor) => valor === undefined || valor === null
    ? []
    : Array.isArray(valor)
        ? valor
        : [valor];
exports.comoLista = comoLista;
/** Número de un nodo; `undefined` si falta o no es un número. */
const numero = (nodo) => {
    const t = (0, exports.texto)(nodo);
    if (t === undefined || !/^-?\d+(\.\d+)?$/.test(t))
        return undefined;
    return Number(t);
};
exports.numero = numero;
/** Convierte `DD-MM-YYYY` en fecha UTC; `undefined` si no es una fecha real. */
const leerFecha = (valor) => {
    const partes = /^(\d{2})-(\d{2})-(\d{4})$/.exec(valor);
    if (!partes)
        return undefined;
    const [dia, mes, anio] = [
        Number(partes[1]),
        Number(partes[2]),
        Number(partes[3]),
    ];
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    if (fecha.getUTCFullYear() !== anio ||
        fecha.getUTCMonth() !== mes - 1 ||
        fecha.getUTCDate() !== dia) {
        return undefined;
    }
    return fecha;
};
exports.leerFecha = leerFecha;
//# sourceMappingURL=nodosXml.js.map