"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const xmldom_1 = require("@xmldom/xmldom");
const xpath = __importStar(require("xpath"));
const crypto = __importStar(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const validateXMLCertificate_1 = require("../utils/validateXMLCertificate");
const xmlSeguro_1 = require("../utils/xmlSeguro");
/** Diferencia horaria de República Dominicana (sin horario de verano). */
const DR_OFFSET_HOURS = -4;
/**
 * Autenticación propia que usa un receptor (comunicación emisor-receptor)
 * para emitir semillas, validar la semilla firmada y emitir un token.
 */
class CustomAuthentication {
    cert;
    constructor(cert) {
        if (!cert.key || !cert.publicKey) {
            throw new Error('Certificate key and Pem are not defined');
        }
        this.cert = cert;
    }
    /** Arma una semilla nueva sin firmar (`SemillaModel`) con 128 bytes al azar. */
    generateSeed() {
        const randomValue = crypto.randomBytes(128).toString('base64');
        const localDate = new Date(Date.now() + DR_OFFSET_HOURS * 3600 * 1000);
        const formattedDate = localDate.toISOString().replace('Z', '-04:00');
        return `<?xml version="1.0" encoding="utf-8"?>
    <SemillaModel xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
        <valor>${randomValue}</valor>
        <fecha>${formattedDate}</fecha>
    </SemillaModel>`;
    }
    /**
     * Verifica una semilla firmada y devuelve un token bearer (JWT RS256, 1 hora).
     *
     * La firma XML se verifica criptográficamente con el certificado que viene
     * en `KeyInfo`, así que una semilla alterada o una firma falsa se rechazan.
     * Los certificados vencidos se rechazan, salvo que se permitan.
     */
    async verifySignedSeed(signedXml, options = {}) {
        try {
            (0, xmlSeguro_1.asegurarXmlSinDoctype)(signedXml);
            const doc = new xmldom_1.DOMParser().parseFromString(signedXml, 'text/xml');
            const root = doc.documentElement;
            if (!root || root.localName !== 'SemillaModel') {
                throw new Error('Root element must be SemillaModel');
            }
            const valor = String(xpath.select1("string(/*[local-name(.)='SemillaModel']/*[local-name(.)='valor'])", doc) ?? '').trim();
            const fecha = String(xpath.select1("string(/*[local-name(.)='SemillaModel']/*[local-name(.)='fecha'])", doc) ?? '').trim();
            const signatureValue = String(xpath.select1("string(//*[local-name(.)='SignatureValue'])", doc) ?? '').trim();
            if (!valor || !signatureValue) {
                throw new Error('Required XML elements not found');
            }
            const validation = (0, validateXMLCertificate_1.validateXMLCertificate)(signedXml, { silent: true });
            if (!validation.isValid || !validation.cert) {
                throw new Error(`Invalid signature: ${validation.error ?? 'unknown error'}`);
            }
            if (validation.isExpired && !options.allowExpiredCertificate) {
                throw new Error(`Signing certificate is not valid now (valid from ${validation.cert.validFrom} to ${validation.cert.validTo})`);
            }
            if (options.maxSeedAgeMs !== undefined) {
                const issuedAt = Date.parse(fecha);
                if (Number.isNaN(issuedAt)) {
                    throw new Error('Seed fecha is missing or invalid');
                }
                if (Date.now() - issuedAt > options.maxSeedAgeMs) {
                    throw new Error('Seed has expired');
                }
            }
            if (options.trustCertificate &&
                !(await options.trustCertificate(validation.cert))) {
                throw new Error('Signing certificate is not trusted');
            }
            if (options.isSeedIssued &&
                !(await options.isSeedIssued({ valor, fecha }))) {
                throw new Error('Seed was not issued by this receiver or was already used');
            }
            if (!this.cert.key) {
                throw new Error('Certificate key is not defined');
            }
            return jsonwebtoken_1.default.sign({ valor, timestamp: new Date().toISOString() }, this.cert.key, { algorithm: 'RS256', expiresIn: options.expiresIn ?? '1h' });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`Verification failed: ${message}`);
        }
    }
    /**
     * Valida el token de acceso. Lanza un error si el token es inválido, fue
     * alterado o venció (jsonwebtoken revisa `exp`); `isExpired` se mantiene por compatibilidad.
     */
    async verifyToken(token) {
        try {
            if (!this.cert.publicKey) {
                throw new Error('Public key is not defined');
            }
            const decoded = jsonwebtoken_1.default.verify(token, this.cert.publicKey, {
                algorithms: ['RS256'],
            });
            const currentTime = Math.floor(Date.now() / 1000);
            const isExpired = decoded.exp ? decoded.exp < currentTime : true;
            return { decoded, isExpired };
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            throw new Error(`Token verification failed: ${message}`);
        }
    }
}
exports.default = CustomAuthentication;
//# sourceMappingURL=CustomAuthentication.js.map