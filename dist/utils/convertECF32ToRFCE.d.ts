/**
 * Crea el resumen RFCE de una factura de consumo e-CF 32 para enviarlo a la DGII.
 *
 * @param rcf32Xml XML del e-CF 32 original, ya firmado
 * @returns El XML del RFCE y el código de seguridad (primeros 6 caracteres
 * de la firma)
 * @throws Error si el XML no es un e-CF, no es tipo 32, suma RD$250,000 o
 * más, o no está firmado
 */
export declare function convertECF32ToRFCE(rcf32Xml: string): {
    xml: string;
    securityCode: string;
};
