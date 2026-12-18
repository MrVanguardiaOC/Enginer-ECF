import * as crypto from 'crypto';
interface ValidateXMLOptions {
    silent?: boolean;
}
interface ValidationResponse {
    isValid: boolean;
    cert?: crypto.X509Certificate;
    /** Verdadero si el certificado incluido está fuera de su vigencia (validFrom/validTo). La firma puede seguir siendo válida. */
    isExpired?: boolean;
    error?: string;
    /**
     * Verdadero si la firma solo se verificó después de quitar la sangría entre
     * elementos: el emisor firmó el XML compacto y luego lo formateó. Los datos
     * firmados no cambiaron.
     */
    whitespaceNormalized?: boolean;
}
/**
 * Valida la firma XML de un texto XML.
 * 1. Saca el nodo Signature del XML.
 * 2. Valida la firma.
 * 3. Valida el certificado.
 * 4. Indica si el certificado está fuera de su vigencia (`isExpired`).
 * 5. Devuelve el resultado, con el certificado y los datos del firmante.
 * @param xml XML firmado
 * @param options Opcional
 * @returns ValidationResponse
 */
export declare const validateXMLCertificate: (xml: string, options?: ValidateXMLOptions) => ValidationResponse;
export {};
