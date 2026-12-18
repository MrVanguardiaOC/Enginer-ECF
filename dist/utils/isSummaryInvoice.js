"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSummaryInvoice = exports.parseMontoTotal = exports.SUMMARY_INVOICE_LIMIT = void 0;
/**
 * Monto total (`MontoTotal`, RD$) a partir del cual una factura de consumo e-CF 32
 * se envía como e-CF completo. Por debajo, solo se envía a la DGII el resumen RFCE.
 */
exports.SUMMARY_INVOICE_LIMIT = 250000;
/**
 * Lee el total de una factura (`Totales.MontoTotal`) como número.
 *
 * `Number()` solo no basta: convierte `''`, `' '` y `null` en `0`, y eso
 * haría que cualquier e-CF 32 pareciera un resumen.
 *
 * @returns El total, o `undefined` si falta, está en blanco, no es número
 * o no es finito
 */
const parseMontoTotal = (montoTotal) => {
    if (typeof montoTotal === 'number') {
        return Number.isFinite(montoTotal) ? montoTotal : undefined;
    }
    if (typeof montoTotal !== 'string' || montoTotal.trim() === '') {
        return undefined;
    }
    const total = Number(montoTotal.trim());
    return Number.isFinite(total) ? total : undefined;
};
exports.parseMontoTotal = parseMontoTotal;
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
const isSummaryInvoice = (encf, montoTotal) => {
    const total = (0, exports.parseMontoTotal)(montoTotal);
    return (/^E32/i.test(encf) && total !== undefined && total < exports.SUMMARY_INVOICE_LIMIT);
};
exports.isSummaryInvoice = isSummaryInvoice;
//# sourceMappingURL=isSummaryInvoice.js.map