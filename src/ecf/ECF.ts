import { ENVIRONMENT } from '../networking/restClient';
import RestApi, { RestApiOptions } from '../networking/RestApi';
import { P12ReaderData } from '../P12Reader';
import Signature from '../Signature/Signature';
import { withRetry } from '../networking/retry';
import { silentLogger } from '../networking/logger';
import {
  AuthToken,
  CheckDocumentStatusParams,
  CommercialApprovalResponse,
  DocumentStatusResult,
  InvoiceResponse,
  Opperation,
  ServiceDirectoryResponse,
  SummaryTrackingStatusResponse,
  TrackStatusEnum,
  TrackingStatusResponse,
  VoidNCFResponse,
  WaitForTrackStatusOptions,
} from '../networking/types';
import { isSummaryInvoice, parseMontoTotal } from '../utils/isSummaryInvoice';
import { DgiiApiError } from '../networking/DgiiApiError';

/**
 * Orden para elegir el estado general cuando un e-NCF se envió más de una
 * vez: gana un envío aceptado, y uno pendiente le gana a un rechazo porque
 * la DGII todavía lo puede aceptar.
 */
const TRACK_STATUS_PRIORITY: TrackStatusEnum[] = [
  TrackStatusEnum.ACCEPTED,
  TrackStatusEnum.CONDITIONAL_ACCEPTED,
  TrackStatusEnum.IN_PROCESS,
  TrackStatusEnum.REJECTED,
];

/**
 * `ConsultaTrackIds` responde a un e-NCF desconocido con HTTP 400 y
 * `{ codigo: 0, estado: 'TrackId no encontrado.' }` en vez de una lista vacía.
 */
const isTrackIdNotFound = (err: unknown): boolean => {
  const { status, data } = (err ?? {}) as { status?: number; data?: unknown };
  const estado = (data as { estado?: unknown } | undefined)?.estado;
  return (
    status === 400 &&
    typeof estado === 'string' &&
    /no encontrado/i.test(estado)
  );
};

const pickTrackStatus = (
  entries: SummaryTrackingStatusResponse[]
): SummaryTrackingStatusResponse | undefined => {
  for (const status of TRACK_STATUS_PRIORITY) {
    const match = entries.find((entry) => entry.estado === status);
    if (match) {
      return match;
    }
  }
  return entries[0];
};

const INQUIRY_STATUS_BY_CODE: Record<number, TrackStatusEnum> = {
  0: TrackStatusEnum.NOT_FOUND,
  1: TrackStatusEnum.ACCEPTED,
  2: TrackStatusEnum.REJECTED,
  // Antes faltaban: un resumen aceptado con condiciones o todavía en
  // proceso se reportaba como "codigo no reconocido" y lanzaba un error.
  3: TrackStatusEnum.IN_PROCESS,
  4: TrackStatusEnum.CONDITIONAL_ACCEPTED,
};

/** Los tokens de la DGII duran 1 hora; se usa cuando no se puede leer `expira`. */
const DEFAULT_TOKEN_TTL_MS = 55 * 60 * 1000;

/** `En Proceso` (3) es la única respuesta no final de ConsultaResultado. */
const IN_PROCESS_CODE = 3;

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

interface CachedToken {
  data: AuthToken;
  /** Momento (epoch en ms) a partir del cual no se debe usar el token, si se sabe. */
  expiresAt?: number;
}

/** Lo lanza `waitForTrackStatus` cuando la DGII sigue procesando. */
export class TrackStatusTimeoutError extends Error {
  readonly trackId: string;
  readonly lastResponse?: TrackingStatusResponse;

  constructor(trackId: string, lastResponse?: TrackingStatusResponse) {
    super(
      `DGII did not finish processing trackId ${trackId} in time (last status: ${
        lastResponse?.estado ?? 'unknown'
      })`
    );
    this.name = 'TrackStatusTimeoutError';
    Object.setPrototypeOf(this, TrackStatusTimeoutError.prototype);
    this.trackId = trackId;
    this.lastResponse = lastResponse;
  }
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Los tokens de la DGII duran una hora; nunca se confía en uno guardado por más tiempo. */
const MAX_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * Cuándo se da por vencido el token guardado. `expira` puede venir sin
 * zona horaria (y entonces se lee en la zona del servidor), así que el
 * resultado se limita a una hora desde ahora, y un vencimiento que ya pasó
 * (relojes desfasados) usa la duración por defecto.
 */
const tokenExpiresAt = (expira: unknown, now = Date.now()): number => {
  const parsed =
    typeof expira === 'string' && expira.trim()
      ? Date.parse(expira)
      : Number.NaN;
  if (Number.isNaN(parsed) || parsed <= now) {
    return now + DEFAULT_TOKEN_TTL_MS;
  }
  return Math.min(parsed, now + MAX_TOKEN_TTL_MS);
};

class ECF {
  private readonly _api: RestApi;
  private readonly _p12ReaderData: P12ReaderData;
  private readonly _options: ECFOptions;
  private readonly _tokens = new Map<string, CachedToken>();
  private readonly _pendingAuth = new Map<string, Promise<AuthToken>>();
  private _signature?: Signature;

  /**
   * @param p12ReaderData Llave y certificado leídos con `P12Reader`
   * @param environment Ambiente de la DGII (TesteCF, CerteCF o eCF)
   * @param accessTokenOrOptions Un token de la DGII emitido antes, o `ECFOptions`
   */
  constructor(
    p12ReaderData: P12ReaderData,
    environment: ENVIRONMENT = ENVIRONMENT.DEV,
    accessTokenOrOptions?: string | ECFOptions
  ) {
    this._options =
      typeof accessTokenOrOptions === 'string'
        ? { accessToken: accessTokenOrOptions }
        : (accessTokenOrOptions ?? {});
    this._api = new RestApi(environment, this._options);
    this._p12ReaderData = p12ReaderData;

    // Un token que llega de afuera no tiene vencimiento conocido: se usa
    // hasta que la DGII lo rechace y luego se renueva (si está el certificado).
    if (this._options.accessToken) {
      this._tokens.set(this.tokenKey(), {
        data: { token: this._options.accessToken, expira: '', expedido: '' },
      });
    }

    this._api.onUnauthorized(async (buyerHost) => {
      if (!this.canAuthenticate) return false;
      await this.authenticate(buyerHost, { force: true });
      return true;
    });
  }

  /** El cliente REST de abajo, para servicios que no están envueltos aquí. */
  get api(): RestApi {
    return this._api;
  }

  private get canAuthenticate(): boolean {
    return (
      this._options.autoAuthenticate !== false &&
      !!this._p12ReaderData.key &&
      !!this._p12ReaderData.cert
    );
  }

  private get logger() {
    return this._options.logger ?? silentLogger;
  }

  private tokenKey(buyerHost?: string): string {
    return buyerHost
      ? buyerHost.trim().replace(/\/+$/, '').toLowerCase()
      : '__dgii__';
  }

  private isUsable(cached: CachedToken | undefined): cached is CachedToken {
    if (!cached) return false;
    if (cached.expiresAt === undefined) return true;
    const margin = this._options.tokenRefreshMarginMs ?? 120_000;
    return Date.now() < cached.expiresAt - margin;
  }

  private getSignature(): Signature {
    const { key, cert } = this._p12ReaderData;
    if (!key || !cert) {
      throw new Error('Certificate key and Pem are not defined');
    }
    if (!this._signature) {
      this._signature = new Signature(key, cert);
    }
    return this._signature;
  }

  /** Asegura que haya un token válido de la DGII antes de una llamada autenticada. */
  private ensureDgiiToken = async (): Promise<void> => {
    if (!this.canAuthenticate) return;
    if (this.isUsable(this._tokens.get(this.tokenKey()))) return;
    await this.authenticate();
  };

  /** Token actual de la DGII, o de `buyerHost`, si hay uno guardado y vigente. */
  getToken = (buyerHost?: string): AuthToken | undefined => {
    const cached = this._tokens.get(this.tokenKey(buyerHost));
    return this.isUsable(cached) ? cached.data : undefined;
  };

  /** Olvida el token guardado de la DGII, o de `buyerHost`. */
  clearToken = (buyerHost?: string): void => {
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
  authenticate = async (
    buyerHost?: string,
    options: { force?: boolean } = {}
  ): Promise<AuthToken | undefined> => {
    const key = this.tokenKey(buyerHost);
    const cached = this._tokens.get(key);
    if (
      !options.force &&
      cached?.expiresAt !== undefined &&
      this.isUsable(cached)
    ) {
      return cached.data;
    }

    const pending = this._pendingAuth.get(key);
    if (pending) return pending;

    const request = this.requestToken(buyerHost).finally(() => {
      this._pendingAuth.delete(key);
    });
    this._pendingAuth.set(key, request);
    return request;
  };

  private requestToken = async (buyerHost?: string): Promise<AuthToken> => {
    const signature = this.getSignature();

    // Cada intento empieza con una semilla nueva: una semilla solo se puede
    // validar una vez, así que si se pierde la respuesta de ValidarSemilla se empieza de cero.
    const tokenData = await withRetry(
      async () => {
        const seedXml = await this._api.getSeedApi(buyerHost);
        if (!seedXml) {
          throw new Error('Xml seed is not defined');
        }
        const seedSigned = signature.signXml(seedXml, 'SemillaModel');
        return this._api.getAuthTokenApi(seedSigned, buyerHost);
      },
      'idempotent',
      { retries: 1, baseDelayMs: 300, maxDelayMs: 2000 }
    );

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
  sendElectronicDocument = async <T = InvoiceResponse>(
    signedXml: string,
    fileName: string,
    buyerHost?: string
  ) => {
    if (!buyerHost) await this.ensureDgiiToken();
    return this._api.sendElectronicDocumentApi<T>(
      signedXml,
      fileName,
      buyerHost
    );
  };

  /**
   * Envía el resumen (RFCE) de una factura de consumo menor de RD$250,000
   */
  sendSummary = async (signedXml: string, fileName: string) => {
    await this.ensureDgiiToken();
    return this._api.sendSummaryApi(signedXml, fileName);
  };

  /**
   * Consulta el estado con el trackId que se recibió al enviar un documento
   * @param trackId trackId del envío
   * @returns El estado del envío
   */
  statusTrackId = async (trackId: string) => {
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
  waitForTrackStatus = async (
    trackId: string,
    options: WaitForTrackStatusOptions = {}
  ): Promise<TrackingStatusResponse> => {
    const intervalMs = options.intervalMs ?? 2000;
    const deadline = Date.now() + (options.timeoutMs ?? 60_000);
    let last: TrackingStatusResponse | undefined;

    for (;;) {
      last = await this.statusTrackId(trackId);
      const code = Number(last?.codigo);
      const settled =
        last !== undefined &&
        code !== IN_PROCESS_CODE &&
        code !== 0 &&
        last.estado !== TrackStatusEnum.IN_PROCESS;
      if (settled && last) return last;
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
  inquiryStatus = async (
    rncEmisor: string,
    ncfElectronico: string,
    rncComprador?: string,
    codigoSeguridad?: string
  ) => {
    await this.ensureDgiiToken();
    return this._api.inquiryStatusApi(
      rncEmisor,
      ncfElectronico,
      rncComprador,
      codigoSeguridad
    );
  };

  /**
   * Todos los envíos (trackIds) de un e-NCF
   */
  trackStatuses = async (rncEmisor: string, encf: string) => {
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
  checkDocumentStatus = async (
    params: CheckDocumentStatusParams
  ): Promise<DocumentStatusResult> => {
    const { encf, codigoSeguridad } = params;
    // Un total inservible ('', 'N/A', ...) cuenta como desconocido, así más
    // abajo se llega igual a ConsultaEstado en vez de confiar en una ruta mala.
    const total = parseMontoTotal(params.montoTotal);
    const knowsTotal = total !== undefined;

    if (knowsTotal && isSummaryInvoice(encf, total)) {
      if (!codigoSeguridad) {
        throw new Error(
          `codigoSeguridad is required to check the RFCE summary ${encf} (e-CF 32 < RD$250,000)`
        );
      }
      return this.checkSummaryStatus(params);
    }

    const byTrackIds = await this.checkTrackIdsStatus(params);
    const canBeSummary = !knowsTotal && /^E32/i.test(encf) && !!codigoSeguridad;

    if (byTrackIds.status !== TrackStatusEnum.NOT_FOUND || !canBeSummary) {
      return byTrackIds;
    }

    return this.checkSummaryStatus(params);
  };

  /** `checkDocumentStatus` por ConsultaTrackIds (RNC emisor + e-NCF). */
  private checkTrackIdsStatus = async ({
    rncEmisor,
    encf,
  }: CheckDocumentStatusParams): Promise<DocumentStatusResult> => {
    try {
      await this.ensureDgiiToken();
      const trackIds =
        (await this._api.getAllTrackingncfApi(rncEmisor, encf)) ?? [];
      const decisive = pickTrackStatus(trackIds);

      if (decisive) {
        return {
          status: decisive.estado as TrackStatusEnum,
          trackId: decisive.trackId,
          source: 'ConsultaTrackIds',
          trackIds,
        };
      }
    } catch (err) {
      if (!isTrackIdNotFound(err)) {
        throw err;
      }
    }

    return {
      status: TrackStatusEnum.NOT_FOUND,
      source: 'ConsultaTrackIds',
      trackIds: [],
    };
  };

  /** `checkDocumentStatus` por ConsultaEstado, para resúmenes RFCE. */
  private checkSummaryStatus = async ({
    rncEmisor,
    encf,
    rncComprador,
    codigoSeguridad,
  }: CheckDocumentStatusParams): Promise<DocumentStatusResult> => {
    await this.ensureDgiiToken();
    const inquiry = await this._api.inquiryStatusApi(
      rncEmisor,
      encf,
      rncComprador,
      codigoSeguridad
    );

    // Solo el código 0 significa "No encontrado". Un cuerpo vacío o inesperado no
    // debe leerse como "no encontrado", porque quien llama lo toma como permiso para reenviar.
    const codigo: unknown = inquiry?.codigo;
    const hasCodigo =
      typeof codigo === 'number' ||
      (typeof codigo === 'string' && codigo.trim() !== '');
    const status = hasCodigo
      ? INQUIRY_STATUS_BY_CODE[Number(codigo)]
      : undefined;
    if (!status) {
      throw new DgiiApiError(
        `ConsultaEstado returned an unrecognized codigo for ${encf}`,
        { data: inquiry }
      );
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
  getCustomerDirectory = async (
    rnc: string
  ): Promise<ServiceDirectoryResponse[] | undefined> => {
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

  getSummaryInvoiceInquiry = async (
    rnc_emisor: string,
    encf: string,
    cod_seguridad_eCF: string
  ) => {
    await this.ensureDgiiToken();
    const response = await this._api.getSummaryInvoiceInquiryApi(
      rnc_emisor,
      encf,
      cod_seguridad_eCF
    );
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
  sendCommercialApproval = async (signedXml: string, fileName: string) => {
    await this.ensureDgiiToken();
    const response =
      await this._api.sendSignedDocumentApi<CommercialApprovalResponse>(
        signedXml,
        fileName,
        Opperation.COMMERCIAL_APPROVAL
      );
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
  voidENCF = async (signedXml: string, fileName: string) => {
    await this.ensureDgiiToken();
    const response = await this._api.sendSignedDocumentApi<VoidNCFResponse>(
      signedXml,
      fileName,
      Opperation.VOID_DOCUMENT
    );
    return response;
  };
}

export default ECF;
