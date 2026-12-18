import { ENVIRONMENT } from '../networking/restClient';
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
     * envío diferido se agrega además una nota que lo indica.
     */
    leyenda?: string;
    /** Fecha que se guarda en los metadatos del PDF. Por defecto, ahora. */
    creadoEn?: Date;
}
/** Monto con separador de miles y dos decimales, por ejemplo `1,180.00`. */
export declare const formatearMonto: (valor: number) => string;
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
