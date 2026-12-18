/** Opciones de `transformeLowercasePayloadToCamelcase`. */
export interface TransformeCamelcaseOptions {
    /**
     * Se llama con cada clave que no existe en la referencia (la clave se deja
     * tal cual). Antes se escribía un `console.warn` por cada una, lo que
     * llenaba los logs de quien usa la librería; ahora es opcional.
     */
    onUnknownKey?: (key: string) => void;
}
/**
 * Convierte un objeto con claves en minúscula (`rncemisor`) a las claves con
 * mayúsculas que usa el XML de la DGII (`RNCEmisor`), usando como plantilla
 * la referencia de e-CF.
 *
 * @param source Objeto a convertir
 * @param reference Plantilla con las claves correctas; por defecto la del e-CF
 * @param options Ver `TransformeCamelcaseOptions`
 */
export declare const transformeLowercasePayloadToCamelcase: (source: any, reference?: any, options?: TransformeCamelcaseOptions) => any;
