import { Nodo } from './nodosXml';
import type { ProblemaValidacion } from './preEnvio';
/**
 * Cuadre de los ítems con los totales de un e-CF, con las fórmulas del
 * Formato e-CF v1.0 de la DGII (octubre 2025) —campos 92 a 119 de Totales,
 * 120 a 138 de Otra Moneda, sección B (ítems), sección D (descuentos y
 * recargos globales) y sección E (paginación)— y del Informe Técnico de
 * e-CF v1.0 (actualizado al 23-03-2026), secciones 12 a 15.
 *
 * Tolerancia (Informe Técnico, §12 "Regla de tolerancia. Cuadratura"):
 *
 * - En cada línea del detalle se admite una diferencia de ± 1 unidad entre el
 *   monto del ítem y precio × cantidad.
 * - En el encabezado se admite una tolerancia global igual a la cantidad de
 *   líneas del detalle.
 * - "Si la diferencia de los montos supera la tolerancia, el e-CF será
 *   aceptado condicional": el motor lo marca como error, porque un Aceptado
 *   Condicional obliga a subsanar.
 *
 * Una diferencia dentro de la tolerancia de la DGII pero mayor que
 * `toleranciaRedondeo` (un centavo por defecto) sale como advertencia: la
 * DGII la acepta, pero casi siempre es un cálculo mal hecho.
 */
/** Opciones de `revisarCuadreTotales` y `validarCuadreTotales`. */
export interface OpcionesCuadreTotales {
    /**
     * Diferencia que no genera ni advertencia, en pesos. Por defecto `0.01`.
     * Lo que pase de aquí sin superar la tolerancia de la DGII es advertencia.
     */
    toleranciaRedondeo?: number;
    /**
     * Para una nota de crédito (34): monto total del e-CF que modifica. El
     * Formato e-CF, campo 110, literal d, pide que la nota no lo supere.
     */
    montoTotalModificado?: number;
    /**
     * Para una nota de crédito (34): lo que ya acreditaron otras notas al mismo
     * comprobante. Entre todas no pueden pasar del monto total (nota 30 del
     * Formato e-CF).
     */
    montoYaAcreditado?: number;
}
/**
 * Tolerancia de la DGII por línea del detalle, en pesos (Informe Técnico de
 * e-CF, §12). En el encabezado es esta cantidad por cada línea del detalle.
 */
export declare const TOLERANCIA_LINEA_DGII = 1;
/**
 * Redondea a dos decimales con la regla del Informe Técnico de e-CF, §13: si
 * el tercer decimal es 5 o más, sube el segundo; si es menor, se queda
 * (`750.5276` → `750.53`, `750.5212` → `750.52`). Evita el error de coma
 * flotante de `Math.round(n * 100)` (por ejemplo, con `1.005`). Los precios
 * unitarios y el tipo de cambio llevan hasta 4 decimales y la subcantidad 3;
 * esos no se redondean a 2.
 */
export declare const redondearDGII: (valor: number) => number;
/** Tasas de ITBIS de los campos 97 a 99 del Formato e-CF. */
export declare const TASAS_ITBIS: Readonly<Record<1 | 2 | 3, number>>;
/**
 * Indicador de facturación que exige el formato para algunos tipos (notas 50
 * y 51 del Formato e-CF, campo 4 del detalle): 43, 44 y 47 solo exento (4);
 * 46 solo ITBIS tasa cero (3).
 */
export declare const INDICADOR_FACTURACION_POR_TIPO: Readonly<Record<number, number>>;
/**
 * Revisa el cuadre de un e-CF ya leído con xml-js (modo compacto). La usa
 * `validarECFAntesDeEnviar`; para revisar un XML suelto usa
 * `validarCuadreTotales`.
 *
 * @param ecf Nodo `<ECF>` en modo compacto
 * @param opciones Ver `OpcionesCuadreTotales`
 */
export declare const revisarCuadreTotales: (ecf: Nodo, opciones?: OpcionesCuadreTotales) => ProblemaValidacion[];
/**
 * Revisa que los ítems cuadren con los totales de un e-CF en XML, sin
 * enviarlo. `validarECFAntesDeEnviar` ya la incluye; úsala sola si solo
 * quieres el cuadre.
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesCuadreTotales`
 * @returns Errores y advertencias del cuadre
 */
export declare const validarCuadreTotales: (xml: string, opciones?: OpcionesCuadreTotales) => ProblemaValidacion[];
