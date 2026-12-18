import * as crypto from 'crypto';
import * as xpath from 'xpath';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { SignedXml } from 'xml-crypto';
import { tieneDoctype } from './xmlSeguro';

interface ValidateXMLOptions {
  silent?: boolean; // Evita imprimir el mensaje de error (deja limpia la salida de las pruebas)
}

interface ValidationResponse {
  isValid: boolean;
  cert?: crypto.X509Certificate; // Objeto del certificado, con la llave pública y sus demás datos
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
 * Quita los nodos de texto que solo tienen espacios entre elementos (sangría
 * y saltos de línea, CRLF incluido). El texto dentro de un elemento hoja no se
 * toca, así que cambiar cualquier valor, aunque sea por espacios, rompe la firma.
 */
const removeIndentation = (node: Node): void => {
  const children = Array.from(node.childNodes);
  const hasElementChild = children.some(
    (child) => child.nodeType === child.ELEMENT_NODE
  );
  for (const child of children) {
    if (
      hasElementChild &&
      child.nodeType === child.TEXT_NODE &&
      !/\S/.test(child.nodeValue || '')
    ) {
      node.removeChild(child);
    } else if (child.nodeType === child.ELEMENT_NODE) {
      removeIndentation(child);
    }
  }
};

const selectFirst = (expression: string, doc: Node): Node | undefined => {
  const result = xpath.select(expression, doc);
  return Array.isArray(result) && result.length > 0
    ? (result[0] as Node)
    : undefined;
};

const toCompactXml = (xml: string): string => {
  const doc = new DOMParser().parseFromString(
    xml.replace(/^\uFEFF/, ''),
    'text/xml'
  );
  removeIndentation(doc);
  return new XMLSerializer().serializeToString(doc);
};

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
export const validateXMLCertificate = (
  xml: string,
  options: ValidateXMLOptions = {}
): ValidationResponse => {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  try {
    // Saca el nodo Signature
    const signatureNode = selectFirst("//*[local-name(.)='Signature']", doc);
    if (!signatureNode) {
      throw new Error('Signature not found in the XML.');
    }

    const response = validateXmlCertificate(xml, { silent: true });
    if (response.isValid) {
      return response;
    }

    // Muchos emisores firman el documento compacto y luego lo formatean antes de
    // enviarlo, cosa que la verificación XMLDSig estricta rechaza. Se reintenta con
    // la forma compacta; solo vale la pena reintentar si falló la firma.
    if (response.error === 'Signature validation failed') {
      const compact = validateXmlCertificate(toCompactXml(xml), {
        silent: true,
      });
      if (compact.isValid) {
        return { ...compact, whitespaceNormalized: true };
      }
    }

    if (!options.silent) {
      console.error('Error validating XML certificate:', response.error);
    }
    return response;
  } catch (error) {
    return {
      isValid: false,
      cert: undefined,
      error: error instanceof Error ? error.message : 'Invalid certificate',
    };
  }
};

function validateXmlCertificate(
  xml: string,
  options: ValidateXMLOptions = {}
): ValidationResponse {
  try {
    if (tieneDoctype(xml)) {
      throw new Error(
        'XML with DOCTYPE or ENTITY declarations is not allowed.'
      );
    }
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const firmas = xpath.select(
      "//*[local-name(.)='Signature' and namespace-uri(.)='http://www.w3.org/2000/09/xmldsig#']",
      doc
    ) as Node[];

    if (!firmas.length) {
      throw new Error('Signature not found in XML.');
    }
    // Defensa contra "envolver la firma" (signature wrapping): un documento de la
    // DGII lleva una sola firma, hija directa de la raíz, que cubre el documento
    // completo (Reference URI=""). Cualquier otra forma permite que la firma
    // valide una parte mientras se leen datos de otra.
    if (firmas.length !== 1) {
      throw new Error('The XML must contain exactly one Signature.');
    }
    const signatureNode = firmas[0];
    if (signatureNode.parentNode !== doc.documentElement) {
      throw new Error(
        'The Signature must be a direct child of the root element.'
      );
    }

    // xml-crypto v6 deja `getCertFromKeyInfo` sin hacer nada por defecto: se pasa
    // la función estática incluida, para que el certificado de firma se lea del
    // <X509Certificate> que viene en KeyInfo.
    const sig = new SignedXml({
      getCertFromKeyInfo: SignedXml.getCertFromKeyInfo,
    });

    sig.loadSignature(signatureNode as Node);
    const referencias = sig.getReferences();
    if (referencias.length !== 1 || referencias[0].uri !== '') {
      throw new Error(
        'The Signature must have a single Reference covering the whole document (URI="").'
      );
    }
    const isValid = sig.checkSignature(xml);

    if (!isValid) {
      throw new Error('Signature validation failed');
    }

    // El certificado se lee de la misma firma que se verificó, nunca del primer
    // <X509Certificate> que aparezca en el documento.
    const certificateNode = selectFirst(
      ".//*[local-name(.)='X509Certificate']",
      signatureNode as Node
    );
    if (!certificateNode) {
      throw new Error('Certificate node not found in XML.');
    }
    const certBase64 = (certificateNode as Node).textContent?.trim();
    if (!certBase64) {
      throw new Error('Certificate content is missing.');
    }
    const certPEM = `-----BEGIN CERTIFICATE-----\n${certBase64
      .match(/.{1,64}/g)
      ?.join('\n')}\n-----END CERTIFICATE-----`;

    const cert = new crypto.X509Certificate(certPEM);
    const now = Date.now();
    const isExpired =
      now < Date.parse(cert.validFrom) || now > Date.parse(cert.validTo);

    return { isValid: true, cert, isExpired };
  } catch (error: unknown) {
    if (!options.silent && error instanceof Error) {
      console.error('Error validating XML certificate:', error.message);
    } else if (!options.silent) {
      console.error('Error validating XML certificate:', error);
    }
    return {
      isValid: false,
      cert: undefined,
      error: error instanceof Error ? error.message : 'Invalid certificate',
    };
  }
}
