export declare enum NoReceivedCode {
    'Error de especificación' = "1",
    'Error de Firma Digital' = "2",
    'Envío duplicado' = "3",
    'RNC Comprador no corresponde' = "4"
}
export declare enum ReceivedStatus {
    'e-CF Recibido' = "0",
    'e-CF No Recibido' = "1"
}
/**
 * No se deben recibir estos tipos de e-NCF
 */
export declare const excludedEncfType: string[];
export declare const validEncfType: string[];
/** XML más grande que acepta `parseMultipart` si no se indica otro límite (10 MB). */
export declare const MAX_MULTIPART_FILE_BYTES: number;
/**
 * Transforma, valida y responde en la comunicación emisor-receptor
 */
export declare class SenderReceiver {
    /**
     * @deprecated Este método es obsoleto y se quitará en una versión futura.
     * Usa `parseMultipart` y `newParseBody`.
     * @param xmlString Cuerpo recibido
     * @returns El documento XML
     */
    parseBody: (xmlString: string) => Document;
    /**
     * Lee un cuerpo multipart/form-data y saca el XML
     * Cuando se sube un archivo, su contenido llega como multipart
     * @param body Cuerpo recibido (texto o Buffer)
     * @param contentType Encabezado Content-Type, con su boundary
     * @returns El XML recibido
     */
    parseMultipart: (body: string | Buffer, contentType: string, isBased64Encoded?: boolean, options?: {
        maxFileBytes?: number;
    }) => Promise<{
        filename: string;
        xmlContent: string;
    }>;
    /**
     * Lee la respuesta XML como DOM
     * @param xmlString Texto XML
     * @returns El documento XML
     */
    simpleXMLParseBody: (xmlString: string) => Document;
    /**
     * Arma la respuesta XML del endpoint del receptor (acuse de recibo ARECF)
     * @param xml e-CF recibido
     * @param receptorRNC RNC del receptor
     * @param status Estado del acuse
     * @param code Código del motivo, si no se recibió
     * @returns El acuse en XML, SIN firmar
     */
    getECFDataFromXML: (xml: string | Document, receptorRNC: string, status: ReceivedStatus, code?: NoReceivedCode) => string;
}
