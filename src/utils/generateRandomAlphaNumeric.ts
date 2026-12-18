import { randomInt } from 'crypto';

const CHARSET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Genera un código alfanumérico al azar (6 caracteres por defecto) para el
 * resumen de factura. Usa una fuente aleatoria criptográficamente segura.
 * @param length Largo del código
 * @returns El código
 */
export const generateRandomAlphaNumeric = (length = 6): string => {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += CHARSET.charAt(randomInt(CHARSET.length));
  }
  return result;
};
