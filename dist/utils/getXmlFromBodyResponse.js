"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getXmlFromBodyResponse = void 0;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Saca el XML del cuerpo de una respuesta, por ejemplo al recibir una aprobación comercial
 * @param body Cuerpo de la respuesta
 * @param lasTagName ACECF (aprobación comercial) o ARECF (acuse de recibo de un e-CF)
 * @returns El documento XML, o `undefined` si no está en el cuerpo
 */
const getXmlFromBodyResponse = (body, lasTagName = 'ACECF') => {
    const regex = new RegExp(`<\\?xml[\\s\\S]*?<\\/${escapeRegExp(lasTagName)}>`);
    const match = body.match(regex);
    return match ? match[0] : undefined;
};
exports.getXmlFromBodyResponse = getXmlFromBodyResponse;
//# sourceMappingURL=getXmlFromBodyResponse.js.map