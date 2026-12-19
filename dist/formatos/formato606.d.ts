import { ProblemaFormato } from './comun';
/**
 * Formato de Envío de Costos y Gastos (606).
 *
 * Fuente: Norma General 07-2018 de la DGII, artículo 3 y Anexo A
 * (encabezado, 23 campos de detalle y sus tablas), vigente desde el período
 * de mayo 2018. El TXT lleva los campos separados por pipe (`|`).
 */
/** Tabla de clasificación de Costos y Gastos (campo 3), del Anexo A. */
export declare const TIPOS_COSTOS_GASTOS_606: {
    readonly 1: "Gastos de personal";
    readonly 2: "Gastos por trabajos, suministros y servicios";
    readonly 3: "Arrendamientos";
    readonly 4: "Gastos de activos fijos";
    readonly 5: "Gastos de representación";
    readonly 6: "Otras deducciones admitidas";
    readonly 7: "Gastos financieros";
    readonly 8: "Gastos extraordinarios";
    readonly 9: "Compras y gastos que formarán parte del costo de venta";
    readonly 10: "Adquisiciones de activos";
    readonly 11: "Gastos de seguros";
};
/** Tabla de tipo de retención en ISR (campo 17), del Anexo A. */
export declare const TIPOS_RETENCION_ISR_606: {
    readonly 1: "Alquileres";
    readonly 2: "Honorarios por servicios";
    readonly 3: "Otras rentas";
    readonly 4: "Otras rentas (rentas presuntas)";
    readonly 5: "Intereses pagados a personas jurídicas residentes";
    readonly 6: "Intereses pagados a personas físicas residentes";
    readonly 7: "Retención por proveedores del Estado";
    readonly 8: "Juegos telefónicos";
};
/** Tabla de formas de pago (campo 23), del Anexo A. */
export declare const FORMAS_PAGO_606: {
    readonly 1: "Efectivo";
    readonly 2: "Cheques/transferencias/depósito";
    readonly 3: "Tarjeta crédito/débito";
    readonly 4: "Compra a crédito";
    readonly 5: "Permuta";
    readonly 6: "Notas de crédito";
    readonly 7: "Mixto";
};
export type TipoCostoGasto606 = keyof typeof TIPOS_COSTOS_GASTOS_606;
export type TipoRetencionISR606 = keyof typeof TIPOS_RETENCION_ISR_606;
export type FormaPago606 = keyof typeof FORMAS_PAGO_606;
type Monto = number | string;
/** Una compra, tal como la pasas. Los montos van sin ITBIS ni otros impuestos salvo donde se dice. */
export interface Compra606 {
    /** 1. RNC o cédula del proveedor. */
    rncOCedula: string;
    /** 3. Tipo de costo o gasto, del 1 al 11. */
    tipoBienesServicios: number;
    /** 4. NCF o e-NCF de la compra. */
    ncf: string;
    /** 5. NCF afectado, cuando la compra es una nota de débito o crédito. */
    ncfModificado?: string;
    /** 6. Fecha del comprobante. */
    fechaComprobante: string | Date;
    /** 7. Fecha del pago. */
    fechaPago?: string | Date;
    /** 8. Parte del monto que es de servicios. */
    montoServicios?: Monto;
    /** 9. Parte del monto que es de bienes. */
    montoBienes?: Monto;
    /** 11. ITBIS facturado. */
    itbisFacturado?: Monto;
    /** 12. ITBIS retenido al pagar. */
    itbisRetenido?: Monto;
    /** 13. ITBIS sujeto a proporcionalidad (art. 349 de la Ley 11-92). */
    itbisProporcionalidad?: Monto;
    /** 14. ITBIS llevado al costo. */
    itbisLlevadoAlCosto?: Monto;
    /** 16. ITBIS percibido. La norma dice que aún no está habilitado. */
    itbisPercibido?: Monto;
    /** 17. Tipo de retención en ISR, del 1 al 8. */
    tipoRetencionISR?: number;
    /** 18. Monto de la retención de renta. */
    montoRetencionRenta?: Monto;
    /** 19. ISR percibido. La norma dice que aún no está habilitado. */
    isrPercibido?: Monto;
    /** 20. Impuesto selectivo al consumo. */
    impuestoSelectivo?: Monto;
    /** 21. Otros impuestos o tasas. */
    otrosImpuestos?: Monto;
    /** 22. Propina legal. */
    propinaLegal?: Monto;
    /** 23. Forma de pago, del 1 al 7. */
    formaPago: number;
}
/** Un registro del 606 ya revisado, con los 23 campos en el orden del Anexo A. */
export interface Registro606 {
    rncOCedula: string;
    /** 2. 1 RNC, 2 cédula; el motor lo saca del largo del número. */
    tipoId: 1 | 2;
    tipoBienesServicios: number;
    ncf: string;
    ncfModificado: string;
    fechaComprobante: string;
    fechaPago: string;
    montoServicios: number;
    montoBienes: number;
    /** 10. Servicios más bienes. */
    totalMontoFacturado: number;
    itbisFacturado: number;
    itbisRetenido?: number;
    itbisProporcionalidad?: number;
    itbisLlevadoAlCosto?: number;
    /** 15. ITBIS facturado menos ITBIS llevado al costo. */
    itbisPorAdelantar: number;
    itbisPercibido?: number;
    tipoRetencionISR?: number;
    montoRetencionRenta?: number;
    isrPercibido?: number;
    impuestoSelectivo?: number;
    otrosImpuestos?: number;
    propinaLegal?: number;
    formaPago: number;
}
/** Resultado de `generarFormato606`. */
export interface Formato606 {
    encabezado: {
        rncOCedula: string;
        periodo: string;
        cantidadRegistros: number;
    };
    registros: Registro606[];
    /** Si hay errores, no se debe enviar. */
    errores: ProblemaFormato[];
    /** Cosas para revisar que no impiden armar el archivo. */
    avisos: ProblemaFormato[];
    /** Nombre del archivo, `DGII_F_606_<RNC>_<AAAAMM>.TXT`. */
    nombreArchivo: string;
    /** Día 15 del mes siguiente al período, `AAAA-MM-DD`. */
    fechaLimite?: string;
    /** El TXT con campos separados por pipe. Vacío si hay errores. */
    txt: string;
}
/**
 * Arma el Formato 606 de un período con el encabezado y los 23 campos del
 * Anexo A de la NG 07-2018, y revisa cada compra:
 *
 * - RNC (9 dígitos) o cédula (11) del proveedor; el tipo de id sale del largo.
 * - Códigos de las tablas: costos y gastos 1 a 11, retención ISR 1 a 8,
 *   forma de pago 1 a 7.
 * - NCF con forma de NCF o e-NCF, fechas reales en `AAAAMMDD`.
 * - Montos no negativos, con dos decimales como mucho y que quepan en 12
 *   posiciones con el punto.
 * - Calcula el total facturado (campo 10) y el ITBIS por adelantar (campo 15)
 *   como manda la norma.
 * - Una retención de renta necesita su tipo de retención, y el ITBIS y el
 *   ISR percibidos dan error porque la norma dice que no están habilitados.
 *
 * La DGII hace la validación final cuando recibe el archivo (artículo 10 de
 * la norma). Antes de subirlo puedes pasarlo por su herramienta de
 * pre-validación.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`, desde 201805
 * @param compras Compras del período
 */
export declare const generarFormato606: (rncOCedula: string, periodo: string, compras: readonly Compra606[]) => Formato606;
export {};
