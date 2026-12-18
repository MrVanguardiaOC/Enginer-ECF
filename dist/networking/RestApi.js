"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildXmlMultipart = exports.isErrorResponse = exports.ENDPOINTS_SENDER_RECEIVER = exports.ENDPOINTS = void 0;
const form_data_1 = __importDefault(require("form-data"));
const DgiiApiError_1 = require("./DgiiApiError");
const logger_1 = require("./logger");
const restClient_1 = require("./restClient");
const retry_1 = require("./retry");
const types_1 = require("./types");
var ENDPOINTS;
(function (ENDPOINTS) {
    ENDPOINTS["SEED"] = "Autenticacion/api/Autenticacion/Semilla";
    ENDPOINTS["VALIDATE_SEED"] = "autenticacion/api/Autenticacion/ValidarSemilla";
    ENDPOINTS["SEND_INVOICE"] = "recepcion/api/FacturasElectronicas";
    ENDPOINTS["SEND_SUMMARY"] = "recepcionfc/api/recepcion/ecf";
    ENDPOINTS["INQUIRY_INVOICE_SUMMARY"] = "consultarfce/api/Consultas/Consulta";
    ENDPOINTS["COMMERCIAL_APPROVAL"] = "aprobacionComercial/api/AprobacionComercial";
    ENDPOINTS["TRACK_RESULT_STATUS"] = "consultaresultado/api/Consultas/Estado";
    ENDPOINTS["INQUIRY_STATUS"] = "consultaestado/api/Consultas/Estado";
    ENDPOINTS["ALL_TACKING_ECF"] = "ConsultaTrackIds/api/TrackIds/Consulta";
    // La DGII quitó la consulta masiva `listado` en septiembre de 2026; solo
    // queda la búsqueda por RNC, en todos los ambientes.
    ENDPOINTS["DIRECTORY"] = "consultadirectorio/api/consultas/obtenerdirectorioporrnc";
    ENDPOINTS["VOID"] = "anulacionrangos/api/operaciones/anularrango";
    ENDPOINTS["SERVICE_STATUS"] = "api/estatusservicios/obtenerestatus";
    ENDPOINTS["SERVICE_MAINTENANCE"] = "api/estatusservicios/obtenerventanasmantenimiento";
    ENDPOINTS["SERVICE_VERIFICATION"] = "api/estatusservicios/verificarestado";
})(ENDPOINTS || (exports.ENDPOINTS = ENDPOINTS = {}));
/**
 * Estándar de comunicación Emisor ‐ Receptor
 * Con el objetivo de garantizar el intercambio seguro de información entre
 * contribuyentes, en la presente sección se describe el estándar de comunicación que
 * estos deberán tener para Facturación Electrónica.
 */
var ENDPOINTS_SENDER_RECEIVER;
(function (ENDPOINTS_SENDER_RECEIVER) {
    ENDPOINTS_SENDER_RECEIVER["SEED"] = "fe/autenticacion/api/semilla";
    ENDPOINTS_SENDER_RECEIVER["VALIDATE_SEED"] = "fe/autenticacion/api/validacioncertificado";
    ENDPOINTS_SENDER_RECEIVER["SEND_INVOICE"] = "fe/recepcion/api/ecf";
    ENDPOINTS_SENDER_RECEIVER["SEND_COMMERCIAL_APPROVAL"] = "fe/aprobacioncomercial/api/ecf";
})(ENDPOINTS_SENDER_RECEIVER || (exports.ENDPOINTS_SENDER_RECEIVER = ENDPOINTS_SENDER_RECEIVER = {}));
/**
 * @deprecated Todos los métodos de `RestApi` lanzan un `DgiiApiError` cuando
 * fallan, así que un valor resuelto nunca es una respuesta de error.
 */
const isErrorResponse = (response) => {
    return response.status !== 200;
};
exports.isErrorResponse = isErrorResponse;
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
/**
 * Revisa una URL de `urlsBase`: tiene que ser absoluta y `https://`, salvo en
 * la propia máquina.
 */
const validarUrlBase = (nombre, url) => {
    if (url === undefined)
        return undefined;
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch {
        throw new Error(`urlsBase.${nombre} no es una URL válida`);
    }
    const local = HOSTS_LOCALES.has(parsed.hostname.toLowerCase());
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
        throw new Error(`urlsBase.${nombre} tiene que usar https:// (http:// solo se permite en localhost)`);
    }
    return url.replace(/\/+$/, '');
};
const DGII_TOKEN_KEY = '__dgii__';
/** Normaliza el host del comprador para que `https://x.com/` y `https://x.com` compartan token. */
const normalizeHost = (host) => host.trim().replace(/\/+$/, '').toLowerCase();
/**
 * Cuerpo multipart con una sola parte de archivo `xml`, como espera cada
 * servicio de recepción de la DGII. El `Content-Length` exacto es obligatorio:
 * sin él la DGII responde "Multipart cannot be empty".
 */
const buildXmlMultipart = (xml, fileName) => {
    const content = Buffer.from(xml, 'utf8');
    const form = new form_data_1.default();
    form.append('xml', content, {
        filename: fileName,
        contentType: 'application/xml',
        knownLength: content.length,
    });
    return {
        data: form,
        headers: { ...form.getHeaders(), 'Content-Length': form.getLengthSync() },
    };
};
exports.buildXmlMultipart = buildXmlMultipart;
/** Los servicios de estatus de la DGII esperan `Authorization: Apikey {key}`. */
const formatApiKey = (apiKey) => /^apikey\s/i.test(apiKey.trim()) ? apiKey.trim() : `Apikey ${apiKey.trim()}`;
class RestApi {
    env;
    client;
    timeoutMs;
    retryPolicy;
    logger;
    urls;
    tokens = new Map();
    unauthorizedHandler;
    constructor(env, accessTokenOrOptions) {
        const options = typeof accessTokenOrOptions === 'string'
            ? { accessToken: accessTokenOrOptions }
            : (accessTokenOrOptions ?? {});
        this.env = env;
        this.client = options.httpClient ?? restClient_1.restClient;
        this.timeoutMs = options.timeoutMs ?? restClient_1.DEFAULT_TIMEOUT_MS;
        this.retryPolicy =
            options.retry === false
                ? { ...retry_1.DEFAULT_RETRY_POLICY, retries: 0 }
                : { ...retry_1.DEFAULT_RETRY_POLICY, ...options.retry };
        this.logger = options.logger ?? logger_1.silentLogger;
        this.urls = {
            ecf: validarUrlBase('ecf', options.urlsBase?.ecf),
            fc: validarUrlBase('fc', options.urlsBase?.fc) ?? restClient_1.BaseUrl.CF,
            status: validarUrlBase('status', options.urlsBase?.status) ?? restClient_1.BaseUrl.STATUS,
        };
        if (options.accessToken) {
            this.setAccessToken(options.accessToken);
        }
    }
    get environment() {
        return this.env;
    }
    /** Guarda el token de la DGII, o el de `buyerHost` si se pasa. */
    setAccessToken = (token, buyerHost) => {
        const key = buyerHost ? normalizeHost(buyerHost) : DGII_TOKEN_KEY;
        if (token) {
            this.tokens.set(key, token);
        }
        else {
            this.tokens.delete(key);
        }
    };
    /** Token de la DGII, o el de `buyerHost` si se pasa. */
    getAccessToken = (buyerHost) => {
        if (buyerHost) {
            return this.tokens.get(normalizeHost(buyerHost));
        }
        return this.tokens.get(DGII_TOKEN_KEY) ?? (0, restClient_1.getLegacyAuthToken)();
    };
    /** Gancho que usa `ECF` para reautenticarse una vez cuando venció el token. */
    onUnauthorized = (handler) => {
        this.unauthorizedHandler = handler;
    };
    get baseApi() {
        return `/${this.env}`;
    }
    getResource(endpoint) {
        return `${this.baseApi}/${endpoint}`;
    }
    getBuyerResource(endpoint) {
        return `/${endpoint}`;
    }
    tokenFor(auth) {
        if (auth.kind === 'dgii')
            return this.getAccessToken();
        if (auth.kind === 'buyer')
            return this.getAccessToken(auth.host);
        return undefined;
    }
    send = async (request) => {
        const { safety, target: auth, body, headers, ...config } = request;
        const attempt = () => (0, retry_1.withRetry)(async () => {
            const payload = body?.();
            const token = this.tokenFor(auth);
            const response = await this.client.request({
                timeout: this.timeoutMs,
                ...config,
                baseURL: config.baseURL ?? this.urls.ecf,
                data: payload?.data ?? config.data,
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...headers,
                    ...payload?.headers,
                },
            });
            return response.data;
        }, safety, this.retryPolicy, ({ attempt: retry, delayMs, error }) => this.logger.warn?.('DGII request failed, retrying', {
            url: config.url,
            retry,
            delayMs,
            error: error?.message,
        }));
        try {
            return await attempt();
        }
        catch (err) {
            const error = (0, DgiiApiError_1.toDgiiApiError)(err);
            // Un 401 quiere decir que la petición se rechazó, así que se puede volver a
            // mandar sin riesgo cuando haya un token nuevo.
            if (error.status === 401 &&
                auth.kind !== 'none' &&
                this.unauthorizedHandler) {
                const host = auth.kind === 'buyer' ? auth.host : undefined;
                let renewed = false;
                try {
                    renewed = await this.unauthorizedHandler(host);
                }
                catch (authErr) {
                    this.logger.error?.('Re-authentication failed', {
                        error: authErr?.message,
                    });
                }
                if (renewed) {
                    this.logger.info?.('Token renewed after 401, retrying request', {
                        url: config.url,
                    });
                    try {
                        return await attempt();
                    }
                    catch (retryErr) {
                        throw (0, DgiiApiError_1.toDgiiApiError)(retryErr);
                    }
                }
            }
            throw error;
        }
    };
    /**
     * Pide la semilla: un XML inicial que se debe firmar con el certificado .p12
     * @param buyerHost Opcional. Si se pasa, la autenticación es contra el host del comprador (emisor-receptor)
     */
    getSeedApi = async (buyerHost) => {
        return this.send({
            method: 'GET',
            url: buyerHost
                ? this.getBuyerResource(ENDPOINTS_SENDER_RECEIVER.SEED)
                : this.getResource(ENDPOINTS.SEED),
            baseURL: buyerHost,
            responseType: 'text',
            safety: 'idempotent',
            target: { kind: 'none' },
        });
    };
    /**
     * Devuelve el token a partir de una semilla firmada
     * @param signedSeed La semilla ya firmada
     * @param buyerHost Opcional. Si se pasa, la autenticación es contra el host del comprador (emisor-receptor)
     */
    getAuthTokenApi = async (signedSeed, buyerHost) => {
        return this.send({
            method: 'POST',
            url: buyerHost
                ? this.getBuyerResource(ENDPOINTS_SENDER_RECEIVER.VALIDATE_SEED)
                : this.getResource(ENDPOINTS.VALIDATE_SEED),
            baseURL: buyerHost,
            headers: { Accept: 'application/json' },
            body: () => (0, exports.buildXmlMultipart)(signedSeed, 'signed.xml'),
            // Una semilla solo se puede validar una vez: una respuesta perdida se
            // resuelve autenticándose otra vez con una semilla nueva (ver ECF.authenticate).
            safety: 'unsafe',
            target: { kind: 'none' },
        });
    };
    /**
     * Envía la factura firmada a la DGII
     * @param signedInvoice Factura firmada en XML
     * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E310000000001.xml”
     * @param buyerHost Opcional. Si se pasa, el documento se envía al comprador (emisor-receptor)
     */
    sendElectronicDocumentApi = async (signedInvoice, fileName, buyerHost) => {
        return this.send({
            method: 'POST',
            url: buyerHost
                ? this.getBuyerResource(ENDPOINTS_SENDER_RECEIVER.SEND_INVOICE)
                : this.getResource(ENDPOINTS.SEND_INVOICE),
            baseURL: buyerHost,
            body: () => (0, exports.buildXmlMultipart)(signedInvoice, fileName),
            safety: 'unsafe',
            target: buyerHost ? { kind: 'buyer', host: buyerHost } : { kind: 'dgii' },
        });
    };
    /**
     * Envía un documento firmado para una operación, como anular un rango o una aprobación comercial
     * @param signedDocument Documento firmado
     * @param fileName Nombre del archivo
     * @param opperation Operación (enum Opperation)
     */
    sendSignedDocumentApi = async (signedDocument, fileName, opperation) => {
        let endpoint;
        switch (opperation) {
            case types_1.Opperation.VOID_DOCUMENT:
                endpoint = ENDPOINTS.VOID;
                break;
            case types_1.Opperation.COMMERCIAL_APPROVAL:
                endpoint = ENDPOINTS.COMMERCIAL_APPROVAL;
                break;
            default:
                throw new DgiiApiError_1.DgiiApiError('Opperation not found');
        }
        return this.send({
            method: 'POST',
            url: this.getResource(endpoint),
            body: () => (0, exports.buildXmlMultipart)(signedDocument, fileName),
            safety: 'unsafe',
            target: { kind: 'dgii' },
        });
    };
    /**
     * Envía a la DGII el resumen firmado de una factura de consumo
     * @param signedInvoice Resumen (RFCE) firmado en XML
     * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E320000000001.xml”
     */
    sendSummaryApi = async (signedInvoice, fileName) => {
        return this.send({
            method: 'POST',
            url: this.getResource(ENDPOINTS.SEND_SUMMARY),
            baseURL: this.urls.fc, // usa el servicio de factura de consumo
            body: () => (0, exports.buildXmlMultipart)(signedInvoice, fileName),
            safety: 'unsafe',
            target: { kind: 'dgii' },
        });
    };
    /**
     * Consulta el estado con el trackId que se recibió al enviar un documento
     * @param trackId trackId del envío
     */
    statusTrackIdApi = async (trackId) => {
        return this.send({
            method: 'GET',
            url: this.getResource(ENDPOINTS.TRACK_RESULT_STATUS),
            params: { trackId },
            safety: 'idempotent',
            target: { kind: 'dgii' },
        });
    };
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
    inquiryStatusApi = async (rncEmisor, ncfElectronico, rncComprador, codigoSeguridad) => {
        return this.send({
            method: 'GET',
            url: this.getResource(ENDPOINTS.INQUIRY_STATUS),
            params: { rncEmisor, ncfElectronico, rncComprador, codigoSeguridad },
            safety: 'idempotent',
            target: { kind: 'dgii' },
        });
    };
    /**
     * Devuelve todos los envíos (trackIds) de un e-NCF
     * @param rncEmisor RNC del emisor
     * @param encf e-NCF
     */
    getAllTrackingncfApi = async (rncEmisor, encf) => {
        return this.send({
            method: 'GET',
            url: this.getResource(ENDPOINTS.ALL_TACKING_ECF),
            params: { rncEmisor, encf },
            safety: 'idempotent',
            target: { kind: 'dgii' },
        });
    };
    /**
     * Devuelve las URL del cliente si está autorizado a recibir y aprobar e-CF.
     *
     * La DGII responde algunos registros con un arreglo y otros con un solo
     * objeto; el resultado siempre es un arreglo (o `undefined` si no hay cuerpo).
     */
    getCustomerDirectoryApi = async (rnc) => {
        const data = await this.send({
            method: 'GET',
            url: this.getResource(ENDPOINTS.DIRECTORY),
            params: { rnc },
            safety: 'idempotent',
            target: { kind: 'dgii' },
        });
        if (data == null) {
            return undefined;
        }
        return Array.isArray(data) ? data : [data];
    };
    /**
     * Consulta de Resumen de Factura (RFCE).
     * >>>>>>>>>>>>>> SOLO DISPONIBLE EN EL AMBIENTE DE PRODUCCIÓN <<<<<<<<<<<<<<<
     * @param cod_seguridad_eCF CONSUMO: 6 digitos asignado en el resumen.
     */
    getSummaryInvoiceInquiryApi = async (rnc_emisor, encf, cod_seguridad_eCF) => {
        return this.send({
            method: 'GET',
            url: this.getResource(ENDPOINTS.INQUIRY_INVOICE_SUMMARY),
            params: { rnc_emisor, encf, cod_seguridad_eCF },
            baseURL: this.urls.fc, // usa el servicio de factura de consumo
            safety: 'idempotent',
            target: { kind: 'dgii' },
        });
    };
    /**
     * Estatus de los servicios de la DGII (disponibilidad, ventanas de
     * mantenimiento y salud de este ambiente). Necesita la API key que te da la
     * DGII; se manda como `Authorization: Apikey {key}` (se añade el prefijo `Apikey ` si falta).
     */
    dgiiCloudServicesStatusApi = async (statusOperation, apiKey) => {
        let endpoint;
        let params = {};
        switch (statusOperation) {
            case types_1.StatusOperation.SERVICES_STATUS:
                endpoint = ENDPOINTS.SERVICE_STATUS;
                break;
            case types_1.StatusOperation.SERVICE_MAINTENANCE_WINDOW:
                endpoint = ENDPOINTS.SERVICE_MAINTENANCE;
                break;
            case types_1.StatusOperation.SERVICE_VERIFICATION: {
                endpoint = ENDPOINTS.SERVICE_VERIFICATION;
                // 1 = PreCertificación, 2 = Producción, 3 = Certificación
                const ambiente = {
                    [restClient_1.ENVIRONMENT.DEV]: 1,
                    [restClient_1.ENVIRONMENT.PROD]: 2,
                    [restClient_1.ENVIRONMENT.CERT]: 3,
                };
                params = { ambiente: ambiente[this.env] };
                break;
            }
            default:
                throw new DgiiApiError_1.DgiiApiError('Opperation not found');
        }
        return this.send({
            method: 'GET',
            // El host de estatus no lleva el segmento del ambiente en sus rutas.
            url: `/${endpoint}`,
            params,
            headers: { Authorization: formatApiKey(apiKey) },
            baseURL: this.urls.status,
            safety: 'idempotent',
            target: { kind: 'none' },
        });
    };
}
exports.default = RestApi;
//# sourceMappingURL=RestApi.js.map