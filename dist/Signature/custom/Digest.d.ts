/**
 * xmldom escribe un elemento vacío como `<Comprador/>`, pero la forma canónica
 * (C14N) que firma la DGII lo escribe como `<Comprador></Comprador>`. Sin esto,
 * un documento con una etiqueta vacía salía con un resumen distinto al que
 * calcula cualquier verificador, y la firma no cuadraba.
 */
export declare const expandirVacios: (xml: string) => string;
/**
 * Resumen SHA-256 del XML canónico, calculado como lo hace la DGII (y su
 * implementación de referencia en .NET).
 *
 * Los atributos del elemento raíz se ordenan antes de calcular el resumen, así
 * `xmlns:xsi … xmlns:xsd` y `xmlns:xsd … xmlns:xsi` dan el mismo resultado.
 * Sin esto, el resumen de un `SemillaModel` no coincidía con el de la DGII.
 * Crédito: Victor Santos, autor original de dgii-ecf.
 */
export declare class Digest {
    sortElements: <T>(elements: ArrayLike<T>) => T[];
    getHash: (xml: string) => string;
    getAlgorithmName: () => string;
}
export default Digest;
