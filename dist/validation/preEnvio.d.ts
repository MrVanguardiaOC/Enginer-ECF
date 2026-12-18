/**
 * Validaciones de un e-CF antes de enviarlo a la DGII o al receptor.
 *
 * No reemplazan la validación de la DGII (el XSD y sus reglas de negocio):
 * atrapan antes los errores comunes que hacen que un envío se rechace y
 * gaste un e-NCF, sin llamar a ningún servicio.
 */
/** Gravedad de un hallazgo. Un error impide enviar; una advertencia no. */
export type GravedadProblema = 'error' | 'advertencia';
/** Un hallazgo de `validarECFAntesDeEnviar`. */
export interface ProblemaValidacion {
    gravedad: GravedadProblema;
    /** Campo del XML, por ejemplo `Encabezado/IdDoc/eNCF`. */
    campo: string;
    mensaje: string;
}
/** Cómo se envía el documento según su tipo y monto. */
export type DestinoEnvio = 
/** e-CF completo con `sendElectronicDocument`. */
'ECF'
/** Factura de consumo menor de RD$250,000: resumen RFCE con `sendSummary`. */
 | 'RFCE';
/** Resultado de `validarECFAntesDeEnviar`. */
export interface ResultadoValidacionECF {
    /** `true` cuando no hay ningún error (puede haber advertencias). */
    valido: boolean;
    errores: ProblemaValidacion[];
    advertencias: ProblemaValidacion[];
    /** Cómo enviarlo, cuando el tipo y el monto se pudieron leer. */
    destino?: DestinoEnvio;
    /** Nombre del archivo que pide la DGII (RNC + e-NCF + `.xml`), si se pudo armar. */
    nombreArchivo?: string;
}
/** Opciones de `validarECFAntesDeEnviar`. */
export interface OpcionesValidacionECF {
    /** Exigir que el XML ya venga firmado. Por defecto `false`. */
    requiereFirma?: boolean;
    /** Fecha de referencia para revisar fechas futuras. Por defecto, ahora. */
    ahora?: Date;
}
/**
 * Revisa un e-CF (XML) antes de enviarlo.
 *
 * Errores:
 * - El XML no se puede leer o su raíz no es `<ECF>`.
 * - Falta `TipoeCF`, `eNCF`, `RNCEmisor`, `FechaEmision` o `MontoTotal`.
 * - El e-NCF no tiene la forma `E` + tipo + 10 dígitos, o su tipo no
 *   coincide con `TipoeCF`.
 * - `RNCEmisor` o `RNCComprador` no tienen 9 u 11 dígitos.
 * - `FechaEmision` no es una fecha real en formato `DD-MM-YYYY`.
 * - `MontoTotal` no es un número o es negativo.
 * - No hay ningún `<Item>` en `DetallesItems`.
 * - Una factura de crédito fiscal (31) sin `RNCComprador`.
 * - Una factura de consumo (32) de RD$250,000 o más sin identificación del
 *   comprador.
 * - Falta la firma, cuando se pide `requiereFirma`.
 * - El XML trae `<!DOCTYPE>` o `<!ENTITY>`.
 * - Una nota de débito (33) o crédito (34) sin `NCFModificado` o
 *   `FechaNCFModificado`, o con una fecha modificada posterior a la nota.
 * - Una nota de crédito (34) sin `IndicadorNotaCredito`, o con un valor que
 *   no cuadra con los días pasados (1 si pasan de 30 días calendario).
 *
 * Advertencias:
 * - El RNC o la cédula no pasan el dígito verificador (hay números viejos
 *   válidos que no lo pasan).
 * - `FechaEmision` es una fecha futura.
 * - Una factura de consumo de RD$250,000 o más sin nombre del comprador.
 * - Una nota de crédito de más de 30 días, que ya no rebaja el ITBIS.
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesValidacionECF`
 */
export declare const validarECFAntesDeEnviar: (xml: string, opciones?: OpcionesValidacionECF) => ResultadoValidacionECF;
