export declare enum Opperation {
    VOID_DOCUMENT = 0,
    COMMERCIAL_APPROVAL = 1
}
/** Alias bien escrito de `Opperation`. */
export declare const Operation: typeof Opperation;
export type Operation = Opperation;
export interface Mensaje {
    valor: string;
    codigo: number;
}
/**
 * Código del resultado de un envío (Consulta Resultado, Descripción Técnica
 * de Facturación Electrónica v1.6 de la DGII, pág. 19 y 20):
 *
 * - 0 No encontrado: el trackId no existe o el envío no se ha procesado.
 * - 1 Aceptado.
 * - 2 Rechazado: `mensajes` trae los motivos.
 * - 3 En Proceso: la DGII todavía lo valida. La Norma General 01-2020,
 *   art. 3, literal b, iv, le da 24 horas para comunicar el resultado.
 * - 4 Aceptado Condicional: se aceptó con observaciones que no ameritan
 *   rechazo; hay 15 días hábiles para subsanarlas (ver `revisarPlazosDGII`).
 */
export type TrackStatusCode = 0 | 1 | 2 | 3 | 4;
export interface TrackingStatusResponse {
    trackId: string;
    codigo: TrackStatusCode;
    estado: TrackStatusEnum;
    rnc: string;
    encf: string;
    /**
     * `true` si el e-NCF quedó consumido y no se puede volver a usar; `false`
     * si el envío se rechazó antes de consumirlo (por ejemplo, por un error de
     * firma o de estructura) y se puede reenviar con el mismo e-NCF.
     * Descripción Técnica de Facturación Electrónica v1.6, Consulta Resultado.
     */
    secuenciaUtilizada: boolean;
    fechaRecepcion: string;
    mensajes?: Mensaje[];
}
/**
 * Códigos de ConsultaEstado. Antes solo admitía 0, 1 y 2, pero la DGII
 * también responde `En Proceso` (3) y `Aceptado Condicional` (4).
 */
export type StatusCode = 0 | 1 | 2 | 3 | 4;
export type Status = 'No encontrado' | 'Aceptado' | 'Rechazado' | 'En Proceso' | 'Aceptado Condicional';
export interface InquiryStatusResponse {
    codigo: StatusCode;
    estado: Status;
    rncEmisor?: string;
    ncfElectronico?: string;
    montoTotal?: number;
    totalITBIS?: number;
    fechaEmision?: string;
    fechaFirma?: string;
    rncComprador?: string;
    codigoSeguridad?: string;
    idExtranjero?: string;
}
export interface SummaryTrackingStatusResponse {
    trackId: string;
    estado: string;
    fechaRecepcion: string;
}
export interface AuthToken {
    token: string;
    /** Fecha de vencimiento que manda la DGII (el token dura 1 hora). */
    expira: string;
    expedido: string;
}
/** Opciones de `ECF.waitForTrackStatus`. */
export interface WaitForTrackStatusOptions {
    /** Tiempo entre consultas, en ms. Por defecto 2 000. */
    intervalMs?: number;
    /** Se rinde después de estos ms. Por defecto 60 000. */
    timeoutMs?: number;
}
export interface InvoiceResponse {
    trackId?: string;
    error?: string;
    mensajes?: Mensaje[];
}
export interface InvoiceSummaryResponse {
    codigo: number;
    estado: 'Aceptado' | 'Rechazado' | 'Aceptado Condicional';
    mensajes?: Mensaje[];
    encf: string;
    secuenciaUtilizada: boolean;
}
export declare enum TrackStatusEnum {
    NOT_FOUND = "No encontrado",
    ACCEPTED = "Aceptado",
    REJECTED = "Rechazado",
    IN_PROCESS = "En Proceso",
    CONDITIONAL_ACCEPTED = "Aceptado Condicional"
}
/** Parámetros de `ECF.checkDocumentStatus`. */
export interface CheckDocumentStatusParams {
    /** RNC del emisor que envió el documento. */
    rncEmisor: string;
    /** e-NCF, por ejemplo `E310000000001`. */
    encf: string;
    /**
     * RNC del comprador. Solo se usa con un resumen RFCE (e-CF 32 < RD$250,000),
     * donde la DGII lo pide junto con `codigoSeguridad`.
     */
    rncComprador?: string;
    /**
     * Código de seguridad (`CodigoSeguridadeCF`) enviado en el resumen RFCE. Hace
     * falta para encontrar un e-CF 32 < RD$250,000: los resúmenes nunca tienen
     * trackId, así que sin él un resumen aceptado sale como `No encontrado`.
     */
    codigoSeguridad?: string;
    /**
     * Total de la factura (`Totales.MontoTotal`). Opcional; si se pasa, solo se
     * pregunta al servicio que puede responder: ConsultaEstado para un resumen
     * RFCE (ver `isSummaryInvoice`) y ConsultaTrackIds para todo lo demás. Un
     * valor en blanco o que no es número cuenta como no pasado.
     */
    montoTotal?: number | string;
}
/** Servicio de la DGII que respondió `ECF.checkDocumentStatus`. */
export type DocumentStatusSource = 'ConsultaTrackIds' | 'ConsultaEstado';
/** Resultado de `ECF.checkDocumentStatus`. */
export interface DocumentStatusResult {
    /**
     * Estado general del e-NCF. Si se envió más de una vez, un envío aceptado
     * gana sobre los reenvíos rechazados que vinieron después.
     * `No encontrado` quiere decir que la DGII no tiene registro del documento,
     * con una excepción: un resumen RFCE (e-CF 32 < RD$250,000) consultado sin su
     * `codigoSeguridad` exacto sale como `No encontrado` aunque la DGII lo haya
     * aceptado, así que ese resultado no prueba que se pueda reenviar sin riesgo.
     */
    status: TrackStatusEnum;
    /** trackId del envío que decidió `status`, cuando lo hay. */
    trackId?: string;
    /** Servicio que respondió. */
    source: DocumentStatusSource;
    /** Todos los envíos que la DGII tiene del e-NCF (ConsultaTrackIds). */
    trackIds?: SummaryTrackingStatusResponse[];
    /** Respuesta de ConsultaEstado, cuando se consultó el resumen RFCE. */
    inquiry?: InquiryStatusResponse;
}
export declare enum CustomTrackStatusEnum {
    IN_QUEUE = "En Cola",
    SENT_TO_DGII = "Enviado a la DGII",
    ERROR = "Error"
}
export type ExtendedTrackStatusEnum = TrackStatusEnum | CustomTrackStatusEnum;
export interface ServiceDirectoryResponse {
    nombre: string;
    rnc: string;
    urlRecepcion: string;
    urlAceptacion: string;
    urlOpcional: string;
}
export interface InquiryInvoiceSummary {
    rnc: string;
    encf: string;
    secuenciaUtilizada: boolean;
    codigo: StatusCode;
    estado: Status;
    mensajes?: Mensaje[];
}
export interface CommercialApprovalResponse {
    codigo: '01' | '02';
    estado: 'Aprobación Comercial Aprobada.' | 'Aprobacion Comercial Rechazada.';
    mensaje: string[];
}
export interface VoidNCFResponse {
    rnc: string;
    codigo: string;
    nombre: string;
    mensajes: string[];
}
export type ServicesStatusName = 'Autenticación' | 'Recepción' | 'Consulta Resultado' | 'Consulta Estado' | 'Consulta Directorio' | 'Consulta TrackIds' | 'Aprobación Comercial' | 'Anulación Rangos' | 'Recepción FC';
export type ServiceStatusResponse = ServiceStatus[];
export interface ServiceStatus {
    servicio: ServicesStatusName;
    estatus: 'Disponible' | 'No Disponible';
    ambiente: string;
}
export interface MaintenanceResponse {
    ventanaMantenimientos: MaintenanceWindow[];
}
export interface MaintenanceWindow {
    ambiente: string;
    horaInicio: string;
    horaFin: string;
    dias: string[];
}
export interface VerificationResponse {
    estado: 'Disponible' | 'No Disponible';
}
export declare enum StatusOperation {
    SERVICES_STATUS = 0,
    SERVICE_MAINTENANCE_WINDOW = 1,
    SERVICE_VERIFICATION = 2
}
