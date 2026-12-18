import { BaseUrl, ENVIRONMENT } from '../networking';

/**
 * URL del código QR de una factura de consumo (RFCE, menor de RD$250,000)
 * @param rncemisor RNC del emisor
 * @param encf e-NCF
 * @param montototal Monto total
 * @param codigoseguridad Código de seguridad (6 primeros caracteres de la firma)
 * @param env Ambiente de la DGII
 * @returns La URL para el QR
 */
export const generateFcQRCodeURL = (
  rncemisor: string,
  encf: string,
  montototal: number,
  codigoseguridad: string,
  env: ENVIRONMENT
): string => {
  // Se codifica cada parámetro, porque puede traer caracteres especiales
  const encodedRncemisor = encodeURIComponent(rncemisor);
  const encodedEncf = encodeURIComponent(encf);
  const encodedMontototal = encodeURIComponent(montototal);
  const encodedCodigoseguridad = encodeURIComponent(codigoseguridad);

  return `${
    BaseUrl.CF
  }/${env.toLowerCase()}/consultatimbrefc?rncemisor=${encodedRncemisor}&encf=${encodedEncf}&montototal=${encodedMontototal}&codigoseguridad=${encodedCodigoseguridad}`;
};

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
export const generateEcfQRCodeURL = (
  rncemisor: string,
  rncComprador: string,
  encf: string,
  montototal: string,
  fechaEmision: string,
  fechaFirma: string,
  codigoseguridad: string,
  env: ENVIRONMENT
): string => {
  // Se codifica cada parámetro, porque puede traer caracteres especiales
  const encodedRncemisor = encodeURIComponent(rncemisor);
  const encodedEncf = encodeURIComponent(encf);
  const encodedMontototal = encodeURIComponent(montototal);
  const encodedFechaEmision = encodeURIComponent(fechaEmision);
  const encodedFechaFirma = encodeURIComponent(fechaFirma);
  const encodedCodigoseguridad = encodeURIComponent(codigoseguridad);

  let rncCompradorParam = '';
  if (rncComprador && !/E43/i.test(encf) && !/E47/i.test(encf)) {
    const encodedRncComprador = encodeURIComponent(rncComprador);
    rncCompradorParam = `RncComprador=${encodedRncComprador}&`;
  }

  return `${
    BaseUrl.ECF
  }/${env.toLowerCase()}/consultatimbre?rncemisor=${encodedRncemisor}&${rncCompradorParam}encf=${encodedEncf}&fechaemision=${encodedFechaEmision}&montototal=${encodedMontototal}&fechafirma=${encodedFechaFirma}&codigoseguridad=${encodedCodigoseguridad}`;
};
