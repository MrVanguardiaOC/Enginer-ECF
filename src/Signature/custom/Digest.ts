import crypto from 'crypto';
import { DOMParser } from '@xmldom/xmldom';

/**
 * xmldom escribe un elemento vacío como `<Comprador/>`, pero la forma canónica
 * (C14N) que firma la DGII lo escribe como `<Comprador></Comprador>`. Sin esto,
 * un documento con una etiqueta vacía salía con un resumen distinto al que
 * calcula cualquier verificador, y la firma no cuadraba.
 */
export const expandirVacios = (xml: string): string =>
  xml.replace(
    /<([A-Za-z_][\w.:-]*)((?:\s+[^\s=/>]+="[^"]*")*)\s*\/>/g,
    '<$1$2></$1>'
  );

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
      .update(expandirVacios(doc.toString()), 'utf8')
      .digest('base64');
  };

  getAlgorithmName = (): string => 'http://www.w3.org/2001/04/xmlenc#sha256';
}

export default Digest;
