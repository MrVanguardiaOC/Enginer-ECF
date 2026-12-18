import type { AxiosInstance, AxiosRequestConfig } from 'axios';
import FormData from 'form-data';
import { toDgiiApiError, DgiiApiError } from './DgiiApiError';
import { DgiiLogger, silentLogger } from './logger';
import {
  BaseUrl,
  DEFAULT_TIMEOUT_MS,
  ENVIRONMENT,
  getLegacyAuthToken,
  restClient,
} from './restClient';
import {
  DEFAULT_RETRY_POLICY,
  RequestSafety,
  RetryPolicy,
  withRetry,
} from './retry';
import {
  TrackingStatusResponse,
  AuthToken,
  InvoiceResponse,
  ServiceDirectoryResponse,
  SummaryTrackingStatusResponse,
  InvoiceSummaryResponse,
  InquiryStatusResponse,
  InquiryInvoiceSummary,
  Opperation,
  StatusOperation,
  ServiceStatusResponse,
  MaintenanceResponse,
  VerificationResponse,
} from './types';

export enum ENDPOINTS {
  SEED = 'Autenticacion/api/Autenticacion/Semilla',
  VALIDATE_SEED = 'autenticacion/api/Autenticacion/ValidarSemilla',
  SEND_INVOICE = 'recepcion/api/FacturasElectronicas',
  SEND_SUMMARY = 'recepcionfc/api/recepcion/ecf', // se usa con el dominio fc.dgii.gov.do
  INQUIRY_INVOICE_SUMMARY = 'consultarfce/api/Consultas/Consulta', // Solo funciona en PRODUCCIÓN https://fc.dgii.gov.do/ecf/consultarfce/help/index.html
  COMMERCIAL_APPROVAL = 'aprobacionComercial/api/AprobacionComercial', //https://ecf.dgii.gov.do/testecf/aprobacioncomercial/help/index.html
  TRACK_RESULT_STATUS = 'consultaresultado/api/Consultas/Estado',
  INQUIRY_STATUS = 'consultaestado/api/Consultas/Estado', //https://ecf.dgii.gov.do/testecf/consultaestado/help/index.html
  ALL_TACKING_ECF = 'ConsultaTrackIds/api/TrackIds/Consulta', //https://ecf.dgii.gov.do/testecf/consultatrackids/help/index.html
  // La DGII quitó la consulta masiva `listado` en septiembre de 2026; solo
  // queda la búsqueda por RNC, en todos los ambientes.
  DIRECTORY = 'consultadirectorio/api/consultas/obtenerdirectorioporrnc',
  VOID = 'anulacionrangos/api/operaciones/anularrango',
  SERVICE_STATUS = 'api/estatusservicios/obtenerestatus', // Requiere API KEY
  SERVICE_MAINTENANCE = 'api/estatusservicios/obtenerventanasmantenimiento', // Requiere API KEY
  SERVICE_VERIFICATION = 'api/estatusservicios/verificarestado', // Requiere API KEY
}

/**
 * Estándar de comunicación Emisor ‐ Receptor
 * Con el objetivo de garantizar el intercambio seguro de información entre
 * contribuyentes, en la presente sección se describe el estándar de comunicación que
 * estos deberán tener para Facturación Electrónica.
 */
export enum ENDPOINTS_SENDER_RECEIVER {
  SEED = `fe/autenticacion/api/semilla`,
  VALIDATE_SEED = `fe/autenticacion/api/validacioncertificado`,
  SEND_INVOICE = `fe/recepcion/api/ecf`,
  SEND_COMMERCIAL_APPROVAL = `fe/aprobacioncomercial/api/ecf`,
}

/**
 * @deprecated Todos los métodos de `RestApi` lanzan un `DgiiApiError` cuando
 * fallan, así que un valor resuelto nunca es una respuesta de error.
 */
export const isErrorResponse = <T>(
  response: T | { status?: number }
): response is { status?: number } => {
  return (response as { status?: number }).status !== 200;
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

const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Revisa una URL de `urlsBase`: tiene que ser absoluta y `https://`, salvo en
 * la propia máquina.
 */
const validarUrlBase = (nombre: string, url?: string): string | undefined => {
  if (url === undefined) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`urlsBase.${nombre} no es una URL válida`);
  }
  const local = HOSTS_LOCALES.has(parsed.hostname.toLowerCase());
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && local)) {
    throw new Error(
      `urlsBase.${nombre} tiene que usar https:// (http:// solo se permite en localhost)`
    );
  }
  return url.replace(/\/+$/, '');
};

/** Contra quién se autentica una petición. */
type AuthTarget =
  { kind: 'none' } | { kind: 'dgii' } | { kind: 'buyer'; host: string };

interface DgiiRequest extends AxiosRequestConfig {
  safety: RequestSafety;
  target: AuthTarget;
  /** Arma el cuerpo en cada intento (un cuerpo multipart solo se puede mandar una vez). */
  body?: () => { data: unknown; headers: Record<string, string | number> };
}

/**
 * Se llama cuando la DGII responde 401 a una petición autenticada. Resolver
 * `true` quiere decir que se guardó un token nuevo y la petición se puede mandar una vez más.
 */
export type UnauthorizedHandler = (buyerHost?: string) => Promise<boolean>;

const DGII_TOKEN_KEY = '__dgii__';

/** Normaliza el host del comprador para que `https://x.com/` y `https://x.com` compartan token. */
const normalizeHost = (host: string): string =>
  host.trim().replace(/\/+$/, '').toLowerCase();

/**
 * Cuerpo multipart con una sola parte de archivo `xml`, como espera cada
 * servicio de recepción de la DGII. El `Content-Length` exacto es obligatorio:
 * sin él la DGII responde "Multipart cannot be empty".
 */
export const buildXmlMultipart = (
  xml: string,
  fileName: string
): { data: FormData; headers: Record<string, string | number> } => {
  const content = Buffer.from(xml, 'utf8');
  const form = new FormData();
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

/** Los servicios de estatus de la DGII esperan `Authorization: Apikey {key}`. */
const formatApiKey = (apiKey: string): string =>
  /^apikey\s/i.test(apiKey.trim()) ? apiKey.trim() : `Apikey ${apiKey.trim()}`;

class RestApi {
  private readonly env: ENVIRONMENT;
  private readonly client: AxiosInstance;
  private readonly timeoutMs: number;
  private readonly retryPolicy: RetryPolicy;
  private readonly logger: DgiiLogger;
  private readonly urls: { ecf?: string; fc: string; status: string };
  private readonly tokens = new Map<string, string>();
  private unauthorizedHandler?: UnauthorizedHandler;

  constructor(
    env: ENVIRONMENT,
    accessTokenOrOptions?: string | RestApiOptions
  ) {
    const options: RestApiOptions =
      typeof accessTokenOrOptions === 'string'
        ? { accessToken: accessTokenOrOptions }
        : (accessTokenOrOptions ?? {});

    this.env = env;
    this.client = options.httpClient ?? restClient;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.retryPolicy =
      options.retry === false
        ? { ...DEFAULT_RETRY_POLICY, retries: 0 }
        : { ...DEFAULT_RETRY_POLICY, ...options.retry };
    this.logger = options.logger ?? silentLogger;
    this.urls = {
      ecf: validarUrlBase('ecf', options.urlsBase?.ecf),
      fc: validarUrlBase('fc', options.urlsBase?.fc) ?? BaseUrl.CF,
      status:
        validarUrlBase('status', options.urlsBase?.status) ?? BaseUrl.STATUS,
    };

    if (options.accessToken) {
      this.setAccessToken(options.accessToken);
    }
  }

  get environment(): ENVIRONMENT {
    return this.env;
  }

  /** Guarda el token de la DGII, o el de `buyerHost` si se pasa. */
  setAccessToken = (token: string, buyerHost?: string): void => {
    const key = buyerHost ? normalizeHost(buyerHost) : DGII_TOKEN_KEY;
    if (token) {
      this.tokens.set(key, token);
    } else {
      this.tokens.delete(key);
    }
  };

  /** Token de la DGII, o el de `buyerHost` si se pasa. */
  getAccessToken = (buyerHost?: string): string | undefined => {
    if (buyerHost) {
      return this.tokens.get(normalizeHost(buyerHost));
    }
    return this.tokens.get(DGII_TOKEN_KEY) ?? getLegacyAuthToken();
  };

  /** Gancho que usa `ECF` para reautenticarse una vez cuando venció el token. */
  onUnauthorized = (handler: UnauthorizedHandler | undefined): void => {
    this.unauthorizedHandler = handler;
  };

  private get baseApi() {
    return `/${this.env}`;
  }

  private getResource(endpoint: ENDPOINTS) {
    return `${this.baseApi}/${endpoint}`;
  }

  private getBuyerResource(endpoint: ENDPOINTS_SENDER_RECEIVER) {
    return `/${endpoint}`;
  }

  private tokenFor(auth: AuthTarget): string | undefined {
    if (auth.kind === 'dgii') return this.getAccessToken();
    if (auth.kind === 'buyer') return this.getAccessToken(auth.host);
    return undefined;
  }

  private send = async <T>(request: DgiiRequest): Promise<T> => {
    const { safety, target: auth, body, headers, ...config } = request;

    const attempt = () =>
      withRetry(
        async () => {
          const payload = body?.();
          const token = this.tokenFor(auth);
          const response = await this.client.request<T>({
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
        },
        safety,
        this.retryPolicy,
        ({ attempt: retry, delayMs, error }) =>
          this.logger.warn?.('DGII request failed, retrying', {
            url: config.url,
            retry,
            delayMs,
            error: (error as Error)?.message,
          })
      );

    try {
      return await attempt();
    } catch (err) {
      const error = toDgiiApiError(err);
      // Un 401 quiere decir que la petición se rechazó, así que se puede volver a
      // mandar sin riesgo cuando haya un token nuevo.
      if (
        error.status === 401 &&
        auth.kind !== 'none' &&
        this.unauthorizedHandler
      ) {
        const host = auth.kind === 'buyer' ? auth.host : undefined;
        let renewed = false;
        try {
          renewed = await this.unauthorizedHandler(host);
        } catch (authErr) {
          this.logger.error?.('Re-authentication failed', {
            error: (authErr as Error)?.message,
          });
        }
        if (renewed) {
          this.logger.info?.('Token renewed after 401, retrying request', {
            url: config.url,
          });
          try {
            return await attempt();
          } catch (retryErr) {
            throw toDgiiApiError(retryErr);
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
  getSeedApi = async (buyerHost?: string): Promise<string | undefined> => {
    return this.send<string | undefined>({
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
  getAuthTokenApi = async (
    signedSeed: string,
    buyerHost?: string
  ): Promise<AuthToken | undefined> => {
    return this.send<AuthToken | undefined>({
      method: 'POST',
      url: buyerHost
        ? this.getBuyerResource(ENDPOINTS_SENDER_RECEIVER.VALIDATE_SEED)
        : this.getResource(ENDPOINTS.VALIDATE_SEED),
      baseURL: buyerHost,
      headers: { Accept: 'application/json' },
      body: () => buildXmlMultipart(signedSeed, 'signed.xml'),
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
  sendElectronicDocumentApi = async <T = InvoiceResponse>(
    signedInvoice: string,
    fileName: string,
    buyerHost?: string
  ): Promise<T | undefined> => {
    return this.send<T | undefined>({
      method: 'POST',
      url: buyerHost
        ? this.getBuyerResource(ENDPOINTS_SENDER_RECEIVER.SEND_INVOICE)
        : this.getResource(ENDPOINTS.SEND_INVOICE),
      baseURL: buyerHost,
      body: () => buildXmlMultipart(signedInvoice, fileName),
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
  sendSignedDocumentApi = async <T>(
    signedDocument: string,
    fileName: string,
    opperation: Opperation
  ): Promise<T | undefined> => {
    let endpoint: ENDPOINTS;
    switch (opperation) {
      case Opperation.VOID_DOCUMENT:
        endpoint = ENDPOINTS.VOID;
        break;
      case Opperation.COMMERCIAL_APPROVAL:
        endpoint = ENDPOINTS.COMMERCIAL_APPROVAL;
        break;
      default:
        throw new DgiiApiError('Opperation not found');
    }

    return this.send<T | undefined>({
      method: 'POST',
      url: this.getResource(endpoint),
      body: () => buildXmlMultipart(signedDocument, fileName),
      safety: 'unsafe',
      target: { kind: 'dgii' },
    });
  };

  /**
   * Envía a la DGII el resumen firmado de una factura de consumo
   * @param signedInvoice Resumen (RFCE) firmado en XML
   * @param fileName El nombre debe ser RNC + e-NCF + .xml, por ejemplo “101672919E320000000001.xml”
   */
  sendSummaryApi = async (
    signedInvoice: string,
    fileName: string
  ): Promise<InvoiceSummaryResponse | undefined> => {
    return this.send<InvoiceSummaryResponse | undefined>({
      method: 'POST',
      url: this.getResource(ENDPOINTS.SEND_SUMMARY),
      baseURL: this.urls.fc, // usa el servicio de factura de consumo
      body: () => buildXmlMultipart(signedInvoice, fileName),
      safety: 'unsafe',
      target: { kind: 'dgii' },
    });
  };

  /**
   * Consulta el estado con el trackId que se recibió al enviar un documento
   * @param trackId trackId del envío
   */
  statusTrackIdApi = async (
    trackId: string
  ): Promise<TrackingStatusResponse | undefined> => {
    return this.send<TrackingStatusResponse | undefined>({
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
  inquiryStatusApi = async (
    rncEmisor: string,
    ncfElectronico: string,
    rncComprador?: string,
    codigoSeguridad?: string
  ): Promise<InquiryStatusResponse | undefined> => {
    return this.send<InquiryStatusResponse | undefined>({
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
  getAllTrackingncfApi = async (
    rncEmisor: string,
    encf: string
  ): Promise<SummaryTrackingStatusResponse[] | undefined> => {
    return this.send<SummaryTrackingStatusResponse[] | undefined>({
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
  getCustomerDirectoryApi = async (
    rnc: string
  ): Promise<ServiceDirectoryResponse[] | undefined> => {
    const data = await this.send<
      ServiceDirectoryResponse[] | ServiceDirectoryResponse | undefined | null
    >({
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
  getSummaryInvoiceInquiryApi = async (
    rnc_emisor: string,
    encf: string,
    cod_seguridad_eCF: string
  ): Promise<InquiryInvoiceSummary> => {
    return this.send<InquiryInvoiceSummary>({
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
  dgiiCloudServicesStatusApi = async <
    T = ServiceStatusResponse | MaintenanceResponse | VerificationResponse,
  >(
    statusOperation: StatusOperation,
    apiKey: string
  ): Promise<T | undefined> => {
    let endpoint: ENDPOINTS;
    let params: Record<string, number> = {};
    switch (statusOperation) {
      case StatusOperation.SERVICES_STATUS:
        endpoint = ENDPOINTS.SERVICE_STATUS;
        break;
      case StatusOperation.SERVICE_MAINTENANCE_WINDOW:
        endpoint = ENDPOINTS.SERVICE_MAINTENANCE;
        break;
      case StatusOperation.SERVICE_VERIFICATION: {
        endpoint = ENDPOINTS.SERVICE_VERIFICATION;
        // 1 = PreCertificación, 2 = Producción, 3 = Certificación
        const ambiente: Record<ENVIRONMENT, number> = {
          [ENVIRONMENT.DEV]: 1,
          [ENVIRONMENT.PROD]: 2,
          [ENVIRONMENT.CERT]: 3,
        };
        params = { ambiente: ambiente[this.env] };
        break;
      }
      default:
        throw new DgiiApiError('Opperation not found');
    }

    return this.send<T | undefined>({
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

export default RestApi;
