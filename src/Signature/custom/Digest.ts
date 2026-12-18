import crypto from 'crypto';
import { DOMParser } from '@xmldom/xmldom';

/**
 * Resumen SHA-256 del XML canónico, calculado como lo hace la DGII (y su
 * implementación de referencia en .NET).
 *
 * Los atributos del elemento raíz se ordenan antes de calcular el resumen, así
 * `xmlns:xsi … xmlns:xsd` y `xmlns:xsd … xmlns:xsi` dan el mismo resultado.
 * Sin esto, el resumen de un `SemillaModel` no coincidía con el de la DGII.
 * Crédito: Victor Santos, autor original de dgii-ecf.
 */
export class Digest {
  sortElements = <T>(elements: ArrayLike<T>): T[] =>
    Array.from(elements).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  getHash = (xml: string): string => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const doc = new DOMParser().parseFromString(xml, 'text/xml') as any;
    const root = doc.childNodes[0];
    Object.assign(root.attributes, this.sortElements(root.attributes));

    return crypto
      .createHash('sha256')
      .update(doc.toString(), 'utf8')
      .digest('base64');
  };

  getAlgorithmName = (): string => 'http://www.w3.org/2001/04/xmlenc#sha256';
}

export default Digest;
