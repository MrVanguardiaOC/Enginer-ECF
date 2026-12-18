import type { AxiosInstance } from 'axios';
import FormData from 'form-data';
import { DgiiLogger } from './logger';
import { ENVIRONMENT } from './restClient';
import { RetryPolicy } from './retry';
import { TrackingStatusResponse, AuthToken, InvoiceResponse, ServiceDirectoryResponse, SummaryTrackingStatusResponse, InvoiceSummaryResponse, InquiryStatusResponse, InquiryInvoiceSummary, Opperation, StatusOperation, ServiceStatusResponse, MaintenanceResponse, VerificationResponse } from './types';
export declare enum ENDPOINTS {
    SEED = "Autenticacion/api/Autenticacion/Semilla",
    VALIDATE_SEED = "autenticacion/api/Autenticacion/ValidarSemilla",
    SEND_INVOICE = "recepcion/api/FacturasElectronicas",
    SEND_SUMMARY = "recepcionfc/api/recepcion/ecf",// se usa con el dominio fc.dgii.gov.do
    INQUIRY_INVOICE_SUMMARY = "consultarfce/api/Consultas/Consulta",// Solo funciona en PRODUCCIÓN https://fc.dgii.gov.do/ecf/consultarfce/help/index.html
    COMMERCIAL_APPROVAL = "aprobacionComercial/api/AprobacionComercial",//https://ecf.dgii.gov.do/testecf/aprobacioncomercial/help/index.html
    TRACK_RESULT_STATUS = "consultaresultado/api/Consultas/Estado",
    INQUIRY_STATUS = "consultaestado/api/Consultas/Estado",//https://ecf.dgii.gov.do/testecf/consultaestado/help/index.html
    ALL_TACKING_ECF = "ConsultaTrackIds/api/TrackIds/Consulta",//https://ecf.dgii.gov.do/testecf/consultatrackids/help/index.html
    DIRECTORY = "consultadirectorio/api/consultas/obtenerdirectorioporrnc",
    VOID = "anulacionrangos/api/operaciones/anularrango",
    SERVICE_STATUS = "api/estatusservicios/obtenerestatus",// Requiere API KEY
    SERVICE_MAINTENANCE = "api/estatusservicios/obtenerventanasmantenimiento",// Requiere API KEY
    SERVICE_VERIFICATION = "api/estatusservicios/verificarestado"
}
/**
 * Estándar de comunicación Emisor ‐ Receptor
 * Con el objetivo de garantizar el intercambio seguro de información entre
 * contribuyentes, en la presente sección se describe el estándar de comunicación que
 * estos deberán tener para Facturación Electrónica.
 */
export declare enum ENDPOINTS_SENDER_RECEIVER {
    SEED = "fe/autenticacion/api/semilla",
    VALIDATE_SEED = "fe/autenticacion/api/validacioncertificado",
    SEND_INVOICE = "fe/recepcion/api/ecf",
    SEND_COMMERCIAL_APPROVAL = "fe/aprobacioncomercial/api/ecf"
}
/**
 * @deprecated Todos los métodos de `RestApi` lanzan un `DgiiApiError` cuando
 * fallan, así que un valor resuelto nunca es una respuesta de error.
 */
export declare const isErrorResponse: <T>(response: T | {
    status?: number;
}) => response is {
    status?: number;
};
/** Opciones de `new RestApi(env, options)` y `new ECF(cert, env, options)`. */
export interface RestApiOptions {
    /** Token de la DGII emitido antes (por ejemplo, guardado por tu app en Redis). */
    accessToken?: string;
    /** Tiempo máximo por petición en ms. Por defecto 30 000. */
    timeoutMs?: number;
    /** Política de reintentos para fallos pasajeros, o `false` para no reintentar nunca. */
    retry?: Partial<RetryPolicy> | false;
    /** Instancia de axios a usar. Por defecto, el `restClient` compartido. */
    httpClient?: AxiosInstance;
    /** Dónde reportar reintentos y reautenticaciones. Por defecto no escribe nada. */
    logger?: DgiiLogger;
    /**
     * Cambia los servidores de la DGII, por ejemplo para apuntar a la
     * `SimuladorDGII` en tus pruebas. Solo se acepta `http://` para
     * `localhost`, `127.0.0.1` o `::1`; cualquier otro servidor tiene que ser
     * `https://`, para que el token nunca viaje sin cifrar.
     */
    urlsBase?: UrlsBaseDGII;
}
/** Servidores de la DGII que se pueden cambiar con `urlsBase`. */
export interface UrlsBaseDGII {
    /** Servicios de e-CF. Por defecto `https://ecf.dgii.gov.do`. */
    ecf?: string;
    /** Servicios de factura de consumo (RFCE). Por defecto `https://fc.dgii.gov.do`. */
    fc?: string;
    /** Servicio de estatus. Por defecto `https://statusecf.dgii.gov.do`. */
    status?: string;
}
/**
 * Se llama cuando la DGII responde 401 a una petición autenticada. Resolver
 * `true` quiere decir que se guardó un token nuevo y la petición se puede mandar una vez más.
 */
export type UnauthorizedHandler = (buyerHost?: string) => Promise<boolean>;
/**
 * Cuerpo multipart con una sola parte de archivo `xml`, como espera cada
 * servicio de recepción de la DGII. El `Content-Length` exacto es obligatorio:
 * sin él la DGII responde "Multipart cannot be empty".
 */
export declare const buildXmlMultipart: (xml: string, fileName: string) => {
    data: FormData;
    headers: Record<string, string | number>;
};
declare class RestApi {
    private readonly env;
    private readonly client;
    private readonly timeoutMs;
    private readonly retryPolicy;
    private readonly logger;
    private readonly urls;
    private readonly tokens;
    private unauthorizedHandler?;
    constructor(env: ENVIRONMENT, accessTokenOrOptions?: string | RestApiOptions);
    get environment(): ENVIRONMENT;
    /** Guarda el token de la DGII, o el de `buyerHost` si se pasa. */
    setAccessToken: (token: string, buyerHost?: string) => void;
    /** Token de la DGII, o el de `buyerHost` si se pasa. */
    getAccessToken: (buyerHost?: string) => string | undefined;
    /** Gancho que usa `ECF` para reautenticarse una vez cuando venció el token. */
    onUnauthorized: (handler: UnauthorizedHandler | undefined) => void;
    private get baseApi();
    private getResource;
    private getBuyerResource;
    private tokenFor;
    private send;
    /**
     * Pide la semilla: un XML inicial que se debe firmar con el certificado .p12
     * @param buyerHost Opcional. Si se pasa, la autenticación es contra el host del comprador (emisor-receptor)
     */
    getSeedApi: (buyerHost?: string) => Promise<string | undefined>;
    /**
     * Devuelve el token a partir de una semilla firmada
     * @param signedSeed La semilla ya firmada
     * @param buyerHost Opcional. Si se pasa, la autenticación es contra el host del comprador (emisor-receptor)
     */
    getAuthTokenApi: (signedSeed: string, buyerHost?: string) => Promise<AuthToken | undefined>;
    /**
     * Envía la factura firmada a la DGII
     * @param signedInvoice Factura firmada en XML
     * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E310000000001.xml”
     * @param buyerHost Opcional. Si se pasa, el documento se envía al comprador (emisor-receptor)
     */
    sendElectronicDocumentApi: <T = InvoiceResponse>(signedInvoice: string, fileName: string, buyerHost?: string) => Promise<T | undefined>;
    /**
     * Envía un documento firmado para una operación, como anular un rango o una aprobación comercial
     * @param signedDocument Documento firmado
     * @param fileName Nombre del archivo
     * @param opperation Operación (enum Opperation)
     */
    sendSignedDocumentApi: <T>(signedDocument: string, fileName: string, opperation: Opperation) => Promise<T | undefined>;
    /**
     * Envía a la DGII el resumen firmado de una factura de consumo
     * @param signedInvoice Resumen (RFCE) firmado en XML
     * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E320000000001.xml”
     */
    sendSummaryApi: (signedInvoice: string, fileName: string) => Promise<InvoiceSummaryResponse | undefined>;
    /**
     * Consulta el estado con el trackId que se recibió al enviar un documento
     * @param trackId trackId del envío
     */
    statusTrackIdApi: (trackId: string) => Promise<TrackingStatusResponse | undefined>;
    /**
     * Consulta de estado e‐CF (CONSUMO Y CRÉDITO FISCAL)
     * Servicio web responsable de responder la validez o estado de un e‐CF a un receptor o
     * incluso a un emisor, a través de la presentación del RNC emisor, e‐NCF y dos campos
     * condicionales a la vigencia del comprobante, RNC Comprador y el código de seguridad.
     *
     * @param rncComprador Opcional, solo factura de consumo
     * @param codigoSeguridad CONSUMO: 6 digitos asignado en el resumen. CREDITO FISCAL: los
     * primeros seis (6) dígitos del hash del SignatureValue de la firma digital del e-CF recibido.
     */
    inquiryStatusApi: (rncEmisor: string, ncfElectronico: string, rncComprador?: string, codigoSeguridad?: string) => Promise<InquiryStatusResponse | undefined>;
    /**
     * Devuelve todos los envíos (trackIds) de un e-NCF
     * @param rncEmisor RNC del emisor
     * @param encf e-NCF
     */
    getAllTrackingncfApi: (rncEmisor: string, encf: string) => Promise<SummaryTrackingStatusResponse[] | undefined>;
    /**
     * Devuelve las URL del cliente si está autorizado a recibir y aprobar e-CF.
     *
     * La DGII responde algunos registros con un arreglo y otros con un solo
     * objeto; el resultado siempre es un arreglo (o `undefined` si no hay cuerpo).
     */
    getCustomerDirectoryApi: (rnc: string) => Promise<ServiceDirectoryResponse[] | undefined>;
    /**
     * Consulta de Resumen de Factura (RFCE).
     * >>>>>>>>>>>>>> SOLO DISPONIBLE EN EL AMBIENTE DE PRODUCCIÓN <<<<<<<<<<<<<<<
     * @param cod_seguridad_eCF CONSUMO: 6 digitos asignado en el resumen.
     */
    getSummaryInvoiceInquiryApi: (rnc_emisor: string, encf: string, cod_seguridad_eCF: string) => Promise<InquiryInvoiceSummary>;
    /**
     * Estatus de los servicios de la DGII (disponibilidad, ventanas de
     * mantenimiento y salud de este ambiente). Necesita la API key que te da la
     * DGII; se manda como `Authorization: Apikey {key}` (se añade el prefijo `Apikey ` si falta).
     */
    dgiiCloudServicesStatusApi: <T = ServiceStatusResponse | MaintenanceResponse | VerificationResponse>(statusOperation: StatusOperation, apiKey: string) => Promise<T | undefined>;
}
export default RestApi;
