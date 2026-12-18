/**
 * Saca el XML del cuerpo de una respuesta, por ejemplo al recibir una aprobación comercial
 * @param body Cuerpo de la respuesta
 * @param lasTagName ACECF (aprobación comercial) o ARECF (acuse de recibo de un e-CF)
 * @returns El documento XML, o `undefined` si no está en el cuerpo
 */
export declare const getXmlFromBodyResponse: (body: string, lasTagName?: string) => string | undefined;
