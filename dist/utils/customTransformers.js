"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.transformeLowercasePayloadToCamelcase = void 0;
const ecf_1 = __importDefault(require("./ecf-references/ecf"));
/**
 * Convierte un objeto con claves en minúscula (`rncemisor`) a las claves con
 * mayúsculas que usa el XML de la DGII (`RNCEmisor`), usando como plantilla
 * la referencia de e-CF.
 *
 * @param source Objeto a convertir
 * @param reference Plantilla con las claves correctas; por defecto la del e-CF
 * @param options Ver `TransformeCamelcaseOptions`
 */
const transformeLowercasePayloadToCamelcase = (source, reference = ecf_1.default, options = {}) => {
    if (Array.isArray(source)) {
        // El primer elemento de la referencia sirve de plantilla para todos
        const referenciaItem = Array.isArray(reference) ? reference[0] : reference;
        return source.map((item) => (0, exports.transformeLowercasePayloadToCamelcase)(item, referenciaItem, options));
    }
    if (source !== null && typeof source === 'object') {
        // Índice en minúscula de la referencia: una búsqueda por clave y no una
        // por cada clave de la referencia, como antes.
        const indice = new Map();
        if (reference !== null && typeof reference === 'object') {
            for (const refKey of Object.keys(reference)) {
                indice.set(refKey.toLowerCase(), refKey);
            }
        }
        return Object.keys(source).reduce((acc, key) => {
            const claveCorrecta = indice.get(key.toLowerCase());
            if (claveCorrecta === undefined) {
                options.onUnknownKey?.(key);
            }
            const clave = claveCorrecta ?? key;
            acc[clave] = (0, exports.transformeLowercasePayloadToCamelcase)(source[key], reference?.[clave], options);
            return acc;
        }, {});
    }
    return source;
};
exports.transformeLowercasePayloadToCamelcase = transformeLowercasePayloadToCamelcase;
//# sourceMappingURL=customTransformers.js.map