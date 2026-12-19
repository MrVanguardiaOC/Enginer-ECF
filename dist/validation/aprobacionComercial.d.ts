/** Largo máximo del motivo de rechazo (Formato ACECF, campo 8). */
export declare const LARGO_MAXIMO_MOTIVO_RECHAZO = 250;
/**
 * Tipos de e-CF que no llevan aprobación comercial: "Aprobaciones comerciales
 * para los tipos de eCF 32, 41, 43, 46 y 47 no aplican para ser enviadas a
 * otro contribuyente" (Descripción Técnica de Facturación Electrónica v1.6 de
 * la DGII, pág. 44). La aprobación es opcional para el comprador (Formato
 * ACECF v1.0) y la DGII solo la recibe de un e-CF que ya aceptó.
 */
export declare const TIPOS_SIN_APROBACION_COMERCIAL: readonly number[];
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
 * Revisa antes de armarlo que los datos tengan forma válida, que la fecha
 * exista, que el monto tenga dos decimales como mucho (se escribe con dos,
 * como pide el XSD) y que un rechazo traiga su motivo de hasta 250
 * caracteres (Formato ACECF v1.0), y que el tipo de e-CF admita aprobación
 * comercial (`TIPOS_SIN_APROBACION_COMERCIAL`). Lanza un error con todos los
 * problemas juntos.
 *
 * La DGII no fija un plazo para la aprobación comercial: es opcional (Formato
 * ACECF; Informe Técnico de e-CF, §8, paso 5) y su centro de ayuda responde
 * que "Para este proceso no se tiene un tiempo establecido". Si no se envía,
 * el e-CF se considera aceptado cuando el comprador lo reporta en el 606
 * (hasta el día 15 del mes siguiente). Una vez enviada, la respuesta no se
 * puede cambiar; un rechazo se resuelve con una nota de crédito del emisor
 * (Informe Técnico, §10).
 */
export declare const crearAprobacionComercial: (datos: DatosAprobacionComercial) => string;
