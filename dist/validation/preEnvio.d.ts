import { OpcionesCuadreTotales } from './cuadreTotales';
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
    /**
     * Cuadre de ítems y totales (`revisarCuadreTotales`). Por defecto se
     * revisa con sus opciones por defecto; `false` lo apaga.
     */
    cuadre?: OpcionesCuadreTotales | false;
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
 * - Falta `FechaVencimientoSecuencia` en un tipo que no sea 32 ni 34, no es
 *   una fecha real o ya venció a la fecha de emisión.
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
 * - Un tipo 32 o 34 trae `FechaVencimientoSecuencia`, o la fecha pasa del
 *   31 de diciembre del año siguiente a la emisión.
 * - Una factura de consumo de RD$250,000 o más sin nombre del comprador.
 * - Una nota de crédito de más de 30 días, que ya no rebaja el ITBIS.
 *
 * Además revisa los campos condicionales del Formato e-CF v1.0 (fecha límite
 * de pago, otra moneda, códigos de provincia, municipio y unidad de medida) y
 * el cuadre de los ítems con los totales (`revisarCuadreTotales`).
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesValidacionECF`
 */
export declare const validarECFAntesDeEnviar: (xml: string, opciones?: OpcionesValidacionECF) => ResultadoValidacionECF;
/**
 * Tipo de e-CF equivalente a cada tipo de NCF de papel (serie B), para el
 * reemplazo de contingencia: B01 → 31, B02 → 32, B03 → 33, B04 → 34,
 * B11 → 41, B13 → 43, B14 → 44, B15 → 45, B16 → 46, B17 → 47.
 */
export declare const TIPO_ECF_POR_TIPO_NCF: Readonly<Record<string, number>>;
/**
 * `true` si el e-CF reemplaza un comprobante no electrónico emitido en
 * contingencia (`CodigoModificacion` 4). Ese e-CF se envía solo a la DGII,
 * nunca al receptor (Informe Técnico de e-CF, §19, numeral 2.3).
 */
export declare const esReemplazoContingencia: (xml: string) => boolean;
