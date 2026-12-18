import { TruncatedEcfField } from '../utils/limitEcfFieldLengths';
/**
 * Tipos de documento electrónico más comunes de la DGII.
 * Da autocompletado para los tipos conocidos y permite cualquier otro texto.
 */
export type DGIIDocumentType = 'SemillaModel' | 'ECF' | 'RFCE' | 'ARECF' | 'ACECF' | 'ANECF' | (string & {});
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
declare class Signature {
    private readonly _privateKey;
    private readonly _certificatePEM;
    constructor(privateKey: string, certificatePEM: string);
    /**
     * Quita comentarios y nodos de texto que solo tienen espacios: la DGII firma
     * con `preservewhitespace = false`.
     */
    private cleanNodes;
    /**
     * Lee un texto XML y falla ante cualquier error de formato.
     * @param xml - El documento XML como texto
     * @returns El documento leído
     * @throws Error si el XML no es válido o no se puede leer
     */
    private parseXmlStrict;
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
    signXml: (xml: string, rootElName?: DGIIDocumentType, options?: SignXmlOptions) => string;
}
export default Signature;
