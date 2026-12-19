"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Digest = exports.expandirVacios = void 0;
const crypto_1 = __importDefault(require("crypto"));
const xmldom_1 = require("@xmldom/xmldom");
/**
 * xmldom escribe un elemento vacío como `<Comprador/>`, pero la forma canónica
 * (C14N) que firma la DGII lo escribe como `<Comprador></Comprador>`. Sin esto,
 * un documento con una etiqueta vacía salía con un resumen distinto al que
 * calcula cualquier verificador, y la firma no cuadraba.
 */
const expandirVacios = (xml) => xml.replace(/<([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+="[^"]*")*)\s*\/>/g, '<$1$2></$1>');
exports.expandirVacios = expandirVacios;
/**
 * Resumen SHA-256 del XML canónico, calculado como lo hace la DGII (y su
 * implementación de referencia en .NET).
 *
 * Los atributos del elemento raíz se ordenan antes de calcular el resumen, así
 * `xmlns:xsi … xmlns:xsd` y `xmlns:xsd … xmlns:xsi` dan el mismo resultado.
 * Sin esto, el resumen de un `SemillaModel` no coincidía con el de la DGII.
 * Crédito: Victor Santos, autor original de dgii-ecf.
 */
class Digest {
    sortElements = (elements) => Array.from(elements).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    getHash = (xml) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const doc = new xmldom_1.DOMParser().parseFromString(xml, 'text/xml');
        const root = doc.childNodes[0];
        Object.assign(root.attributes, this.sortElements(root.attributes));
        return crypto_1.default
            .createHash('sha256')
            .update((0, exports.expandirVacios)(doc.toString()), 'utf8')
            .digest('base64');
    };
    getAlgorithmName = () => 'http://www.w3.org/2001/04/xmlenc#sha256';
}
exports.Digest = Digest;
exports.default = Digest;
//# sourceMappingURL=Digest.js.map