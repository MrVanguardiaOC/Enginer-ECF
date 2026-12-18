"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.limitEcfFieldLengths = exports.limitEcfFieldLengthsInDocument = exports.truncateEcfText = exports.ECF_FIELD_MAX_LENGTHS = void 0;
/**
 * Largo máximo de los campos de texto libre de un e-CF, según el XSD de la
 * DGII (e-CF 31 v1.0 `AlfNum<N>Type`; `RazonModificacion` del XSD de los
 * e-CF 33/34).
 *
 * La DGII rechaza el documento completo cuando uno de estos es muy largo
 * ("The actual length is greater than the MaxLength value") y aun así marca
 * su e-NCF como usado, así que el número se pierde. Recortar el texto siempre
 * es mejor: el texto completo de un ítem puede ir en `DescripcionItem` (1000).
 *
 * Solo se listan nombres, direcciones, contactos y descripciones. Los
 * identificadores (`CodigoItem`, `TipoCodigo`, `CodigoVendedor`, `CodigoInternoComprador`,
 * `NumeroFacturaInterna`, `NumeroOrdenCompra`, `Sucursal`, `Placa`, …) y los
 * campos con formato (correos, URLs, fechas, RNC, montos) NO se listan a
 * propósito: dos códigos con el mismo prefijo chocarían al recortarlos, y un
 * valor con formato recortado es otro valor inválido. Un identificador muy
 * largo se debe corregir en su origen.
 */
exports.ECF_FIELD_MAX_LENGTHS = {
    // Emisor
    RazonSocialEmisor: 150,
    NombreComercial: 150,
    DireccionEmisor: 100,
    ActividadEconomica: 100,
    InformacionAdicionalEmisor: 250,
    // Comprador
    RazonSocialComprador: 150,
    ContactoComprador: 80,
    DireccionComprador: 100,
    InformacionAdicionalComprador: 150,
    DireccionEntrega: 100,
    ContactoEntrega: 100,
    // Detalle
    NombreItem: 80,
    DescripcionItem: 1000,
    DescripcionSubtotal: 40,
    DescripcionDescuentooRecargo: 45,
    // Información de referencia (notas de crédito/débito)
    RazonModificacion: 90,
};
/**
 * Quita espacios de los extremos de `value` y lo recorta a `maxLength`
 * caracteres. Cuenta puntos de código Unicode y no unidades UTF-16, así un
 * emoji nunca se parte a la mitad. Un recorte nunca deja un espacio al final.
 */
const truncateEcfText = (value, maxLength) => {
    const trimmed = value.trim();
    const chars = Array.from(trimmed);
    if (chars.length <= maxLength) {
        return trimmed;
    }
    return chars.slice(0, maxLength).join('').trimEnd();
};
exports.truncateEcfText = truncateEcfText;
const ELEMENT_NODE = 1;
const TEXT_NODE = 3;
const CDATA_SECTION_NODE = 4;
const textOf = (el) => {
    let text = '';
    for (let i = 0; i < el.childNodes.length; i++) {
        const child = el.childNodes[i];
        if (child.nodeType === ELEMENT_NODE) {
            return null; // no es una hoja: aquí no hay nada que recortar
        }
        if (child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE) {
            text += child.nodeValue ?? '';
        }
    }
    return text;
};
const setText = (el, value) => {
    while (el.firstChild) {
        el.removeChild(el.firstChild);
    }
    el.appendChild(el.ownerDocument.createTextNode(value));
};
/**
 * Recorta, en el mismo documento, todo campo de texto libre de un e-CF leído
 * que pase su límite de la DGII (ver {@link ECF_FIELD_MAX_LENGTHS}). Devuelve los campos recortados.
 */
const limitEcfFieldLengthsInDocument = (doc, options = {}) => {
    const truncated = [];
    const visit = (el) => {
        const name = el.localName || el.nodeName;
        const maxLength = exports.ECF_FIELD_MAX_LENGTHS[name];
        if (maxLength !== undefined) {
            const original = textOf(el);
            if (original !== null && Array.from(original).length > maxLength) {
                const value = (0, exports.truncateEcfText)(original, maxLength);
                setText(el, value);
                const info = { field: name, maxLength, original, truncated: value };
                truncated.push(info);
                options.onFieldTruncated?.(info);
                return;
            }
        }
        for (let i = 0; i < el.childNodes.length; i++) {
            const child = el.childNodes[i];
            if (child.nodeType === ELEMENT_NODE) {
                visit(child);
            }
        }
    };
    if (doc.documentElement) {
        visit(doc.documentElement);
    }
    return truncated;
};
exports.limitEcfFieldLengthsInDocument = limitEcfFieldLengthsInDocument;
/**
 * Igual que {@link limitEcfFieldLengthsInDocument}, pero para el objeto que se
 * pasa a `Transformer.json2xml()` (forma compacta de xml-js: un campo es texto,
 * número o `{ _text: string }`). Un número más largo que el límite se vuelve el
 * texto recortado. Devuelve un objeto nuevo; no cambia el de entrada.
 */
const limitEcfFieldLengths = (payload, options = {}) => {
    const walk = (node, key) => {
        const maxLength = key !== undefined ? exports.ECF_FIELD_MAX_LENGTHS[key] : undefined;
        if (maxLength !== undefined && typeof node === 'string') {
            return cut(key, node, maxLength);
        }
        // json2xml escribe un número en un campo de texto como su forma de texto, así
        // que se mide (y, si es muy largo, se recorta) como ese mismo texto.
        if (maxLength !== undefined && typeof node === 'number') {
            const text = String(node);
            return Array.from(text).length > maxLength
                ? cut(key, text, maxLength)
                : node;
        }
        if (Array.isArray(node)) {
            return node.map((item) => walk(item, key));
        }
        if (node !== null && typeof node === 'object') {
            const obj = node;
            if (maxLength !== undefined && typeof obj._text === 'string') {
                return { ...obj, _text: cut(key, obj._text, maxLength) };
            }
            return Object.keys(obj).reduce((acc, k) => {
                acc[k] = walk(obj[k], k);
                return acc;
            }, {});
        }
        return node;
    };
    const cut = (field, original, maxLength) => {
        if (Array.from(original).length <= maxLength) {
            return original;
        }
        const value = (0, exports.truncateEcfText)(original, maxLength);
        options.onFieldTruncated?.({
            field,
            maxLength,
            original,
            truncated: value,
        });
        return value;
    };
    return walk(payload);
};
exports.limitEcfFieldLengths = limitEcfFieldLengths;
//# sourceMappingURL=limitEcfFieldLengths.js.map