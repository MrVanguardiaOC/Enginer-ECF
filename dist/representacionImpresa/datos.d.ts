/** Datos del emisor que se imprimen arriba a la izquierda. */
export interface EmisorImpresion {
    rnc: string;
    razonSocial: string;
    nombreComercial?: string;
    sucursal?: string;
    direccion?: string;
    municipio?: string;
    provincia?: string;
    telefonos: string[];
    correo?: string;
    website?: string;
}
/** Datos del comprador. En una factura de consumo pueden faltar. */
export interface CompradorImpresion {
    rnc?: string;
    identificadorExtranjero?: string;
    razonSocial?: string;
    direccion?: string;
}
/** Una línea del detalle. */
export interface ItemImpresion {
    linea: number;
    /** 1: ITBIS 18 %, 2: ITBIS 16 %, 3: ITBIS 0 %, 4: exento, 0: no facturable. */
    indicadorFacturacion?: number;
    /**
     * Código del ítem (el primero de `TablaCodigosItem`), si el emisor lo usa.
     * Decreto 254-06, art. 8.1, literal d.
     */
    codigo?: string;
    nombre: string;
    descripcion?: string;
    cantidad: number;
    unidadMedida?: string;
    precioUnitario: number;
    descuento?: number;
    recargo?: number;
    monto: number;
    /** Grados de alcohol, para el ISC de alcoholes. */
    gradosAlcohol?: number;
    /** Precio de venta al por menor (`PrecioUnitarioReferencia`). */
    precioReferencia?: number;
}
/** Un descuento o recargo global (sección D). */
export interface AjusteImpresion {
    tipo: 'descuento' | 'recargo';
    descripcion?: string;
    /** Porcentaje, cuando `TipoValor` es `%`. */
    porcentaje?: number;
    monto: number;
}
/** Totales del documento, tal como vienen en `Totales`. */
export interface TotalesImpresion {
    montoGravadoTotal?: number;
    montoExento?: number;
    totalITBIS?: number;
    totalISCEspecifico?: number;
    totalISCAdvalorem?: number;
    /** Propina legal (código 001). */
    propinaLegal?: number;
    /** Contribución al Desarrollo de las Telecomunicaciones (código 002). */
    cdt?: number;
    /** Demás impuestos adicionales que no son ISC (003 a 005). */
    otrosImpuestos?: number;
    montoImpuestoAdicional?: number;
    montoNoFacturable?: number;
    montoTotal: number;
    valorPagar?: number;
    totalITBISRetenido?: number;
    totalISRRetencion?: number;
}
/** Todo lo que lleva la representación impresa de un e-CF. */
export interface DatosImpresion {
    tipo: number;
    nombreTipo: string;
    encf: string;
    fechaEmision: string;
    /** No aplica a los tipos 32 y 34. */
    fechaVencimientoSecuencia?: string;
    /** Fecha y hora de la firma digital (`DD-MM-YYYY HH:mm:ss`). */
    fechaFirma: string;
    /** Primeros 6 caracteres del `SignatureValue`. */
    codigoSeguridad: string;
    /** `true` si se envió con envío diferido (`IndicadorEnvioDiferido` = 1). */
    envioDiferido: boolean;
    /** `true` para un e-CF 32 menor de RD$250,000 (se resume como RFCE). */
    esConsumoMenor250k: boolean;
    emisor: EmisorImpresion;
    comprador?: CompradorImpresion;
    /** Notas de débito y crédito: el e-NCF que modifican. */
    referencia?: {
        ncfModificado: string;
        fechaNCFModificado?: string;
        codigoModificacion?: string;
    };
    moneda?: {
        tipo: string;
        tipoCambio?: number;
    };
    items: ItemImpresion[];
    /** Descuentos y recargos globales. */
    ajustes: AjusteImpresion[];
    totales: TotalesImpresion;
}
/**
 * Lee de un e-CF firmado los datos que pide la representación impresa.
 *
 * @param xmlFirmado e-CF ya firmado (con `Signature` y `FechaHoraFirma`)
 * @throws Error si el XML no es un `ECF`, no está firmado o le falta un dato obligatorio
 */
export declare const extraerDatosImpresion: (xmlFirmado: string) => DatosImpresion;
