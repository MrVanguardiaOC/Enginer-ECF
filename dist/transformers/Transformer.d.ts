/**
 * Convierte entre objetos JSON y XML con el formato que espera la DGII.
 */
export declare class Transformer {
    /**
     * Convierte un objeto a XML con la declaración `<?xml version="1.0" encoding="utf-8"?>`.
     * Con `round` en true, los decimales se escriben con dos cifras (salvo `version`).
     */
    json2xml: (dataObject: object, round?: boolean) => string;
    /**
     * Convierte un XML a objeto compacto de xml-js.
     */
    xml2Json: <T>(xml: string) => T;
}
export default Transformer;
