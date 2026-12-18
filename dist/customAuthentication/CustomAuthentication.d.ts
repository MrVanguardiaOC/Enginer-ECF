import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { P12ReaderData } from '../P12Reader';
export interface DecodedToken {
    valor: string;
    timestamp: string;
    iat: number;
    exp: number;
}
export interface VerifySignedSeedOptions {
    /**
     * Confirma que la semilla la emitiste tú y que no se ha usado (la DGII
     * recomienda esta revisión). Devuelve `false` para rechazarla. Muy
     * recomendado: sin esto, una semilla bien firmada se podría reutilizar.
     */
    isSeedIssued?: (seed: {
        valor: string;
        fecha: string;
    }) => boolean | Promise<boolean>;
    /**
     * Decisión extra sobre el certificado que firmó la semilla, por ejemplo
     * comparar el RNC o la cédula de su sujeto con el remitente. Devuelve `false` para rechazar.
     */
    trustCertificate?: (cert: crypto.X509Certificate) => boolean | Promise<boolean>;
    /** Rechaza semillas cuya `fecha` tenga más de estos milisegundos. */
    maxSeedAgeMs?: number;
    /** Acepta semillas firmadas con un certificado vencido. Por defecto `false`. */
    allowExpiredCertificate?: boolean;
    /** Duración del token emitido, en el formato de jsonwebtoken. Por defecto `1h`. */
    expiresIn?: jwt.SignOptions['expiresIn'];
}
/**
 * Autenticación propia que usa un receptor (comunicación emisor-receptor)
 * para emitir semillas, validar la semilla firmada y emitir un token.
 */
declare class CustomAuthentication {
    private readonly cert;
    constructor(cert: P12ReaderData);
    /** Arma una semilla nueva sin firmar (`SemillaModel`) con 128 bytes al azar. */
    generateSeed(): string;
    /**
     * Verifica una semilla firmada y devuelve un token bearer (JWT RS256, 1 hora).
     *
     * La firma XML se verifica criptográficamente con el certificado que viene
     * en `KeyInfo`, así que una semilla alterada o una firma falsa se rechazan.
     * Los certificados vencidos se rechazan, salvo que se permitan.
     */
    verifySignedSeed(signedXml: string, options?: VerifySignedSeedOptions): Promise<string>;
    /**
     * Valida el token de acceso. Lanza un error si el token es inválido, fue
     * alterado o venció (jsonwebtoken revisa `exp`); `isExpired` se mantiene por compatibilidad.
     */
    verifyToken(token: string): Promise<{
        decoded: DecodedToken;
        isExpired: boolean;
    }>;
}
export default CustomAuthentication;
