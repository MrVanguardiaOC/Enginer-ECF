/**
 * Reglas de estructura de cada tipo de e-CF, sacadas de los XSD oficiales de
 * la DGII (e-CF 31 a 47 v1.0, RFCE 32 v1.0).
 *
 * El XSD de cada tipo dice qué elementos lleva, cuáles son obligatorios y
 * cuáles no existen en ese tipo. Un elemento que sobra o que falta hace que
 * la DGII rechace el documento entero, y el e-NCF queda gastado. Estas
 * reglas atrapan esos casos antes de enviar, sin necesitar un validador de
 * XSD.
 */
/** Si un elemento va siempre, puede ir o no existe en el tipo. */
export type PresenciaXSD = 'obligatorio' | 'opcional' | 'no-aplica';
/** Reglas de estructura de un tipo de e-CF. */
export interface ReglasTipoECF {
    /** `<Comprador>` dentro de `<Encabezado>`. */
    comprador: PresenciaXSD;
    /** `<RNCComprador>` dentro de `<Comprador>`. */
    rncComprador: PresenciaXSD;
    /** `<RazonSocialComprador>` dentro de `<Comprador>`. */
    razonSocialComprador: PresenciaXSD;
    /** `<TipoIngresos>` dentro de `<IdDoc>`. */
    tipoIngresos: PresenciaXSD;
    /** `<TipoPago>` dentro de `<IdDoc>`. */
    tipoPago: PresenciaXSD;
    /** `<IndicadorMontoGravado>` dentro de `<IdDoc>`. */
    indicadorMontoGravado: PresenciaXSD;
    /** Cada `<Item>` lleva `<Retencion>` (compras 41 y pagos al exterior 47). */
    retencionPorItem: boolean;
    /** Elementos de `<Totales>` que el XSD de este tipo no tiene. */
    totalesNoPermitidos: readonly string[];
}
/**
 * Reglas por tipo de e-CF, según los XSD oficiales v1.0. Los tipos 33 y 34
 * (notas) heredan la estructura del comprobante que modifican, así que casi
 * todo es opcional en ellos.
 */
export declare const REGLAS_XSD_POR_TIPO: Readonly<Record<number, ReglasTipoECF>>;
/** Valores que aceptan los campos de lista de los XSD v1.0. */
export declare const VALORES_XSD: {
    readonly TipoIngresos: readonly ["01", "02", "03", "04", "05", "06"];
    readonly TipoPago: readonly ["1", "2", "3"];
    readonly FormaPago: readonly ["1", "2", "3", "4", "5", "6", "7", "8"];
    readonly IndicadorFacturacion: readonly ["0", "1", "2", "3", "4"];
    readonly IndicadorBienoServicio: readonly ["1", "2"];
    readonly IndicadorMontoGravado: readonly ["0", "1"];
    readonly IndicadorEnvioDiferido: readonly ["1"];
    readonly IndicadorAgenteRetencionoPercepcion: readonly ["1", "2"];
    readonly CodigoModificacion: readonly ["1", "2", "3", "4", "5"];
    readonly TipoMoneda: readonly ["BRL", "CAD", "CHF", "CHY", "XDR", "DKK", "EUR", "GBP", "JPY", "NOK", "SCP", "SEK", "USD", "VEF", "HTG", "MXN", "COP"];
};
/** Máximo de líneas de detalle de un e-CF (`NumeroLinea` 1 a 1000). */
export declare const MAXIMO_ITEMS_ECF = 1000;
/**
 * Máximo de líneas de detalle por tipo, según `NumeroLineaType` de cada XSD
 * v1.0: 10,000 en las notas de débito (33) y crédito (34) y 1,000 en los
 * demás. La factura de consumo menor de RD$250,000 puede tener hasta 10,000
 * líneas (Formato e-CF, nota 48), pero esa se resume en un RFCE.
 */
export declare const maximoItemsPorTipo: (tipo: number | undefined) => number;
/**
 * Forma de un monto según el XSD: hasta 16 enteros y hasta 2 decimales, sin
 * signo (`Decimal18D1or2ValidationType`).
 */
export declare const PATRON_MONTO_XSD: RegExp;
/** Teléfono como lo pide el XSD: `809-555-0100`. */
export declare const PATRON_TELEFONO_XSD: RegExp;
/**
 * Comprobante modificado de una nota (`NCFModificado`, 11 a 19 caracteres):
 * un e-NCF de 13 (`E310000000001`), un NCF de 11 (`B0100000001`, Aviso
 * 13-18) o un NCF viejo de 19.
 */
export declare const LARGOS_NCF_MODIFICADO: readonly number[];
