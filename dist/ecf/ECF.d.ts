import { ENVIRONMENT } from '../networking/restClient';
import RestApi, { RestApiOptions } from '../networking/RestApi';
import { P12ReaderData } from '../P12Reader';
import { AuthToken, CheckDocumentStatusParams, CommercialApprovalResponse, DocumentStatusResult, InvoiceResponse, ServiceDirectoryResponse, SummaryTrackingStatusResponse, TrackingStatusResponse, VoidNCFResponse, WaitForTrackStatusOptions } from '../networking/types';
/** Opciones de `new ECF(cert, env, options)`. */
export interface ECFOptions extends RestApiOptions {
    /**
     * Autenticarse con la DGII en la primera llamada que necesite token,
     * renovarlo antes de que venza y una vez más después de un 401. Por defecto
     * `true`; solo aplica cuando están la llave y el certificado.
     */
    autoAuthenticate?: boolean;
    /** Renovar el token estos ms antes de `expira`. Por defecto 120 000. */
    tokenRefreshMarginMs?: number;
}
/** Lo lanza `waitForTrackStatus` cuando la DGII sigue procesando. */
export declare class TrackStatusTimeoutError extends Error {
    readonly trackId: string;
    readonly lastResponse?: TrackingStatusResponse;
    constructor(trackId: string, lastResponse?: TrackingStatusResponse);
}
declare class ECF {
    private readonly _api;
    private readonly _p12ReaderData;
    private readonly _options;
    private readonly _tokens;
    private readonly _pendingAuth;
    private _signature?;
    /**
     * @param p12ReaderData Llave y certificado leídos con `P12Reader`
     * @param environment Ambiente de la DGII (TesteCF, CerteCF o eCF)
     * @param accessTokenOrOptions Un token de la DGII emitido antes, o `ECFOptions`
     */
    constructor(p12ReaderData: P12ReaderData, environment?: ENVIRONMENT, accessTokenOrOptions?: string | ECFOptions);
    /** El cliente REST de abajo, para servicios que no están envueltos aquí. */
    get api(): RestApi;
    private get canAuthenticate();
    private get logger();
    private tokenKey;
    private isUsable;
    private getSignature;
    /** Asegura que haya un token válido de la DGII antes de una llamada autenticada. */
    private ensureDgiiToken;
    /** Token actual de la DGII, o de `buyerHost`, si hay uno guardado y vigente. */
    getToken: (buyerHost?: string) => AuthToken | undefined;
    /** Olvida el token guardado de la DGII, o de `buyerHost`. */
    clearToken: (buyerHost?: string) => void;
    /**
     * Autenticación con la DGII o con un comprador.
     *
     * El token se guarda en esta instancia hasta poco antes de vencer, y las
     * llamadas al mismo tiempo comparten una sola petición. Pasa `{ force: true }`
     * para pedir uno nuevo siempre.
     *
     * @param buyerHost Opcional. Si se pasa, la autenticación es contra el host del comprador, para la comunicación emisor-receptor
     * @returns Los datos del token que manda la DGII (o el comprador)
     */
    authenticate: (buyerHost?: string, options?: {
        force?: boolean;
    }) => Promise<AuthToken | undefined>;
    private requestToken;
    /**
     * Envía la factura firmada a la DGII.
     *
     * Nunca se reintenta después de un timeout: puede que la DGII ya la haya
     * recibido. Usa `checkDocumentStatus` antes de volver a enviar el mismo e-NCF.
     *
     * @param signedXml Factura firmada en XML
     * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E310000000001.xml” (ver `nombreArchivoECF`)
     * @param buyerHost Opcional. Si se pasa, el documento se envía al comprador (emisor-receptor)
     */
    sendElectronicDocument: <T = InvoiceResponse>(signedXml: string, fileName: string, buyerHost?: string) => Promise<T | undefined>;
    /**
     * Envía el resumen (RFCE) de una factura de consumo menor de RD$250,000
     */
    sendSummary: (signedXml: string, fileName: string) => Promise<import("../networking/types").InvoiceSummaryResponse | undefined>;
    /**
     * Consulta el estado con el trackId que se recibió al enviar un documento
     * @param trackId trackId del envío
     * @returns El estado del envío
     */
    statusTrackId: (trackId: string) => Promise<TrackingStatusResponse | undefined>;
    /**
     * Consulta `ConsultaResultado` hasta que la DGII termine de validar el
     * documento (cualquier cosa que no sea `En Proceso`). También se espera un
     * `No encontrado` justo después del envío, porque puede que la DGII aún no haya registrado el trackId.
     *
     * @throws TrackStatusTimeoutError cuando se cumple `timeoutMs` primero
     */
    waitForTrackStatus: (trackId: string, options?: WaitForTrackStatusOptions) => Promise<TrackingStatusResponse>;
    /**
     * Servicio web responsable de responder la validez o estado de un e‐CF a un receptor o
     * incluso a un emisor, a través de la presentación del RNC emisor, e‐NCF y dos campos
     * condicionales a la vigencia del comprobante, RNC Comprador y el código de seguridad.
     */
    inquiryStatus: (rncEmisor: string, ncfElectronico: string, rncComprador?: string, codigoSeguridad?: string) => Promise<import("../networking/types").InquiryStatusResponse | undefined>;
    /**
     * Todos los envíos (trackIds) de un e-NCF
     */
    trackStatuses: (rncEmisor: string, encf: string) => Promise<SummaryTrackingStatusResponse[] | undefined>;
    /**
     * Revisa si la DGII ya recibió un e-NCF, eligiendo el servicio correcto según
     * cómo se envió el documento. Úsalo antes de reintentar un envío cuya
     * respuesta se perdió: reenviar un documento que la DGII ya recibió
     * devuelve `Rechazado`.
     *
     * 1. `ConsultaTrackIds` (RNC emisor + e-NCF): todo documento enviado con
     *    `sendElectronicDocument`, incluido el e-CF 32 >= RD$250,000. Si el
     *    e-NCF se envió más de una vez, un envío aceptado le gana a los reenvíos
     *    rechazados posteriores, y `En Proceso` le gana a `Rechazado`.
     * 2. `ConsultaEstado` (`inquiryStatus`): resúmenes RFCE (e-CF 32 <
     *    RD$250,000), que nunca reciben trackId.
     *
     * Pasa `montoTotal` cuando lo sepas: así solo se pregunta al servicio que
     * puede responder (ver `isSummaryInvoice`), una petición en vez de dos para
     * un resumen. Sin él, primero se pregunta a ConsultaTrackIds y solo se usa
     * ConsultaEstado para un e-NCF `E32` que no conoce, si se pasó `codigoSeguridad`.
     * Un `montoTotal` en blanco o que no es número cuenta como no pasado.
     *
     * Un documento del que la DGII no tiene registro da `No encontrado` en vez
     * de lanzar un error; los demás errores (autenticación, red, falta el RNC
     * del comprador) se lanzan como `DgiiApiError`.
     *
     * @throws Error cuando `montoTotal` indica un resumen RFCE y falta
     * `codigoSeguridad`: sin él no se puede encontrar el resumen.
     * @returns El estado general, el trackId que lo decidió y las respuestas tal cual
     */
    checkDocumentStatus: (params: CheckDocumentStatusParams) => Promise<DocumentStatusResult>;
    /** `checkDocumentStatus` por ConsultaTrackIds (RNC emisor + e-NCF). */
    private checkTrackIdsStatus;
    /** `checkDocumentStatus` por ConsultaEstado, para resúmenes RFCE. */
    private checkSummaryStatus;
    /**
     * Entradas del directorio de servicios de un RNC.
     *
     * El servicio de directorio de la DGII no es constante con la forma de la
     * respuesta: algunos ambientes o registros devuelven un arreglo de entradas y
     * otros una sola entrada como objeto (ver PR #24). Este método siempre
     * devuelve un arreglo, así quien lo usa no tiene que ramificar según la forma,
     * y se mantiene el contrato `ServiceDirectoryResponse[]`.
     *
     * @param rnc RNC del cliente a buscar
     * @returns Las entradas del directorio, o `undefined` si el servicio no devuelve cuerpo
     */
    getCustomerDirectory: (rnc: string) => Promise<ServiceDirectoryResponse[] | undefined>;
    /**
     * Consulta de Resumen de Factura (RFCE)
     * Servicio web responsable de responder la validez o estado de un ENCF a un receptor o
     * incluso a un emisor, a través de la presentación del RNC emisor, e‐NCF y el código de seguridad.
     * >>>>>>>>>>>>>> SOLO DISPONIBLE EN EL AMBIENTE DE PRODUCCIÓN <<<<<<<<<<<<<<<
     * @param rnc_emisor RNC del emisor
     * @param encf e-NCF
     * @param cod_seguridad_eCF Código de seguridad del e-CF
     * @returns El resultado de la consulta
     */
    getSummaryInvoiceInquiry: (rnc_emisor: string, encf: string, cod_seguridad_eCF: string) => Promise<import("../networking/types").InquiryInvoiceSummary>;
    /**
     * Servicio web responsable de recibir aprobaciones comerciales emitidas por
     * contribuyentes receptores, la cual consiste en la conformidad con una transacción
     * llevada a cabo entre dos contribuyentes y de la cual se recibió un comprobante
     * electrónico de un emisor.
     * @param signedXml Aprobación comercial (ACECF) firmada
     * @param fileName Nombre del archivo
     * @returns La respuesta de la DGII
     */
    sendCommercialApproval: (signedXml: string, fileName: string) => Promise<CommercialApprovalResponse | undefined>;
    /**
     * Servicio web responsable de recibir y anular los rangos de secuencias no utilizados
     * (e‐NCF) a través de un XML de solicitud que contiene el código de comprobante
     * electrónico, una serie de rangos, desde y hasta, así como un token asociado a una
     * sesión válida.
     * @param signedXml Solicitud de anulación (ANECF) firmada
     * @param fileName Nombre del archivo
     * @returns La respuesta de la DGII
     */
    voidENCF: (signedXml: string, fileName: string) => Promise<VoidNCFResponse | undefined>;
}
export default ECF;
