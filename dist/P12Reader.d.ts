export interface P12ReaderData {
    key: string | undefined;
    cert: string | undefined;
    publicKey?: string | undefined;
}
export interface P12CertificateInfo {
    subject: string;
    issuer: string;
    validFrom: Date;
    validTo: Date;
    serialNumber: string;
}
/**
 * Lee la llave privada y el certificado de firma de un archivo .p12 / .pfx.
 *
 * Los certificados emitidos para la DGII (Avansi, Viafirma, Cámara de
 * Comercio…) suelen traer la cadena completa. El certificado que se devuelve
 * es siempre el que corresponde a la llave privada, nunca uno de la CA.
 */
declare class P12Reader {
    private readonly passphrase;
    constructor(passphrase: string);
    private parse;
    private toData;
    private toInfo;
    /**
     * Lee la llave y el certificado de un archivo .p12
     * @param fileName Ruta completa del archivo .p12
     */
    getKeyFromFile: (fileName: string) => P12ReaderData;
    /**
     * Lee el .p12 desde un texto base64 (por ejemplo, guardado en S3, un vault o una base de datos).
     * @param p12file El .p12 en base64
     */
    getKeyFromStringBase64: (p12file: string) => P12ReaderData;
    /**
     * Datos básicos del certificado .p12, incluida la fecha de vencimiento.
     * @param fileName Ruta completa del archivo .p12
     */
    getCertificateInfo: (fileName: string) => P12CertificateInfo;
    /**
     * Datos básicos de un certificado .p12 en base64, incluida la fecha de vencimiento.
     * @param p12base64 El certificado .p12 en base64
     */
    getCertificateInfoFromBase64: (p12base64: string) => P12CertificateInfo;
}
export default P12Reader;
