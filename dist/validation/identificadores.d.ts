/**
 * Validación de RNC y cédula dominicanos.
 *
 * Los algoritmos no los publica la DGII; son los que usa la comunidad
 * (python-stdnum, nationid) y se probaron con números reales de ejemplo.
 * Hay RNC y cédulas viejas que la DGII acepta aunque no pasan el dígito
 * verificador, por eso las validaciones previas al envío marcan ese caso
 * como advertencia y no como error.
 */
/** Quita guiones y espacios: `1-01-85004-3` → `101850043`. */
export declare const limpiarIdentificador: (valor: string) => string;
/**
 * Calcula el dígito verificador de un RNC a partir de sus 8 primeros dígitos.
 * Pesos 7,9,8,6,5,4,3,2 y módulo 11: residuo 0 da 2, residuo 1 da 1 y el
 * resto da 11 menos el residuo.
 */
export declare const calcularDigitoRNC: (ochoDigitos: string) => number;
/**
 * `true` si el RNC (9 dígitos, persona jurídica) tiene un dígito verificador
 * correcto. Acepta guiones y espacios.
 */
export declare const esRNCValido: (rnc: string) => boolean;
/**
 * `true` si la cédula (11 dígitos) pasa el dígito verificador (Luhn).
 * Acepta guiones y espacios: `001-1391820-5`.
 */
export declare const esCedulaValida: (cedula: string) => boolean;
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
export declare const validarRNCoCedula: (valor: string) => ResultadoIdentificador;
