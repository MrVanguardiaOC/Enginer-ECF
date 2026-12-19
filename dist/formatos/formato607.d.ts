import { ProblemaFormato } from './comun';
/**
 * Formato de Envío de Ventas de Bienes y Servicios (607).
 *
 * Fuente: Norma General 07-2018 de la DGII, artículo 4 y Anexo B
 * (encabezado, 23 campos de detalle y la tabla de tipos de ingresos), vigente
 * desde el período de mayo 2018. El TXT lleva los campos separados por pipe.
 */
/** Tabla de tipos de ingresos (campo 5), del Anexo B. */
export declare const TIPOS_INGRESO_607: {
    readonly 1: "Ingresos por operaciones (no financieros)";
    readonly 2: "Ingresos financieros";
    readonly 3: "Ingresos extraordinarios";
    readonly 4: "Ingresos por arrendamientos";
    readonly 5: "Ingresos por venta de activo depreciable";
    readonly 6: "Otros ingresos";
};
/** Tipo de identificación del comprador (campo 2). */
export declare const TIPOS_IDENTIFICACION_607: {
    readonly 1: "RNC";
    readonly 2: "Cédula";
    readonly 3: "Pasaporte";
};
export type TipoIngreso607 = keyof typeof TIPOS_INGRESO_607;
type Monto = number | string;
/** Montos cobrados por forma de pago (campos 17 a 23). Incluyen impuestos. */
export interface FormasCobro607 {
    efectivo?: Monto;
    chequeTransferenciaDeposito?: Monto;
    tarjeta?: Monto;
    credito?: Monto;
    bonosCertificadosRegalo?: Monto;
    permuta?: Monto;
    otras?: Monto;
}
/** Una venta, tal como la pasas. */
export interface Venta607 {
    /** 1. RNC, cédula o pasaporte del comprador. */
    identificacion: string;
    /**
     * 2. 1 RNC, 2 cédula, 3 pasaporte. Si no lo pasas, el motor lo saca del
     * largo (9 RNC, 11 cédula); un pasaporte siempre hay que indicarlo.
     */
    tipoIdentificacion?: 1 | 2 | 3;
    /** 3. NCF o e-NCF de la venta. */
    ncf: string;
    /** 4. NCF afectado, cuando la venta es una nota de débito o crédito. */
    ncfModificado?: string;
    /** 5. Tipo de ingreso, del 1 al 6. */
    tipoIngreso: number;
    /** 6. Fecha del comprobante. */
    fechaComprobante: string | Date;
    /** 7. Fecha en que un tercero te retuvo ITBIS o ISR. */
    fechaRetencion?: string | Date;
    /** 8. Monto facturado sin ITBIS ni otros impuestos. */
    montoFacturado: Monto;
    /** 9. ITBIS facturado. */
    itbisFacturado?: Monto;
    /** 10. ITBIS que te retuvo un tercero. */
    itbisRetenidoTerceros?: Monto;
    /** 11. ITBIS percibido. La norma dice que aún no está habilitado. */
    itbisPercibido?: Monto;
    /** 12. Retención de renta que te hizo un tercero. */
    retencionRentaTerceros?: Monto;
    /** 13. ISR percibido. La norma dice que aún no está habilitado. */
    isrPercibido?: Monto;
    /** 14. Impuesto selectivo al consumo. */
    impuestoSelectivo?: Monto;
    /** 15. Otros impuestos o tasas. */
    otrosImpuestos?: Monto;
    /** 16. Propina legal. */
    propinaLegal?: Monto;
    /** 17 a 23. Cobro por forma de pago, impuestos incluidos. */
    formasCobro?: FormasCobro607;
}
/** Un registro del 607 ya revisado, con los 23 campos en el orden del Anexo B. */
export interface Registro607 {
    identificacion: string;
    tipoIdentificacion: number;
    ncf: string;
    ncfModificado: string;
    tipoIngreso: number;
    fechaComprobante: string;
    fechaRetencion: string;
    montoFacturado: number;
    itbisFacturado: number;
    itbisRetenidoTerceros?: number;
    itbisPercibido?: number;
    retencionRentaTerceros?: number;
    isrPercibido?: number;
    impuestoSelectivo?: number;
    otrosImpuestos?: number;
    propinaLegal?: number;
    efectivo?: number;
    chequeTransferenciaDeposito?: number;
    tarjeta?: number;
    credito?: number;
    bonosCertificadosRegalo?: number;
    permuta?: number;
    otras?: number;
}
/** Resultado de `generarFormato607`. */
export interface Formato607 {
    encabezado: {
        rncOCedula: string;
        periodo: string;
        cantidadRegistros: number;
    };
    registros: Registro607[];
    /** Si hay errores, no se debe enviar. */
    errores: ProblemaFormato[];
    /** Cosas para revisar que no impiden armar el archivo. */
    avisos: ProblemaFormato[];
    /** Nombre del archivo, `DGII_F_607_<RNC>_<AAAAMM>.TXT`. */
    nombreArchivo: string;
    /** Día 15 del mes siguiente al período, `AAAA-MM-DD`. */
    fechaLimite?: string;
    /** El TXT con campos separados por pipe. Vacío si hay errores. */
    txt: string;
}
/**
 * Arma el Formato 607 de un período con el encabezado y los 23 campos del
 * Anexo B de la NG 07-2018, y revisa cada venta:
 *
 * - RNC (9 dígitos), cédula (11) o pasaporte del comprador, con su tipo.
 * - Tipo de ingreso del 1 al 6, NCF con forma de NCF o e-NCF, fechas reales.
 * - Montos no negativos, con dos decimales como mucho y que quepan en 12
 *   posiciones con el punto.
 * - Una retención de un tercero necesita la fecha de retención.
 * - El ITBIS y el ISR percibidos dan error porque la norma dice que no están
 *   habilitados.
 *
 * Avisa, sin impedir el archivo, cuando las formas de cobro no suman el
 * total con impuestos, y cuando una factura de consumo queda por debajo del
 * umbral del artículo 4 (RD$50,000 en mayo y junio de 2018, RD$250,000 desde
 * julio de 2018): esas van resumidas en la Oficina Virtual y no en el detalle.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`, desde 201805
 * @param ventas Ventas del período
 */
export declare const generarFormato607: (rncOCedula: string, periodo: string, ventas: readonly Venta607[]) => Formato607;
export {};
