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
 * Tipos que no se reciben de otro contribuyente: "Tipo de comprobantes 32,
 * 41, 43, 45, 46 y 47 no aplican para ser enviados a otro contribuyente"
 * (Descripción Técnica de Facturación Electrónica v1.6, Recepción e-CF).
 *
 * El 45 (gubernamental) está en revisión: en octubre de 2023 la DGII
 * respondió en su centro de ayuda que "la secuencia Gubernamental (45), si
 * aplica para ser enviado al contribuyente" y que el documento se estaba
 * revisando. Para recibirlo, pasa `{ recibirGubernamental: true }` a
 * `getECFDataFromXML`.
 */
export declare const excludedEncfType: string[];
export declare const validEncfType: string[];
/** Opciones de `getECFDataFromXML`. */
export interface OpcionesAcuseRecibo {
    /** Recibir también el e-CF gubernamental (45). Por defecto `false`. */
    recibirGubernamental?: boolean;
}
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
     * Arma la respuesta XML del endpoint del receptor (acuse de recibo ARECF),
     * según el Formato Acuse de Recibo v1.0 de la DGII:
     *
     * - `RNCComprador` es el RNC de quien emite el acuse, o sea, el receptor.
     * - `CodigoMotivoNoRecibido` va solo cuando el estado es 1 (no recibido), y
     *   en ese caso es obligatorio.
     *
     * @param xml e-CF recibido
     * @param receptorRNC RNC del receptor
     * @param status Estado del acuse
     * @param code Código del motivo, si no se recibió
     * @param opciones `recibirGubernamental` para aceptar el tipo 45
     * @returns El acuse en XML, SIN firmar
     * @throws Error si el estado es "no recibido" y no hay código de motivo
     */
    getECFDataFromXML: (xml: string | Document, receptorRNC: string, status: ReceivedStatus, code?: NoReceivedCode, opciones?: OpcionesAcuseRecibo) => string;
}
