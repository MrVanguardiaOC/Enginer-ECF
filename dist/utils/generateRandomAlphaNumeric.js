"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateRandomAlphaNumeric = void 0;
const crypto_1 = require("crypto");
const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/**
 * Genera un código alfanumérico al azar (6 caracteres por defecto) para el
 * resumen de factura. Usa una fuente aleatoria criptográficamente segura.
 * @param length Largo del código
 * @returns El código
 */
const generateRandomAlphaNumeric = (length = 6) => {
    let result = '';
    for (let i = 0; i < length; i++) {
        result += CHARSET.charAt((0, crypto_1.randomInt)(CHARSET.length));
    }
    return result;
};
exports.generateRandomAlphaNumeric = generateRandomAlphaNumeric;
//# sourceMappingURL=generateRandomAlphaNumeric.js.map