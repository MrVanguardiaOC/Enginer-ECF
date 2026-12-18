/**
 * Lector pequeño de XML de la DGII: busca por nombres locales, así no
 * importa si el documento trae prefijos o espacios de nombres.
 */
export interface LectorXml {
    /** Texto del primer nodo de la ruta (relativa a la raíz), sin espacios a los lados. */
    texto(ruta: string, contexto?: Node): string | undefined;
    /** Todos los nodos de la ruta. */
    nodos(ruta: string, contexto?: Node): Node[];
    /** Nombre del elemento raíz, por ejemplo `ECF` o `RFCE`. */
    raiz: string;
}
/**
 * Crea un lector para un XML de la DGII.
 *
 * @throws Error si el XML trae DOCTYPE o ENTITY, o no tiene elemento raíz
 */
export declare const crearLectorXml: (xml: string) => LectorXml;
