"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const xml_crypto_1 = require("xml-crypto");
const xmldom_1 = require("@xmldom/xmldom");
const Digest_1 = __importDefault(require("./custom/Digest"));
const limitEcfFieldLengths_1 = require("../utils/limitEcfFieldLengths");
const RSA_SHA256 = 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256';
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';
/**
 * URI privada con la que se registra nuestro `Digest`. El XML firmado sigue
 * declarando el estándar `xmlenc#sha256` (ver `Digest.getAlgorithmName`).
 */
const DGII_DIGEST_URI = 'http://myDigestAlgorithm';
const COMMENT_NODE = 8;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
class Signature {
    _privateKey;
    _certificatePEM;
    constructor(privateKey, certificatePEM) {
        if (!privateKey || !certificatePEM) {
            throw new Error('Signature needs the private key and the certificate PEM');
        }
        this._privateKey = privateKey;
        this._certificatePEM = certificatePEM;
    }
    /**
     * Quita comentarios y nodos de texto que solo tienen espacios: la DGII firma
     * con `preservewhitespace = false`.
     */
    cleanNodes = (node) => {
        for (let n = 0; n < node.childNodes.length; n++) {
            const child = node.childNodes[n];
            if (child.nodeType === COMMENT_NODE ||
                (child.nodeType === TEXT_NODE && !/\S/.test(child.nodeValue ?? ''))) {
                node.removeChild(child);
                n--;
            }
            else if (child.nodeType === ELEMENT_NODE) {
                this.cleanNodes(child);
            }
        }
    };
    /**
     * Lee un texto XML y falla ante cualquier error de formato.
     * @param xml - El documento XML como texto
     * @returns El documento leído
     * @throws Error si el XML no es válido o no se puede leer
     */
    parseXmlStrict = (xml) => {
        let parseError = null;
        const errorHandler = {
            warning: () => {
                // Las advertencias se ignoran a propósito: xmldom es tolerante por diseño
                // y muchos problemas recuperables dan advertencias que no afectan la firma
            },
            error: (msg) => {
                parseError = msg;
            },
            fatalError: (msg) => {
                parseError = msg;
            },
        };
        const doc = new xmldom_1.DOMParser({ errorHandler }).parseFromString(xml, 'text/xml');
        if (parseError) {
            throw new Error('Invalid XML: ' + parseError);
        }
        const rootElement = doc.documentElement;
        if (!rootElement) {
            throw new Error('Unable to parse XML or find root element');
        }
        // Detecta errores de lectura (xmldom los pone en un elemento <parsererror>)
        if (rootElement.nodeName === 'parsererror' ||
            rootElement.localName === 'parsererror') {
            throw new Error('Invalid XML: ' + (rootElement.textContent || 'Parse error'));
        }
        return doc;
    };
    /**
     * Firma un documento XML con firma digital según la DGII.
     *
     * @param xml - El documento XML a firmar, como texto
     * @param rootElName - Nombre del elemento raíz (opcional). Si no se pasa, se toma del XML.
     *                     Tipos comunes de la DGII: 'ECF', 'RFCE', 'ARECF', 'ACECF', 'ANECF', 'SemillaModel'
     *                     También sirve cualquier otro elemento, como 'Postulacion' o 'CustomDocument'.
     * @param options - En un `ECF`, los campos de texto libre que pasan el límite de la DGII se
     *                  recortan antes de firmar, salvo que `limitFieldLengths` sea `false` (ver {@link SignXmlOptions}).
     * @returns El XML firmado, con el elemento <Signature> incluido
     * @throws Error si el XML no es válido o no se puede leer
     *
     * @example
     * // Detecta solo el elemento raíz (lo más sencillo)
     * const signedXml = signature.signXml(xmlString);
     *
     * @example
     * // Indica el elemento raíz de forma explícita
     * const signedECF = signature.signXml(xmlString, 'ECF');
     *
     * @example
     * // Firma cualquier documento XML
     * const signedPostulacion = signature.signXml(postulacionXml);
     */
    signXml = (xml, rootElName, options = {}) => {
        // Se lee el XML una sola vez y con validación estricta, se indique o no la raíz
        const doc = this.parseXmlStrict(xml);
        // Detecta el elemento raíz si no se pasó, reusando el DOM ya leído
        const elementName = rootElName ||
            doc.documentElement.localName ||
            doc.documentElement.nodeName;
        const sig = new xml_crypto_1.SignedXml({
            privateKey: this._privateKey,
            publicCert: this._certificatePEM,
            signatureAlgorithm: RSA_SHA256,
            canonicalizationAlgorithm: C14N,
        });
        // La DGII pide el resumen sobre la forma canónica con los atributos xmlns
        // ordenados (ver Digest.ts). Se registra con una URI propia para que
        // xml-crypto use nuestra implementación y no su sha256 incluido.
        sig.HashAlgorithms[DGII_DIGEST_URI] = Digest_1.default;
        if (!/^[A-Za-z_][\w.-]*$/.test(elementName)) {
            throw new Error(`Invalid root element name: ${elementName}`);
        }
        sig.addReference({
            xpath: `//*[local-name(.)='${elementName}']`,
            transforms: [ENVELOPED],
            digestAlgorithm: DGII_DIGEST_URI,
            isEmptyUri: true,
        });
        // La firma cubre el texto final, así que los campos se recortan antes de firmar.
        if (elementName === 'ECF' && options.limitFieldLengths !== false) {
            (0, limitEcfFieldLengths_1.limitEcfFieldLengthsInDocument)(doc, {
                onFieldTruncated: options.onFieldTruncated,
            });
        }
        // Se reusa el mismo DOM leído: no hace falta leerlo dos veces
        this.cleanNodes(doc);
        sig.computeSignature(doc.toString());
        return sig.getSignedXml();
    };
}
exports.default = Signature;
//# sourceMappingURL=Signature.js.map