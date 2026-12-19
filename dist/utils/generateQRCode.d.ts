import { ENVIRONMENT } from '../networking';
/**
 * Parámetros en minúsculas y codificación de la Descripción Técnica de
 * Facturación Electrónica v1.6 de la DGII, pág. 36 a 39 y 58.
 */
/**
 * URL del código QR de una factura de consumo (RFCE, menor de RD$250,000)
 * @param rncemisor RNC del emisor
 * @param encf e-NCF
 * @param montototal Monto total
 * @param codigoseguridad Código de seguridad (6 primeros caracteres de la firma)
 * @param env Ambiente de la DGII
 * @returns La URL para el QR
 */
export declare const generateFcQRCodeURL: (rncemisor: string, encf: string, montototal: number, codigoseguridad: string, env: ENVIRONMENT) => string;
/**
 * URL del código QR de un e-CF
 * @param rncemisor RNC del emisor
 * @param rncComprador RNC del comprador (no aplica a los tipos 43 y 47)
 * @param encf e-NCF
 * @param montototal Monto total
 * @param fechaEmision Fecha de emisión (DD-MM-YYYY)
 * @param fechaFirma Fecha y hora de la firma (DD-MM-YYYY HH:mm:ss)
 * @param codigoseguridad Código de seguridad (6 primeros caracteres de la firma)
 * @param env Ambiente de la DGII
 * @returns La URL para el QR
 */
export declare const generateEcfQRCodeURL: (rncemisor: string, rncComprador: string, encf: string, montototal: string, fechaEmision: string, fechaFirma: string, codigoseguridad: string, env: ENVIRONMENT) => string;
