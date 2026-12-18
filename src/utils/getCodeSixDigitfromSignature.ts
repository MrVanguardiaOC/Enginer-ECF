import { DOMParser } from '@xmldom/xmldom';
/**
 * Código de Seguridad. Debe ser indicado en palabras, debajo del código QR, los
primeros seis (6) dígitos del hash del SignatureValue de la factura de consumo
electrónica menor a DOP$250 mil.
 * @param signedXml XML firmado
 */
export const getCodeSixDigitfromSignature = (
  signedXml: string
): string | undefined => {
  const doc = new DOMParser().parseFromString(signedXml, 'text/xml');
  const node = doc.getElementsByTagNameNS('*', 'SignatureValue')[0];
  if (!node) {
    throw new Error('SignatureValue not found');
  }
  return node.textContent?.replace(/\s+/g, '').slice(0, 6);
};
