"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.editXmlValue = void 0;
const xmldom_1 = require("@xmldom/xmldom");
/**
 * Cambia el texto del primer elemento con ese nombre dentro de un XML.
 *
 * Se reemplaza todo el contenido del elemento por un solo nodo de texto.
 * Antes solo se tocaba el primer hijo, así que un elemento con varios nodos
 * de texto (por ejemplo, texto y un comentario) quedaba con restos del valor
 * viejo.
 *
 * @param xml XML de entrada
 * @param name Nombre de la etiqueta, por ejemplo `CodigoSeguridadeCF`
 * @param value Valor nuevo
 * @returns El XML con el valor cambiado
 * @throws Error si el elemento no existe
 */
const editXmlValue = (xml, name, value) => {
    const documento = new xmldom_1.DOMParser().parseFromString(xml, 'text/xml');
    const elemento = documento.getElementsByTagName(name)[0];
    if (!elemento) {
        throw new Error(`No se encontró el elemento ${name} en el XML`);
    }
    while (elemento.firstChild) {
        elemento.removeChild(elemento.firstChild);
    }
    elemento.appendChild(documento.createTextNode(value));
    return new xmldom_1.XMLSerializer().serializeToString(documento);
};
exports.editXmlValue = editXmlValue;
//# sourceMappingURL=editXmlValue.js.map