import { ENVIRONMENT } from '../networking/restClient';
import { ItemImpresion } from './datos';
/** Tamaño de papel de la representación impresa. */
export type FormatoImpresion = 'carta' | 'a4' | 'rollo80';
/** Opciones de `generarRepresentacionImpresa`. */
export interface OpcionesRepresentacionImpresa {
    /** Ambiente donde se envió el e-CF: decide la URL del código QR. */
    ambiente: ENVIRONMENT;
    /**
     * Papel. Por defecto `rollo80` (impresora térmica de 80 mm) para un e-CF 32
     * menor de RD$250,000 y `carta` para todo lo demás.
     */
    formato?: FormatoImpresion;
    /** Logo del emisor en PNG o JPEG. */
    logo?: Buffer;
    /**
     * Texto extra al pie (condiciones, garantía, cuenta bancaria). En un e-CF de
     * envío diferido o emitido en contingencia se agrega además la leyenda de
     * la DGII (`LEYENDA_ENVIO_DIFERIDO`, `LEYENDA_CONTINGENCIA`).
     */
    leyenda?: string;
    /**
     * El e-CF se emitió en contingencia por falta de conectividad y se enviará
     * dentro de las 72 horas: se imprime `LEYENDA_CONTINGENCIA` en lugar de la
     * de envío diferido. Representación Impresa (Modelos ilustrativos) de la
     * DGII, modelo 4.1, e Instructivo de Contingencia de Facturación
     * Electrónica.
     */
    contingencia?: boolean;
    /**
     * Destino del ejemplar en los comprobantes que dan crédito fiscal o los
     * modifican (31, 33, 34, 44 y 45). El Decreto 254-06, art. 9, pide la
     * leyenda "Original para el adquirente o usuario" o "Copia para el emisor
     * o vendedor". Por defecto `adquirente`; `false` la quita.
     */
    copia?: DestinoEjemplar | false;
    /** Fecha que se guarda en los metadatos del PDF. Por defecto, ahora. */
    creadoEn?: Date;
}
/** A quién va el ejemplar impreso (Decreto 254-06, art. 9). */
export type DestinoEjemplar = 'adquirente' | 'emisor';
/** Tipos que llevan la leyenda de original o copia (Decreto 254-06, art. 9). */
export declare const TIPOS_CON_LEYENDA_DESTINO: readonly number[];
/**
 * Leyenda de original o copia que corresponde al e-CF, o `undefined` si el
 * tipo no la lleva o se pidió quitarla.
 */
export declare const leyendaDestino: (tipo: number, copia?: DestinoEjemplar | false) => string | undefined;
/**
 * Texto de la línea del detalle. Un ítem exento lleva la letra "E" a la
 * izquierda de la descripción (Decreto 254-06, art. 8.1, literal e) y el
 * código del ítem va delante del nombre cuando el emisor lo usa (literal d).
 */
export declare const textoLineaDetalle: (item: ItemImpresion) => string;
/**
 * Descripción de cada código de modificación, para imprimirlo "en palabras"
 * (Informe Técnico de e-CF, §18.2.1; el 5 sale del XSD v1.0).
 */
export declare const CODIGOS_MODIFICACION: Readonly<Record<string, string>>;
/** Monto con separador de miles y dos decimales, por ejemplo `1,180.00`. */
export declare const formatearMonto: (valor: number) => string;
/**
 * Leyenda de un e-CF de envío diferido, tal como está en el modelo 3.1 de la
 * Representación Impresa (Modelos ilustrativos) de la DGII.
 */
export declare const LEYENDA_ENVIO_DIFERIDO = "e-CF emitido en modalidad Env\u00EDo Diferido, podr\u00E1 ser consultado para su validez fiscal, a partir de las veinticuatro (24) horas.";
/**
 * Leyenda de un e-CF emitido en contingencia por falta de conectividad,
 * tal como está en el modelo 4.1 de la Representación Impresa (Modelos
 * ilustrativos) de la DGII.
 */
export declare const LEYENDA_CONTINGENCIA = "e-CF emitido en modalidad de Contingencia, el cual podr\u00E1 ser consultado para su validez fiscal, a partir de las setenta y dos (72) horas.";
/**
 * Leyenda del documento que se entrega en envío diferido cuando todavía no
 * se puede generar el e-CF (modelo 3.2). Ese documento no lleva e-NCF, QR,
 * código de seguridad ni fecha de firma; `enlace` es la ruta del emisor donde
 * el cliente podrá consultar su e-CF.
 */
export declare const leyendaDocumentoSinECF: (enlace: string) => string;
/**
 * Arma la representación impresa (PDF) de un e-CF ya firmado, con su código
 * QR, el código de seguridad y la fecha de la firma digital.
 *
 * Sigue el modelo de la DGII: datos del emisor arriba a la izquierda, tipo y
 * e-NCF arriba a la derecha, detalle en el centro, totales en la última
 * página, y el QR abajo a la izquierda, a 2 cm o más del borde, con 22 mm o
 * más de lado y su margen blanco. Si el detalle ocupa varias páginas, cada
 * página repite el encabezado, el QR y el código, y lleva "Página X de Y".
 *
 * @param xmlFirmado e-CF firmado (el mismo que se envió a la DGII)
 * @param opciones Ver `OpcionesRepresentacionImpresa`
 * @returns El PDF en un `Buffer`
 */
export declare const generarRepresentacionImpresa: (xmlFirmado: string, opciones: OpcionesRepresentacionImpresa) => Promise<Buffer>;
