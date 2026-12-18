"use strict";
/**
 * Validación de RNC y cédula dominicanos.
 *
 * Los algoritmos no los publica la DGII; son los que usa la comunidad
 * (python-stdnum, nationid) y se probaron con números reales de ejemplo.
 * Hay RNC y cédulas viejas que la DGII acepta aunque no pasan el dígito
 * verificador, por eso las validaciones previas al envío marcan ese caso
 * como advertencia y no como error.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validarRNCoCedula = exports.esCedulaValida = exports.esRNCValido = exports.calcularDigitoRNC = exports.limpiarIdentificador = void 0;
const PESOS_RNC = [7, 9, 8, 6, 5, 4, 3, 2];
/** Quita guiones y espacios: `1-01-85004-3` → `101850043`. */
const limpiarIdentificador = (valor) => String(valor ?? '').replace(/[\s-]/g, '');
exports.limpiarIdentificador = limpiarIdentificador;
const esRepetido = (digitos) => /^(\d)\1+$/.test(digitos);
/**
 * Calcula el dígito verificador de un RNC a partir de sus 8 primeros dígitos.
 * Pesos 7,9,8,6,5,4,3,2 y módulo 11: residuo 0 da 2, residuo 1 da 1 y el
 * resto da 11 menos el residuo.
 */
const calcularDigitoRNC = (ochoDigitos) => {
    const suma = PESOS_RNC.reduce((acc, peso, i) => acc + peso * Number(ochoDigitos[i]), 0);
    const residuo = suma % 11;
    if (residuo === 0)
        return 2;
    if (residuo === 1)
        return 1;
    return 11 - residuo;
};
exports.calcularDigitoRNC = calcularDigitoRNC;
/**
 * `true` si el RNC (9 dígitos, persona jurídica) tiene un dígito verificador
 * correcto. Acepta guiones y espacios.
 */
const esRNCValido = (rnc) => {
    const digitos = (0, exports.limpiarIdentificador)(rnc);
    if (!/^\d{9}$/.test(digitos) || esRepetido(digitos))
        return false;
    return (0, exports.calcularDigitoRNC)(digitos.slice(0, 8)) === Number(digitos[8]);
};
exports.esRNCValido = esRNCValido;
/**
 * `true` si la cédula (11 dígitos) pasa el dígito verificador (Luhn).
 * Acepta guiones y espacios: `001-1391820-5`.
 */
const esCedulaValida = (cedula) => {
    const digitos = (0, exports.limpiarIdentificador)(cedula);
    if (!/^\d{11}$/.test(digitos) || esRepetido(digitos))
        return false;
    let suma = 0;
    for (let i = 0; i < 11; i++) {
        // Se cuenta desde la derecha: se duplica cada segundo dígito
        let d = Number(digitos[10 - i]);
        if (i % 2 === 1) {
            d *= 2;
            if (d > 9)
                d -= 9;
        }
        suma += d;
    }
    return suma % 10 === 0;
};
exports.esCedulaValida = esCedulaValida;
/**
 * Revisa un RNC o una cédula, que es lo que aceptan campos como
 * `RNCEmisor` y `RNCComprador`.
 */
const validarRNCoCedula = (valor) => {
    const numero = (0, exports.limpiarIdentificador)(valor);
    if (/^\d{9}$/.test(numero)) {
        return {
            numero,
            tipo: 'RNC',
            formatoValido: true,
            digitoValido: (0, exports.esRNCValido)(numero),
        };
    }
    if (/^\d{11}$/.test(numero)) {
        return {
            numero,
            tipo: 'CEDULA',
            formatoValido: true,
            digitoValido: (0, exports.esCedulaValida)(numero),
        };
    }
    return { numero, formatoValido: false, digitoValido: false };
};
exports.validarRNCoCedula = validarRNCoCedula;
//# sourceMappingURL=identificadores.js.map