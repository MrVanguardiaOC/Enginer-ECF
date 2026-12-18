import ecfReference from './ecf-references/ecf';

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
export const transformeLowercasePayloadToCamelcase = (
  source: any,
  reference: any = ecfReference,
  options: TransformeCamelcaseOptions = {}
): any => {
  if (Array.isArray(source)) {
    // El primer elemento de la referencia sirve de plantilla para todos
    const referenciaItem = Array.isArray(reference) ? reference[0] : reference;
    return source.map((item) =>
      transformeLowercasePayloadToCamelcase(item, referenciaItem, options)
    );
  }

  if (source !== null && typeof source === 'object') {
    // Índice en minúscula de la referencia: una búsqueda por clave y no una
    // por cada clave de la referencia, como antes.
    const indice = new Map<string, string>();
    if (reference !== null && typeof reference === 'object') {
      for (const refKey of Object.keys(reference)) {
        indice.set(refKey.toLowerCase(), refKey);
      }
    }

    return Object.keys(source).reduce(
      (acc, key) => {
        const claveCorrecta = indice.get(key.toLowerCase());
        if (claveCorrecta === undefined) {
          options.onUnknownKey?.(key);
        }
        const clave = claveCorrecta ?? key;
        acc[clave] = transformeLowercasePayloadToCamelcase(
          source[key],
          reference?.[clave],
          options
        );
        return acc;
      },
      {} as Record<string, any>
    );
  }

  return source;
};
