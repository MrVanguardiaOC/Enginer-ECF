/**
 * Monto total (`MontoTotal`, RD$) a partir del cual una factura de consumo e-CF 32
 * se envía como e-CF completo. Por debajo, solo se envía a la DGII el resumen RFCE.
 */
export declare const SUMMARY_INVOICE_LIMIT = 250000;
/**
 * Lee el total de una factura (`Totales.MontoTotal`) como número.
 *
 * `Number()` solo no basta: convierte `''`, `' '` y `null` en `0`, y eso
 * haría que cualquier e-CF 32 pareciera un resumen.
 *
 * @returns El total, o `undefined` si falta, está en blanco, no es número
 * o no es finito
 */
export declare const parseMontoTotal: (montoTotal: number | string | null | undefined) => number | undefined;
/**
 * Si un e-CF se envía a la DGII como resumen RFCE: un e-CF 32 con un total
 * menor de RD$250,000. Un total de exactamente RD$250,000 va como e-CF completo.
 *
 * Usa la misma regla para decidir cómo enviar (`sendSummary` o
 * `sendElectronicDocument`) y para consultarlo luego (`checkDocumentStatus`),
 * así las dos cosas nunca se contradicen. Un total que falta, en blanco o que
 * no es número nunca es un resumen.
 *
 * @param encf e-NCF, por ejemplo `E320000000001`
 * @param montoTotal Total de la factura (`Totales.MontoTotal`)
 */
export declare const isSummaryInvoice: (encf: string, montoTotal: number | string | null | undefined) => boolean;
