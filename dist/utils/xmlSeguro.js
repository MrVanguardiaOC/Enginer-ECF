"use strict";
/**
 * Defensas para XML que llega de afuera (de otro emisor, de un comprador o de
 * un archivo del usuario).
 *
 * Los lectores que usa el motor (@xmldom/xmldom y sax, por xml-js) no buscan
 * entidades externas ni expanden entidades propias, así que hoy no hay XXE ni
 * "billion laughs". Aun así, un e-CF, un acuse o una aprobación comercial nunca
 * traen `<!DOCTYPE>`: rechazarlo de entrada cierra la puerta si algún día se
 * cambia de lector, y evita que esos lectores llenen la consola de errores.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.asegurarXmlSinDoctype = exports.tieneDoctype = void 0;
/** `true` si el texto trae una declaración `<!DOCTYPE` o `<!ENTITY`. */
const tieneDoctype = (xml) => /<!\s*(DOCTYPE|ENTITY)/i.test(xml);
exports.tieneDoctype = tieneDoctype;
/** Lanza un error si el XML trae `<!DOCTYPE>` o `<!ENTITY>`. */
const asegurarXmlSinDoctype = (xml) => {
    if ((0, exports.tieneDoctype)(xml)) {
        throw new Error('XML rechazado: trae una declaración DOCTYPE o ENTITY, que ningún documento de la DGII usa');
    }
};
exports.asegurarXmlSinDoctype = asegurarXmlSinDoctype;
//# sourceMappingURL=xmlSeguro.js.map