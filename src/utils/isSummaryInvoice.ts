/**
 * Monto total (`MontoTotal`, RD$) a partir del cual una factura de consumo e-CF 32
 * se envía como e-CF completo. Por debajo, solo se envía a la DGII el resumen RFCE.
 */
export const SUMMARY_INVOICE_LIMIT = 250000;

/**
 * Lee el total de una factura (`Totales.MontoTotal`) como número.
 *
 * `Number()` solo no basta: convierte `''`, `' '` y `null` en `0`, y eso
 * haría que cualquier e-CF 32 pareciera un resumen.
 *
 * @returns El total, o `undefined` si falta, está en blanco, no es número
 * o no es finito
 */
export const parseMontoTotal = (
  montoTotal: number | string | null | undefined
): number | undefined => {
  if (typeof montoTotal === 'number') {
    return Number.isFinite(montoTotal) ? montoTotal : undefined;
  }
  if (typeof montoTotal !== 'string' || montoTotal.trim() === '') {
    return undefined;
  }
  const total = Number(montoTotal.trim());
  return Number.isFinite(total) ? total : undefined;
};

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
export const isSummaryInvoice = (
  encf: string,
  montoTotal: number | string | null | undefined
): boolean => {
  const total = parseMontoTotal(montoTotal);
  return (
    /^E32/i.test(encf) && total !== undefined && total < SUMMARY_INVOICE_LIMIT
  );
};
