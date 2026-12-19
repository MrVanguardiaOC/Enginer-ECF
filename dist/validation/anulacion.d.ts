/** Máximo de bloques de anulación (uno por tipo de e-CF), según el formato ANECF. */
export declare const MAXIMO_TIPOS_ANULACION = 10;
/** Máximo de rangos por tipo de e-CF, según el formato ANECF. */
export declare const MAXIMO_RANGOS_POR_TIPO = 10000;
/** Un rango de e-NCF que se anula. Si no pasas `hasta`, se anula solo `desde`. */
export interface RangoAnulacionENCF {
    desde: string;
    hasta?: string;
}
/** Datos para armar una anulación de secuencias (ANECF). */
export interface DatosAnulacionENCF {
    /** RNC del emisor que anula. */
    rncEmisor: string;
    rangos: readonly RangoAnulacionENCF[];
    /** Fecha y hora de generación. Por defecto, ahora (hora de RD). */
    fecha?: Date;
}
/**
 * Arma el XML (sin firmar) de una anulación de secuencias de e-NCF (ANECF),
 * según el Formato Anulación de e-NCF v1.0 de la DGII. Después se firma con
 * `new Signature(key, cert).signXml(xml, 'ANECF')` y se envía con
 * `ecf.voidENCF(xmlFirmado, nombreArchivo)`.
 *
 * Ojo con lo que dice el formato: se anulan secuencias que no se usaron o
 * facturas que no se enviaron ni a la DGII ni al receptor. Una factura que ya
 * se envió se anula con una nota de crédito electrónica.
 *
 * Revisa que cada e-NCF tenga forma válida, que `desde` y `hasta` sean del
 * mismo tipo, que `desde` no pase de `hasta`, que los rangos de un mismo tipo
 * no se crucen y los límites del formato (10 tipos, 10,000 rangos por tipo).
 * Agrupa por tipo, numera las líneas y calcula las cantidades por tipo y en
 * total. Lanza un error con todos los problemas juntos.
 */
export declare const crearAnulacionENCF: (datos: DatosAnulacionENCF) => string;
