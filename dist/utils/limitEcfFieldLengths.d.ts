/**
 * Largo máximo de los campos de texto libre de un e-CF, según el XSD de la
 * DGII (e-CF 31 v1.0 `AlfNum<N>Type`; `RazonModificacion` del XSD de los
 * e-CF 33/34).
 *
 * La DGII rechaza el documento completo cuando uno de estos es muy largo
 * ("The actual length is greater than the MaxLength value") y aun así marca
 * su e-NCF como usado, así que el número se pierde. Recortar el texto siempre
 * es mejor: el texto completo de un ítem puede ir en `DescripcionItem` (1000).
 *
 * Solo se listan nombres, direcciones, contactos y descripciones. Los
 * identificadores (`CodigoItem`, `TipoCodigo`, `CodigoVendedor`, `CodigoInternoComprador`,
 * `NumeroFacturaInterna`, `NumeroOrdenCompra`, `Sucursal`, `Placa`, …) y los
 * campos con formato (correos, URLs, fechas, RNC, montos) NO se listan a
 * propósito: dos códigos con el mismo prefijo chocarían al recortarlos, y un
 * valor con formato recortado es otro valor inválido. Un identificador muy
 * largo se debe corregir en su origen.
 */
export declare const ECF_FIELD_MAX_LENGTHS: Readonly<Record<string, number>>;
/** Un campo que se recortó para que cupiera en el límite de la DGII. */
export interface TruncatedEcfField {
    field: string;
    maxLength: number;
    original: string;
    truncated: string;
}
export interface LimitEcfFieldLengthsOptions {
    /** Se llama una vez por cada campo recortado, por ejemplo para registrarlo. */
    onFieldTruncated?: (info: TruncatedEcfField) => void;
}
/**
 * Quita espacios de los extremos de `value` y lo recorta a `maxLength`
 * caracteres. Cuenta puntos de código Unicode y no unidades UTF-16, así un
 * emoji nunca se parte a la mitad. Un recorte nunca deja un espacio al final.
 */
export declare const truncateEcfText: (value: string, maxLength: number) => string;
/**
 * Recorta, en el mismo documento, todo campo de texto libre de un e-CF leído
 * que pase su límite de la DGII (ver {@link ECF_FIELD_MAX_LENGTHS}). Devuelve los campos recortados.
 */
export declare const limitEcfFieldLengthsInDocument: (doc: Document, options?: LimitEcfFieldLengthsOptions) => TruncatedEcfField[];
/**
 * Igual que {@link limitEcfFieldLengthsInDocument}, pero para el objeto que se
 * pasa a `Transformer.json2xml()` (forma compacta de xml-js: un campo es texto,
 * número o `{ _text: string }`). Un número más largo que el límite se vuelve el
 * texto recortado. Devuelve un objeto nuevo; no cambia el de entrada.
 */
export declare const limitEcfFieldLengths: <T>(payload: T, options?: LimitEcfFieldLengthsOptions) => T;
