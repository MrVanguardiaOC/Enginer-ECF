/** Estado de una aprobación comercial (ACECF): 1 aprobado, 2 rechazado. */
export declare enum EstadoAprobacionComercial {
    APROBADO = "1",
    RECHAZADO = "2"
}
/** Datos para armar una aprobación comercial (ACECF). */
export interface DatosAprobacionComercial {
    /** RNC de quien emitió el e-CF que se aprueba o rechaza. */
    rncEmisor: string;
    /** e-NCF del comprobante recibido. */
    encf: string;
    /** Fecha de emisión del e-CF, `DD-MM-YYYY`, igual que en el comprobante. */
    fechaEmision: string;
    /** Monto total del e-CF, igual que en el comprobante. */
    montoTotal: string | number;
    /** RNC del comprador, es decir, el tuyo. */
    rncComprador: string;
    estado: EstadoAprobacionComercial;
    /** Obligatorio cuando se rechaza. */
    motivoRechazo?: string;
    /** Fecha y hora de la aprobación. Por defecto, ahora (hora de RD). */
    fecha?: Date;
}
/**
 * Arma el XML (sin firmar) de una aprobación comercial (ACECF): la respuesta
 * del comprador que acepta o rechaza un e-CF recibido. Después se firma con
 * `new Signature(key, cert).signXml(xml, 'ACECF')` y se envía con
 * `ecf.sendCommercialApproval(xmlFirmado, nombreArchivo)`.
 *
 * Revisa antes de armarlo que los datos tengan forma válida y que un rechazo
 * traiga su motivo; lanza un error con todos los problemas juntos.
 */
export declare const crearAprobacionComercial: (datos: DatosAprobacionComercial) => string;
