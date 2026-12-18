import { SignedXml } from 'xml-crypto';
import { DOMParser } from '@xmldom/xmldom';
import Digest from './custom/Digest';
import {
  limitEcfFieldLengthsInDocument,
  TruncatedEcfField,
} from '../utils/limitEcfFieldLengths';

/**
 * Tipos de documento electrónico más comunes de la DGII.
 * Da autocompletado para los tipos conocidos y permite cualquier otro texto.
 */
export type DGIIDocumentType =
  'SemillaModel' | 'ECF' | 'RFCE' | 'ARECF' | 'ACECF' | 'ANECF' | (string & {});

export interface SignXmlOptions {
  /**
   * En un `ECF`, recorta antes de firmar todo campo de texto libre más largo de
   * lo que permite la DGII (por ejemplo `NombreItem` > 80). Por defecto `true`:
   * la DGII rechaza un e-CF con un campo pasado de largo y aun así gasta su e-NCF.
   * Pon `false` para firmar el documento tal cual.
   */
  limitFieldLengths?: boolean;
  /** Se llama una vez por cada campo que recorta `limitFieldLengths`, por ejemplo para registrarlo. */
  onFieldTruncated?: (info: TruncatedEcfField) => void;
}

/**
 * @deprecated Usa DGIIDocumentType
 */
export type XMLTag = DGIIDocumentType;

const RSA_SHA256 = 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256';
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
const ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';
/**
 * URI privada con la que se registra nuestro `Digest`. El XML firmado sigue
 * declarando el estándar `xmlenc#sha256` (ver `Digest.getAlgorithmName`).
 */
const DGII_DIGEST_URI = 'http://myDigestAlgorithm';

const COMMENT_NODE = 8;
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

class Signature {
  private readonly _privateKey: string;
  private readonly _certificatePEM: string;

  constructor(privateKey: string, certificatePEM: string) {
    if (!privateKey || !certificatePEM) {
      throw new Error(
        'Signature needs the private key and the certificate PEM'
      );
    }
    this._privateKey = privateKey;
    this._certificatePEM = certificatePEM;
  }

  /**
   * Quita comentarios y nodos de texto que solo tienen espacios: la DGII firma
   * con `preservewhitespace = false`.
   */
  private cleanNodes = (node: Node): void => {
    for (let n = 0; n < node.childNodes.length; n++) {
      const child = node.childNodes[n];
      if (
        child.nodeType === COMMENT_NODE ||
        (child.nodeType === TEXT_NODE && !/\S/.test(child.nodeValue ?? ''))
      ) {
        node.removeChild(child);
        n--;
      } else if (child.nodeType === ELEMENT_NODE) {
        this.cleanNodes(child);
      }
    }
  };

  /**
   * Lee un texto XML y falla ante cualquier error de formato.
   * @param xml - El documento XML como texto
   * @returns El documento leído
   * @throws Error si el XML no es válido o no se puede leer
   */
  private parseXmlStrict = (xml: string): Document => {
    let parseError: string | null = null;

    const errorHandler = {
      warning: () => {
        // Las advertencias se ignoran a propósito: xmldom es tolerante por diseño
        // y muchos problemas recuperables dan advertencias que no afectan la firma
      },
      error: (msg: string) => {
        parseError = msg;
      },
      fatalError: (msg: string) => {
        parseError = msg;
      },
    };

    const doc = new DOMParser({ errorHandler }).parseFromString(
      xml,
      'text/xml'
    ) as unknown as Document;

    if (parseError) {
      throw new Error('Invalid XML: ' + parseError);
    }

    const rootElement = doc.documentElement;

    if (!rootElement) {
      throw new Error('Unable to parse XML or find root element');
    }

    // Detecta errores de lectura (xmldom los pone en un elemento <parsererror>)
    if (
      rootElement.nodeName === 'parsererror' ||
      rootElement.localName === 'parsererror'
    ) {
      throw new Error(
        'Invalid XML: ' + (rootElement.textContent || 'Parse error')
      );
    }

    return doc;
  };

  /**
   * Firma un documento XML con firma digital según la DGII.
   *
   * @param xml - El documento XML a firmar, como texto
   * @param rootElName - Nombre del elemento raíz (opcional). Si no se pasa, se toma del XML.
   *                     Tipos comunes de la DGII: 'ECF', 'RFCE', 'ARECF', 'ACECF', 'ANECF', 'SemillaModel'
   *                     También sirve cualquier otro elemento, como 'Postulacion' o 'CustomDocument'.
   * @param options - En un `ECF`, los campos de texto libre que pasan el límite de la DGII se
   *                  recortan antes de firmar, salvo que `limitFieldLengths` sea `false` (ver {@link SignXmlOptions}).
   * @returns El XML firmado, con el elemento <Signature> incluido
   * @throws Error si el XML no es válido o no se puede leer
   *
   * @example
   * // Detecta solo el elemento raíz (lo más sencillo)
   * const signedXml = signature.signXml(xmlString);
   *
   * @example
   * // Indica el elemento raíz de forma explícita
   * const signedECF = signature.signXml(xmlString, 'ECF');
   *
   * @example
   * // Firma cualquier documento XML
   * const signedPostulacion = signature.signXml(postulacionXml);
   */
  signXml = (
    xml: string,
    rootElName?: DGIIDocumentType,
    options: SignXmlOptions = {}
  ): string => {
    // Se lee el XML una sola vez y con validación estricta, se indique o no la raíz
    const doc = this.parseXmlStrict(xml);

    // Detecta el elemento raíz si no se pasó, reusando el DOM ya leído
    const elementName =
      rootElName ||
      doc.documentElement.localName ||
      doc.documentElement.nodeName;

    const sig = new SignedXml({
      privateKey: this._privateKey,
      publicCert: this._certificatePEM,
      signatureAlgorithm: RSA_SHA256,
      canonicalizationAlgorithm: C14N,
    });

    // La DGII pide el resumen sobre la forma canónica con los atributos xmlns
    // ordenados (ver Digest.ts). Se registra con una URI propia para que
    // xml-crypto use nuestra implementación y no su sha256 incluido.
    sig.HashAlgorithms[DGII_DIGEST_URI] = Digest;

    if (!/^[A-Za-z_][\w.-]*$/.test(elementName)) {
      throw new Error(`Invalid root element name: ${elementName}`);
    }

    sig.addReference({
      xpath: `//*[local-name(.)='${elementName}']`,
      transforms: [ENVELOPED],
      digestAlgorithm: DGII_DIGEST_URI,
      isEmptyUri: true,
    });

    // La firma cubre el texto final, así que los campos se recortan antes de firmar.
    if (elementName === 'ECF' && options.limitFieldLengths !== false) {
      limitEcfFieldLengthsInDocument(doc, {
        onFieldTruncated: options.onFieldTruncated,
      });
    }

    // Se reusa el mismo DOM leído: no hace falta leerlo dos veces
    this.cleanNodes(doc as unknown as Node);
    sig.computeSignature(doc.toString());
    return sig.getSignedXml();
  };
}

export default Signature;
