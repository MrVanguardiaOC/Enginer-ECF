"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrackStatusTimeoutError = void 0;
const restClient_1 = require("../networking/restClient");
const RestApi_1 = __importDefault(require("../networking/RestApi"));
const Signature_1 = __importDefault(require("../Signature/Signature"));
const retry_1 = require("../networking/retry");
const logger_1 = require("../networking/logger");
const types_1 = require("../networking/types");
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const DgiiApiError_1 = require("../networking/DgiiApiError");
/**
 * Orden para elegir el estado general cuando un e-NCF se envió más de una
 * vez: gana un envío aceptado, y uno pendiente le gana a un rechazo porque
 * la DGII todavía lo puede aceptar.
 */
const TRACK_STATUS_PRIORITY = [
    types_1.TrackStatusEnum.ACCEPTED,
    types_1.TrackStatusEnum.CONDITIONAL_ACCEPTED,
    types_1.TrackStatusEnum.IN_PROCESS,
    types_1.TrackStatusEnum.REJECTED,
];
/**
 * `ConsultaTrackIds` responde a un e-NCF desconocido con HTTP 400 y
 * `{ codigo: 0, estado: 'TrackId no encontrado.' }` en vez de una lista vacía.
 */
const isTrackIdNotFound = (err) => {
    const { status, data } = (err ?? {});
    const estado = data?.estado;
    return (status === 400 &&
        typeof estado === 'string' &&
        /no encontrado/i.test(estado));
};
const pickTrackStatus = (entries) => {
    for (const status of TRACK_STATUS_PRIORITY) {
        const match = entries.find((entry) => entry.estado === status);
        if (match) {
            return match;
        }
    }
    return entries[0];
};
const INQUIRY_STATUS_BY_CODE = {
    0: types_1.TrackStatusEnum.NOT_FOUND,
    1: types_1.TrackStatusEnum.ACCEPTED,
    2: types_1.TrackStatusEnum.REJECTED,
    // Antes faltaban: un resumen aceptado con condiciones o todavía en
    // proceso se reportaba como "codigo no reconocido" y lanzaba un error.
    3: types_1.TrackStatusEnum.IN_PROCESS,
    4: types_1.TrackStatusEnum.CONDITIONAL_ACCEPTED,
};
/** Los tokens de la DGII duran 1 hora; se usa cuando no se puede leer `expira`. */
const DEFAULT_TOKEN_TTL_MS = 55 * 60 * 1000;
/** `En Proceso` (3) es la única respuesta no final de ConsultaResultado. */
const IN_PROCESS_CODE = 3;
/** Lo lanza `waitForTrackStatus` cuando la DGII sigue procesando. */
class TrackStatusTimeoutError extends Error {
    trackId;
    lastResponse;
    constructor(trackId, lastResponse) {
        super(`DGII did not finish processing trackId ${trackId} in time (last status: ${lastResponse?.estado ?? 'unknown'})`);
        this.name = 'TrackStatusTimeoutError';
        Object.setPrototypeOf(this, TrackStatusTimeoutError.prototype);
        this.trackId = trackId;
        this.lastResponse = lastResponse;
    }
}
exports.TrackStatusTimeoutError = TrackStatusTimeoutError;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Los tokens de la DGII duran una hora; nunca se confía en uno guardado por más tiempo. */
const MAX_TOKEN_TTL_MS = 60 * 60 * 1000;
/**
 * Cuándo se da por vencido el token guardado. `expira` puede venir sin
 * zona horaria (y entonces se lee en la zona del servidor), así que el
 * resultado se limita a una hora desde ahora, y un vencimiento que ya pasó
 * (relojes desfasados) usa la duración por defecto.
 */
const tokenExpiresAt = (expira, now = Date.now()) => {
    const parsed = typeof expira === 'string' && expira.trim()
        ? Date.parse(expira)
        : Number.NaN;
    if (Number.isNaN(parsed) || parsed <= now) {
        return now + DEFAULT_TOKEN_TTL_MS;
    }
    return Math.min(parsed, now + MAX_TOKEN_TTL_MS);
};
class ECF {
    _api;
    _p12ReaderData;
    _options;
    _tokens = new Map();
    _pendingAuth = new Map();
    _signature;
    /**
     * @param p12ReaderData Llave y certificado leídos con `P12Reader`
     * @param environment Ambiente de la DGII (TesteCF, CerteCF o eCF)
     * @param accessTokenOrOptions Un token de la DGII emitido antes, o `ECFOptions`
     */
    constructor(p12ReaderData, environment = restClient_1.ENVIRONMENT.DEV, accessTokenOrOptions) {
        this._options =
            typeof accessTokenOrOptions === 'string'
                ? { accessToken: accessTokenOrOptions }
                : (accessTokenOrOptions ?? {});
        this._api = new RestApi_1.default(environment, this._options);
        this._p12ReaderData = p12ReaderData;
        // Un token que llega de afuera no tiene vencimiento conocido: se usa
        // hasta que la DGII lo rechace y luego se renueva (si está el certificado).
        if (this._options.accessToken) {
            this._tokens.set(this.tokenKey(), {
                data: { token: this._options.accessToken, expira: '', expedido: '' },
            });
        }
        this._api.onUnauthorized(async (buyerHost) => {
            if (!this.canAuthenticate)
                return false;
            await this.authenticate(buyerHost, { force: true });
            return true;
        });
    }
    /** El cliente REST de abajo, para servicios que no están envueltos aquí. */
    get api() {
        return this._api;
    }
    get canAuthenticate() {
        return (this._options.autoAuthenticate !== false &&
            !!this._p12ReaderData.key &&
            !!this._p12ReaderData.cert);
    }
    get logger() {
        return this._options.logger ?? logger_1.silentLogger;
    }
    tokenKey(buyerHost) {
        return buyerHost
            ? buyerHost.trim().replace(/\/+$/, '').toLowerCase()
            : '__dgii__';
    }
    isUsable(cached) {
        if (!cached)
            return false;
        if (cached.expiresAt === undefined)
            return true;
        const margin = this._options.tokenRefreshMarginMs ?? 120_000;
        return Date.now() < cached.expiresAt - margin;
    }
    getSignature() {
        const { key, cert } = this._p12ReaderData;
        if (!key || !cert) {
            throw new Error('Certificate key and Pem are not defined');
        }
        if (!this._signature) {
            this._signature = new Signature_1.default(key, cert);
        }
        return this._signature;
    }
    /** Asegura que haya un token válido de la DGII antes de una llamada autenticada. */
    ensureDgiiToken = async () => {
        if (!this.canAuthenticate)
            return;
        if (this.isUsable(this._tokens.get(this.tokenKey())))
            return;
        await this.authenticate();
    };
    /** Token actual de la DGII, o de `buyerHost`, si hay uno guardado y vigente. */
    getToken = (buyerHost) => {
        const cached = this._tokens.get(this.tokenKey(buyerHost));
        return this.isUsable(cached) ? cached.data : undefined;
    };
    /** Olvida el token guardado de la DGII, o de `buyerHost`. */
    clearToken = (buyerHost) => {
        this._tokens.delete(this.tokenKey(buyerHost));
        this._api.setAccessToken('', buyerHost);
    };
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
    authenticate = async (buyerHost, options = {}) => {
        const key = this.tokenKey(buyerHost);
        const cached = this._tokens.get(key);
        if (!options.force &&
            cached?.expiresAt !== undefined &&
            this.isUsable(cached)) {
            return cached.data;
        }
        const pending = this._pendingAuth.get(key);
        if (pending)
            return pending;
        const request = this.requestToken(buyerHost).finally(() => {
            this._pendingAuth.delete(key);
        });
        this._pendingAuth.set(key, request);
        return request;
    };
    requestToken = async (buyerHost) => {
        const signature = this.getSignature();
        // Cada intento empieza con una semilla nueva: una semilla solo se puede
        // validar una vez, así que si se pierde la respuesta de ValidarSemilla se empieza de cero.
        const tokenData = await (0, retry_1.withRetry)(async () => {
            const seedXml = await this._api.getSeedApi(buyerHost);
            if (!seedXml) {
                throw new Error('Xml seed is not defined');
            }
            const seedSigned = signature.signXml(seedXml, 'SemillaModel');
            return this._api.getAuthTokenApi(seedSigned, buyerHost);
        }, 'idempotent', { retries: 1, baseDelayMs: 300, maxDelayMs: 2000 });
        if (!tokenData?.token) {
            throw new Error('Unable to get the token');
        }
        this._tokens.set(this.tokenKey(buyerHost), {
            data: tokenData,
            expiresAt: tokenExpiresAt(tokenData.expira),
        });
        this._api.setAccessToken(tokenData.token, buyerHost);
        this.logger.debug?.('Authenticated', {
            target: buyerHost ?? 'DGII',
            expira: tokenData.expira,
        });
        return tokenData;
    };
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
    sendElectronicDocument = async (signedXml, fileName, buyerHost) => {
        if (!buyerHost)
            await this.ensureDgiiToken();
        return this._api.sendElectronicDocumentApi(signedXml, fileName, buyerHost);
    };
    /**
     * Envía el resumen (RFCE) de una factura de consumo menor de RD$250,000
     */
    sendSummary = async (signedXml, fileName) => {
        await this.ensureDgiiToken();
        return this._api.sendSummaryApi(signedXml, fileName);
    };
    /**
     * Consulta el estado con el trackId que se recibió al enviar un documento
     * @param trackId trackId del envío
     * @returns El estado del envío
     */
    statusTrackId = async (trackId) => {
        await this.ensureDgiiToken();
        return this._api.statusTrackIdApi(trackId);
    };
    /**
     * Consulta `ConsultaResultado` hasta que la DGII termine de validar el
     * documento (cualquier cosa que no sea `En Proceso`). También se espera un
     * `No encontrado` justo después del envío, porque puede que la DGII aún no haya registrado el trackId.
     *
     * @throws TrackStatusTimeoutError cuando se cumple `timeoutMs` primero
     */
    waitForTrackStatus = async (trackId, options = {}) => {
        const intervalMs = options.intervalMs ?? 2000;
        const deadline = Date.now() + (options.timeoutMs ?? 60_000);
        let last;
        for (;;) {
            last = await this.statusTrackId(trackId);
            const code = Number(last?.codigo);
            const settled = last !== undefined &&
                code !== IN_PROCESS_CODE &&
                code !== 0 &&
                last.estado !== types_1.TrackStatusEnum.IN_PROCESS;
            if (settled && last)
                return last;
            if (Date.now() + intervalMs > deadline) {
                throw new TrackStatusTimeoutError(trackId, last);
            }
            await sleep(intervalMs);
        }
    };
    /**
     * Servicio web responsable de responder la validez o estado de un e‐CF a un receptor o
     * incluso a un emisor, a través de la presentación del RNC emisor, e‐NCF y dos campos
     * condicionales a la vigencia del comprobante, RNC Comprador y el código de seguridad.
     */
    inquiryStatus = async (rncEmisor, ncfElectronico, rncComprador, codigoSeguridad) => {
        await this.ensureDgiiToken();
        return this._api.inquiryStatusApi(rncEmisor, ncfElectronico, rncComprador, codigoSeguridad);
    };
    /**
     * Todos los envíos (trackIds) de un e-NCF
     */
    trackStatuses = async (rncEmisor, encf) => {
        await this.ensureDgiiToken();
        return this._api.getAllTrackingncfApi(rncEmisor, encf);
    };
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
    checkDocumentStatus = async (params) => {
        const { encf, codigoSeguridad } = params;
        // Un total inservible ('', 'N/A', ...) cuenta como desconocido, así más
        // abajo se llega igual a ConsultaEstado en vez de confiar en una ruta mala.
        const total = (0, isSummaryInvoice_1.parseMontoTotal)(params.montoTotal);
        const knowsTotal = total !== undefined;
        if (knowsTotal && (0, isSummaryInvoice_1.isSummaryInvoice)(encf, total)) {
            if (!codigoSeguridad) {
                throw new Error(`codigoSeguridad is required to check the RFCE summary ${encf} (e-CF 32 < RD$250,000)`);
            }
            return this.checkSummaryStatus(params);
        }
        const byTrackIds = await this.checkTrackIdsStatus(params);
        const canBeSummary = !knowsTotal && /^E32/i.test(encf) && !!codigoSeguridad;
        if (byTrackIds.status !== types_1.TrackStatusEnum.NOT_FOUND || !canBeSummary) {
            return byTrackIds;
        }
        return this.checkSummaryStatus(params);
    };
    /** `checkDocumentStatus` por ConsultaTrackIds (RNC emisor + e-NCF). */
    checkTrackIdsStatus = async ({ rncEmisor, encf, }) => {
        try {
            await this.ensureDgiiToken();
            const trackIds = (await this._api.getAllTrackingncfApi(rncEmisor, encf)) ?? [];
            const decisive = pickTrackStatus(trackIds);
            if (decisive) {
                return {
                    status: decisive.estado,
                    trackId: decisive.trackId,
                    source: 'ConsultaTrackIds',
                    trackIds,
                };
            }
        }
        catch (err) {
            if (!isTrackIdNotFound(err)) {
                throw err;
            }
        }
        return {
            status: types_1.TrackStatusEnum.NOT_FOUND,
            source: 'ConsultaTrackIds',
            trackIds: [],
        };
    };
    /** `checkDocumentStatus` por ConsultaEstado, para resúmenes RFCE. */
    checkSummaryStatus = async ({ rncEmisor, encf, rncComprador, codigoSeguridad, }) => {
        await this.ensureDgiiToken();
        const inquiry = await this._api.inquiryStatusApi(rncEmisor, encf, rncComprador, codigoSeguridad);
        // Solo el código 0 significa "No encontrado". Un cuerpo vacío o inesperado no
        // debe leerse como "no encontrado", porque quien llama lo toma como permiso para reenviar.
        const codigo = inquiry?.codigo;
        const hasCodigo = typeof codigo === 'number' ||
            (typeof codigo === 'string' && codigo.trim() !== '');
        const status = hasCodigo
            ? INQUIRY_STATUS_BY_CODE[Number(codigo)]
            : undefined;
        if (!status) {
            throw new DgiiApiError_1.DgiiApiError(`ConsultaEstado returned an unrecognized codigo for ${encf}`, { data: inquiry });
        }
        return {
            status,
            source: 'ConsultaEstado',
            trackIds: [],
            inquiry,
        };
    };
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
    getCustomerDirectory = async (rnc) => {
        await this.ensureDgiiToken();
        const response = await this._api.getCustomerDirectoryApi(rnc);
        return response;
    };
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
    getSummaryInvoiceInquiry = async (rnc_emisor, encf, cod_seguridad_eCF) => {
        await this.ensureDgiiToken();
        const response = await this._api.getSummaryInvoiceInquiryApi(rnc_emisor, encf, cod_seguridad_eCF);
        return response;
    };
    /**
     * Servicio web responsable de recibir aprobaciones comerciales emitidas por
     * contribuyentes receptores, la cual consiste en la conformidad con una transacción
     * llevada a cabo entre dos contribuyentes y de la cual se recibió un comprobante
     * electrónico de un emisor.
     * @param signedXml Aprobación comercial (ACECF) firmada
     * @param fileName Nombre del archivo
     * @returns La respuesta de la DGII
     */
    sendCommercialApproval = async (signedXml, fileName) => {
        await this.ensureDgiiToken();
        const response = await this._api.sendSignedDocumentApi(signedXml, fileName, types_1.Opperation.COMMERCIAL_APPROVAL);
        return response;
    };
    /**
     * Servicio web responsable de recibir y anular los rangos de secuencias no utilizados
     * (e‐NCF) a través de un XML de solicitud que contiene el código de comprobante
     * electrónico, una serie de rangos, desde y hasta, así como un token asociado a una
     * sesión válida.
     * @param signedXml Solicitud de anulación (ANECF) firmada
     * @param fileName Nombre del archivo
     * @returns La respuesta de la DGII
     */
    voidENCF = async (signedXml, fileName) => {
        await this.ensureDgiiToken();
        const response = await this._api.sendSignedDocumentApi(signedXml, fileName, types_1.Opperation.VOID_DOCUMENT);
        return response;
    };
}
exports.default = ECF;
//# sourceMappingURL=ECF.js.map