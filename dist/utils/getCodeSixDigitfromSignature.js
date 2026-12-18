"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCodeSixDigitfromSignature = void 0;
const xmldom_1 = require("@xmldom/xmldom");
/**
 * Código de Seguridad. Debe ser indicado en palabras, debajo del código QR, los
primeros seis (6) dígitos del hash del SignatureValue de la factura de consumo
electrónica menor a DOP$250 mil.
 * @param signedXml XML firmado
 */
const getCodeSixDigitfromSignature = (signedXml) => {
    const doc = new xmldom_1.DOMParser().parseFromString(signedXml, 'text/xml');
    const node = doc.getElementsByTagNameNS('*', 'SignatureValue')[0];
    if (!node) {
        throw new Error('SignatureValue not found');
    }
    return node.textContent?.replace(/\s+/g, '').slice(0, 6);
};
exports.getCodeSixDigitfromSignature = getCodeSixDigitfromSignature;
//# sourceMappingURL=getCodeSixDigitfromSignature.js.map