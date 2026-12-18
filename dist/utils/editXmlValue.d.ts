/**
 * Cambia el texto del primer elemento con ese nombre dentro de un XML.
 *
 * Se reemplaza todo el contenido del elemento por un solo nodo de texto.
 * Antes solo se tocaba el primer hijo, así que un elemento con varios nodos
 * de texto (por ejemplo, texto y un comentario) quedaba con restos del valor
 * viejo.
 *
 * @param xml XML de entrada
 * @param name Nombre de la etiqueta, por ejemplo `CodigoSeguridadeCF`
 * @param value Valor nuevo
 * @returns El XML con el valor cambiado
 * @throws Error si el elemento no existe
 */
export declare const editXmlValue: (xml: string, name: string, value: string) => string;
