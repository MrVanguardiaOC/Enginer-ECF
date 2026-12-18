"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const node_forge_1 = __importDefault(require("node-forge"));
const formatName = (attributes) => attributes.map((attr) => `${attr.shortName}=${attr.value}`).join(', ');
const describeError = (err) => {
    const message = err instanceof Error ? err.message : String(err);
    // forge reporta una contraseña equivocada como un fallo de MAC o de descifrado.
    if (/mac could not be verified|invalid password|PKCS#12 MAC/i.test(message)) {
        return `Unable to open the .p12: wrong passphrase? (${message})`;
    }
    return message;
};
/**
 * Lee la llave privada y el certificado de firma de un archivo .p12 / .pfx.
 *
 * Los certificados emitidos para la DGII (Avansi, Viafirma, Cámara de
 * Comercio…) suelen traer la cadena completa. El certificado que se devuelve
 * es siempre el que corresponde a la llave privada, nunca uno de la CA.
 */
class P12Reader {
    passphrase;
    constructor(passphrase) {
        this.passphrase = passphrase;
    }
    parse = (p12Base64) => {
        const p12Der = node_forge_1.default.util.decode64(p12Base64);
        const p12Asn1 = node_forge_1.default.asn1.fromDer(p12Der);
        const p12 = node_forge_1.default.pkcs12.pkcs12FromAsn1(p12Asn1, false, this.passphrase);
        const keyBags = [
            ...(p12.getBags({ bagType: node_forge_1.default.pki.oids.pkcs8ShroudedKeyBag })[node_forge_1.default.pki.oids.pkcs8ShroudedKeyBag] ?? []),
            ...(p12.getBags({ bagType: node_forge_1.default.pki.oids.keyBag })[node_forge_1.default.pki.oids.keyBag] ?? []),
        ];
        const keyBag = keyBags.find((bag) => bag.key);
        if (!keyBag?.key) {
            throw new Error('Unable to get private key.');
        }
        const privateKey = keyBag.key;
        const certBags = (p12.getBags({ bagType: node_forge_1.default.pki.oids.certBag })[node_forge_1.default.pki.oids.certBag] ?? []).filter((bag) => bag.cert);
        if (!certBags.length) {
            throw new Error('Certificate bags not found');
        }
        const matchesKey = (cert) => {
            const publicKey = cert.publicKey;
            return (!!publicKey?.n &&
                publicKey.n.equals(privateKey.n) &&
                publicKey.e.equals(privateKey.e));
        };
        const certificate = (certBags.find((bag) => bag.cert && matchesKey(bag.cert)) ?? certBags[0]).cert;
        return { privateKey, certificate };
    };
    toData = ({ privateKey, certificate }) => ({
        key: node_forge_1.default.pki.privateKeyToPem(privateKey),
        cert: node_forge_1.default.pki.certificateToPem(certificate),
        publicKey: node_forge_1.default.pki.publicKeyToPem(certificate.publicKey),
    });
    toInfo = ({ certificate }) => ({
        subject: formatName(certificate.subject.attributes),
        issuer: formatName(certificate.issuer.attributes),
        validFrom: certificate.validity.notBefore,
        validTo: certificate.validity.notAfter,
        serialNumber: certificate.serialNumber,
    });
    /**
     * Lee la llave y el certificado de un archivo .p12
     * @param fileName Ruta completa del archivo .p12
     */
    getKeyFromFile = (fileName) => {
        try {
            return this.toData(this.parse(fs_1.default.readFileSync(fileName, 'base64')));
        }
        catch (err) {
            throw new Error(`${describeError(err)}: use path.resolve(__dirname, filename) if needed`);
        }
    };
    /**
     * Lee el .p12 desde un texto base64 (por ejemplo, guardado en S3, un vault o una base de datos).
     * @param p12file El .p12 en base64
     */
    getKeyFromStringBase64 = (p12file) => {
        try {
            return this.toData(this.parse(p12file));
        }
        catch (err) {
            throw new Error(describeError(err));
        }
    };
    /**
     * Datos básicos del certificado .p12, incluida la fecha de vencimiento.
     * @param fileName Ruta completa del archivo .p12
     */
    getCertificateInfo = (fileName) => {
        try {
            return this.toInfo(this.parse(fs_1.default.readFileSync(fileName, 'base64')));
        }
        catch (err) {
            throw new Error(`Unable to extract certificate info: ${describeError(err)}`);
        }
    };
    /**
     * Datos básicos de un certificado .p12 en base64, incluida la fecha de vencimiento.
     * @param p12base64 El certificado .p12 en base64
     */
    getCertificateInfoFromBase64 = (p12base64) => {
        try {
            return this.toInfo(this.parse(p12base64));
        }
        catch (err) {
            throw new Error(`Unable to extract certificate info: ${describeError(err)}`);
        }
    };
}
exports.default = P12Reader;
//# sourceMappingURL=P12Reader.js.map