/**
 * Validación de RNC y cédula dominicanos.
 *
 * Los algoritmos no los publica la DGII; son los que usa la comunidad
 * (python-stdnum, nationid) y se probaron con números reales de ejemplo.
 * Hay RNC y cédulas viejas que la DGII acepta aunque no pasan el dígito
 * verificador, por eso las validaciones previas al envío marcan ese caso
 * como advertencia y no como error.
 */

const PESOS_RNC = [7, 9, 8, 6, 5, 4, 3, 2];

/** Quita guiones y espacios: `1-01-85004-3` → `101850043`. */
export const limpiarIdentificador = (valor: string): string =>
  String(valor ?? '').replace(/[\s-]/g, '');

const esRepetido = (digitos: string): boolean => /^(\d)\1+$/.test(digitos);

/**
 * Calcula el dígito verificador de un RNC a partir de sus 8 primeros dígitos.
 * Pesos 7,9,8,6,5,4,3,2 y módulo 11: residuo 0 da 2, residuo 1 da 1 y el
 * resto da 11 menos el residuo.
 */
export const calcularDigitoRNC = (ochoDigitos: string): number => {
  const suma = PESOS_RNC.reduce(
    (acc, peso, i) => acc + peso * Number(ochoDigitos[i]),
    0
  );
  const residuo = suma % 11;
  if (residuo === 0) return 2;
  if (residuo === 1) return 1;
  return 11 - residuo;
};

/**
 * `true` si el RNC (9 dígitos, persona jurídica) tiene un dígito verificador
 * correcto. Acepta guiones y espacios.
 */
export const esRNCValido = (rnc: string): boolean => {
  const digitos = limpiarIdentificador(rnc);
  if (!/^\d{9}$/.test(digitos) || esRepetido(digitos)) return false;
  return calcularDigitoRNC(digitos.slice(0, 8)) === Number(digitos[8]);
};

/**
 * `true` si la cédula (11 dígitos) pasa el dígito verificador (Luhn).
 * Acepta guiones y espacios: `001-1391820-5`.
 */
export const esCedulaValida = (cedula: string): boolean => {
  const digitos = limpiarIdentificador(cedula);
  if (!/^\d{11}$/.test(digitos) || esRepetido(digitos)) return false;

  let suma = 0;
  for (let i = 0; i < 11; i++) {
    // Se cuenta desde la derecha: se duplica cada segundo dígito
    let d = Number(digitos[10 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    suma += d;
  }
  return suma % 10 === 0;
};

/** Tipo de identificador según su largo. */
export type TipoIdentificador = 'RNC' | 'CEDULA';

/** Resultado de `validarRNCoCedula`. */
export interface ResultadoIdentificador {
  /** El número sin guiones ni espacios. */
  numero: string;
  /** `RNC` (9 dígitos) o `CEDULA` (11); `undefined` si el largo no cuadra. */
  tipo?: TipoIdentificador;
  /** Solo dígitos y con largo de RNC o de cédula. */
  formatoValido: boolean;
  /** Además, el dígito verificador es correcto. */
  digitoValido: boolean;
}

/**
 * Revisa un RNC o una cédula, que es lo que aceptan campos como
 * `RNCEmisor` y `RNCComprador`.
 */
export const validarRNCoCedula = (valor: string): ResultadoIdentificador => {
  const numero = limpiarIdentificador(valor);
  if (/^\d{9}$/.test(numero)) {
    return {
      numero,
      tipo: 'RNC',
      formatoValido: true,
      digitoValido: esRNCValido(numero),
    };
  }
  if (/^\d{11}$/.test(numero)) {
    return {
      numero,
      tipo: 'CEDULA',
      formatoValido: true,
      digitoValido: esCedulaValida(numero),
    };
  }
  return { numero, formatoValido: false, digitoValido: false };
};
