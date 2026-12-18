/**
 * Código de Seguridad. Debe ser indicado en palabras, debajo del código QR, los
primeros seis (6) dígitos del hash del SignatureValue de la factura de consumo
electrónica menor a DOP$250 mil.
 * @param signedXml XML firmado
 */
export declare const getCodeSixDigitfromSignature: (signedXml: string) => string | undefined;
