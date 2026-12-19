import { createHash } from 'crypto';
import type ECF from '../ecf';
import { DgiiApiError } from '../networking/DgiiApiError';
import { TrackStatusEnum } from '../networking/types';
import type { Mensaje } from '../networking/types';
import { crearLectorXml } from '../utils/lectorXml';
import { convertECF32ToRFCE } from '../utils/convertECF32ToRFCE';
import { isSummaryInvoice } from '../utils/isSummaryInvoice';
import { nombreArchivoECF } from '../validation/encf';
import { validarECFAntesDeEnviar } from '../validation/preEnvio';
import { AlmacenMemoria } from './AlmacenMemoria';
import { leerFechaHoraFirma, marcasDePlazo } from './plazos';
import { AlmacenCola, ESTADOS_FINALES, EstadoCola, ItemCola } from './tipos';

/** Lo que la cola necesita de `ECF`. Así puedes pasar un doble en pruebas. */
export type ClienteDGIICola = Pick<
  ECF,
  | 'sendElectronicDocument'
  | 'sendSummary'
  | 'statusTrackId'
  | 'checkDocumentStatus'
>;

/** Lo que la cola necesita para firmar el resumen RFCE. `Signature` ya lo cumple. */
export interface FirmanteRFCE {
  signXml(xml: string, raiz?: string): string;
}

export interface OpcionesColaEnvios {
  /** Dónde se guardan los documentos. Por defecto, en memoria. */
  almacen?: AlmacenCola;
  /** Para firmar los resúmenes RFCE de los e-CF 32 menores de RD$250,000. */
  firmante?: FirmanteRFCE;
  /** Envíos máximos de un mismo e-CF antes de marcarlo `fallido`. Por defecto 8. */
  maxIntentos?: number;
  /** Primera espera entre reintentos, en ms. Se duplica en cada intento. Por defecto 5 000. */
  esperaInicialMs?: number;
  /** Tope de la espera entre reintentos y consultas, en ms. Por defecto 10 minutos. */
  esperaMaximaMs?: number;
  /** Espera entre consultas de resultado, en ms. Crece hasta `esperaMaximaMs`. Por defecto 3 000. */
  intervaloConsultaMs?: number;
  /**
   * Si un item lleva más que esto en `enviando`, se asume que el proceso que
   * lo enviaba se cayó, y se consulta a la DGII antes de reenviar. Por defecto 5 minutos.
   */
  vencimientoEnvioMs?: number;
  /** Documentos que se procesan al mismo tiempo en una pasada. Por defecto 4. */
  concurrencia?: number;
  /** Cada cuánto corre `procesar()` con `iniciar()`, en ms. Por defecto 2 000. */
  intervaloMs?: number;
  /** Reloj. Por defecto `Date.now`; cámbialo en pruebas. */
  ahora?: () => number;
  /** Se llama cada vez que un documento cambia de estado. */
  alCambiarEstado?: (item: ItemCola, anterior: EstadoCola | undefined) => void;
  /** Se llama si `procesar()` falla en una pasada automática. */
  alError?: (error: unknown) => void;
  /**
   * Feriados (`YYYY-MM-DD`) que no cuentan en los 15 días hábiles para
   * subsanar un Aceptado Condicional. Sábados y domingos ya se saltan.
   */
  feriados?: readonly string[];
}

export interface OpcionesEncolar {
  /** Datos tuyos que viajan con el documento. No pongas secretos. */
  datos?: Record<string, unknown>;
  /** Saltar `validarECFAntesDeEnviar`. Por defecto se valida y un error impide encolar. */
  sinValidar?: boolean;
}

/** Lo lanza `encolar` cuando el e-NCF ya está en la cola con otro XML. */
export class ENCFDuplicadoError extends Error {
  constructor(readonly item: ItemCola) {
    super(
      `El e-NCF ${item.encf} del emisor ${item.rncEmisor} ya está en la cola con otro XML (estado: ${item.estado}). ` +
        'Un e-NCF se envía una sola vez: usa una secuencia nueva.'
    );
    this.name = 'ENCFDuplicadoError';
    Object.setPrototypeOf(this, ENCFDuplicadoError.prototype);
  }
}

/** Resumen de una pasada de `procesar()`. */
export interface ResultadoPasada {
  revisados: number;
  enviados: number;
  consultados: number;
  finalizados: number;
}

const huella = (xml: string) =>
  createHash('sha256').update(xml, 'utf8').digest('hex');

const ESTADO_POR_DGII: Partial<Record<string, EstadoCola>> = {
  [TrackStatusEnum.ACCEPTED]: 'aceptado',
  [TrackStatusEnum.CONDITIONAL_ACCEPTED]: 'aceptadoCondicional',
  [TrackStatusEnum.REJECTED]: 'rechazado',
};

const ESTADO_POR_CODIGO: Record<number, EstadoCola | undefined> = {
  1: 'aceptado',
  2: 'rechazado',
  4: 'aceptadoCondicional',
};

/**
 * ¿Un error de envío deja la duda de si la DGII recibió el documento? Sí,
 * salvo que la DGII haya contestado con un 4xx que no sea 408 ni 429: en ese
 * caso dijo que no.
 */
const esIncierto = (err: unknown): boolean => {
  const status = err instanceof DgiiApiError ? err.status : undefined;
  if (status === undefined) return true;
  return !(status >= 400 && status < 500 && status !== 408 && status !== 429);
};

const textoError = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

/**
 * Cola de envíos a la DGII con reintentos, que nunca manda dos veces el mismo
 * e-CF.
 *
 * - **Idempotencia por e-NCF.** La llave es RNC emisor + e-NCF. Encolar el
 *   mismo XML dos veces devuelve el mismo item; encolar otro XML con un e-NCF
 *   que ya está lanza `ENCFDuplicadoError`.
 * - **Sin duplicados por respuestas perdidas.** Si un envío se corta sin
 *   respuesta, o el proceso se cae a mitad, antes de reenviar se pregunta a
 *   la DGII (`checkDocumentStatus`) si ya lo tiene.
 * - **Reintentos con espera exponencial**, hasta `maxIntentos`.
 * - **Consulta del resultado** por trackId hasta que la DGII decida.
 * - **Almacén intercambiable**: memoria, archivo JSON o tu base de datos.
 *
 * @example
 * const cola = new ColaEnvios(ecf, {
 *   almacen: new AlmacenArchivo('./datos/cola-ecf.json'),
 *   firmante: new Signature(key, cert),
 *   alCambiarEstado: (item) => console.log(item.encf, item.estado),
 * });
 * await cola.encolar(xmlFirmado);
 * cola.iniciar();
 */
export class ColaEnvios {
  private readonly almacen: AlmacenCola;
  private readonly op: Required<
    Omit<
      OpcionesColaEnvios,
      'almacen' | 'firmante' | 'alCambiarEstado' | 'alError' | 'feriados'
    >
  >;
  private pasada?: Promise<ResultadoPasada>;
  private temporizador?: NodeJS.Timeout;

  constructor(
    private readonly dgii: ClienteDGIICola,
    private readonly opciones: OpcionesColaEnvios = {}
  ) {
    this.almacen = opciones.almacen ?? new AlmacenMemoria();
    this.op = {
      maxIntentos: opciones.maxIntentos ?? 8,
      esperaInicialMs: opciones.esperaInicialMs ?? 5_000,
      esperaMaximaMs: opciones.esperaMaximaMs ?? 10 * 60_000,
      intervaloConsultaMs: opciones.intervaloConsultaMs ?? 3_000,
      vencimientoEnvioMs: opciones.vencimientoEnvioMs ?? 5 * 60_000,
      concurrencia: Math.max(1, opciones.concurrencia ?? 4),
      intervaloMs: opciones.intervaloMs ?? 2_000,
      ahora: opciones.ahora ?? Date.now,
    };
    if (this.op.maxIntentos < 1)
      throw new Error('maxIntentos tiene que ser 1 o más');
  }

  /**
   * Mete un e-CF firmado en la cola. No envía nada: eso lo hace `procesar()`.
   *
   * @returns El item guardado (el que ya estaba, si es el mismo XML)
   * @throws ENCFDuplicadoError si el e-NCF ya está con otro XML
   * @throws Error si el XML no pasa `validarECFAntesDeEnviar`, o si es un
   *   e-CF 32 menor de RD$250,000 y no hay `firmante` para el RFCE
   */
  async encolar(
    xmlFirmado: string,
    opciones: OpcionesEncolar = {}
  ): Promise<ItemCola> {
    const lector = crearLectorXml(xmlFirmado);
    if (lector.raiz !== 'ECF') {
      throw new Error('La cola recibe el e-CF completo y firmado (<ECF>)');
    }
    const rncEmisor = lector.texto('Encabezado/Emisor/RNCEmisor') ?? '';
    const encf = lector.texto('Encabezado/IdDoc/eNCF') ?? '';
    const tipo = Number(lector.texto('Encabezado/IdDoc/TipoeCF'));
    const montoTotal = Number(lector.texto('Encabezado/Totales/MontoTotal'));
    if (!rncEmisor || !encf || !Number.isFinite(montoTotal)) {
      throw new Error('Al e-CF le falta RNCEmisor, eNCF o MontoTotal');
    }
    if (!lector.texto('Signature/SignatureValue')) {
      throw new Error(`El e-CF ${encf} no está firmado`);
    }
    const id = `${rncEmisor}-${encf}`;
    const suHuella = huella(xmlFirmado);

    // Si ya está, no hace falta validar ni firmar de nuevo.
    const existente = await this.almacen.obtener(id);
    if (existente) return this.mismoODuplicado(existente, suHuella);

    if (!opciones.sinValidar) {
      const { errores } = validarECFAntesDeEnviar(xmlFirmado, {
        requiereFirma: true,
      });
      if (errores.length) {
        throw new Error(
          `El e-CF ${encf} no pasa la validación: ` +
            errores.map((e) => `${e.campo}: ${e.mensaje}`).join('; ')
        );
      }
    }

    const destino = isSummaryInvoice(encf, montoTotal) ? 'RFCE' : 'ECF';
    let rfce: string | undefined;
    let codigoSeguridad: string | undefined;
    if (destino === 'RFCE') {
      if (!this.opciones.firmante) {
        throw new Error(
          `El e-CF ${encf} es una factura de consumo menor de RD$250,000: se envía como resumen RFCE ` +
            'y la cola necesita la opción `firmante` para firmarlo'
        );
      }
      const resumen = convertECF32ToRFCE(xmlFirmado);
      rfce = this.opciones.firmante.signXml(resumen.xml, 'RFCE');
      codigoSeguridad = resumen.securityCode;
    }

    const ahora = this.op.ahora();
    const item: ItemCola = {
      id,
      rncEmisor,
      encf,
      tipo,
      montoTotal,
      destino,
      xml: xmlFirmado,
      rfce,
      codigoSeguridad,
      rncComprador: lector.texto('Encabezado/Comprador/RNCComprador'),
      firmadoEn: leerFechaHoraFirma(lector.texto('FechaHoraFirma')),
      huella: suHuella,
      nombreArchivo: nombreArchivoECF(rncEmisor, encf),
      estado: 'pendiente',
      intentos: 0,
      consultas: 0,
      proximoIntento: ahora,
      envioIncierto: false,
      creado: ahora,
      actualizado: ahora,
      version: 1,
      datos: opciones.datos,
    };
    const { creado, item: guardado } =
      await this.almacen.agregarSiNoExiste(item);
    if (!creado) return this.mismoODuplicado(guardado, suHuella);
    this.avisar(guardado, undefined);
    return guardado;
  }

  /** Un documento por su e-NCF. */
  obtener(rncEmisor: string, encf: string): Promise<ItemCola | undefined> {
    return this.almacen.obtener(`${rncEmisor}-${encf}`);
  }

  /** Documentos en esos estados (todos si no se pasa ninguno). */
  listar(estados?: readonly EstadoCola[]): Promise<ItemCola[]> {
    return this.almacen.listar(estados);
  }

  /**
   * Vuelve a poner en `pendiente` un documento `fallido` para darle otra
   * tanda de intentos. Antes de reenviar se consulta a la DGII, como siempre
   * que hubo dudas.
   */
  async reintentar(rncEmisor: string, encf: string): Promise<ItemCola> {
    const item = await this.obtener(rncEmisor, encf);
    if (!item) throw new Error(`El e-NCF ${encf} no está en la cola`);
    if (item.estado !== 'fallido') {
      throw new Error(
        `Solo se reintenta un documento fallido; ${encf} está ${item.estado}`
      );
    }
    const nuevo = await this.cambiar(item, {
      estado: 'pendiente',
      intentos: 0,
      envioIncierto: true,
      proximoIntento: this.op.ahora(),
    });
    if (!nuevo)
      throw new Error(
        `Otro proceso cambió ${encf} al mismo tiempo; vuelve a intentarlo`
      );
    return nuevo;
  }

  /**
   * Una pasada: envía lo pendiente que ya toca y consulta lo que espera
   * resultado. Si ya hay una pasada corriendo, devuelve esa misma.
   */
  procesar(): Promise<ResultadoPasada> {
    this.pasada ??= this.unaPasada().finally(() => {
      this.pasada = undefined;
    });
    return this.pasada;
  }

  /** Corre `procesar()` cada `intervaloMs` hasta `detener()`. */
  iniciar(): void {
    if (this.temporizador) return;
    const vuelta = () => {
      this.procesar()
        .catch((err) => this.opciones.alError?.(err))
        .finally(() => {
          if (this.temporizador)
            this.temporizador = setTimeout(vuelta, this.op.intervaloMs);
        });
    };
    this.temporizador = setTimeout(vuelta, 0);
  }

  /** Para las pasadas automáticas y espera la que esté corriendo. */
  async detener(): Promise<void> {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = undefined;
    await this.pasada?.catch(() => undefined);
  }

  /**
   * Saca un documento de la cola. Solo se permite en estados finales, para
   * no perder la pista de algo que la DGII pudo haber recibido.
   */
  async eliminar(rncEmisor: string, encf: string): Promise<void> {
    const item = await this.obtener(rncEmisor, encf);
    if (!item) return;
    if (!ESTADOS_FINALES.includes(item.estado)) {
      throw new Error(`No se elimina ${encf} mientras está ${item.estado}`);
    }
    await this.almacen.eliminar(item.id);
  }

  // -------------------------------------------------------------------------

  private mismoODuplicado(item: ItemCola, suHuella: string): ItemCola {
    if (item.huella === suHuella) return item;
    throw new ENCFDuplicadoError(item);
  }

  private avisar(item: ItemCola, anterior: EstadoCola | undefined) {
    if (item.estado === anterior) return;
    try {
      this.opciones.alCambiarEstado?.(item, anterior);
    } catch {
      // Un error en tu callback no debe trabar la cola.
    }
  }

  /** Guarda cambios con control de versión. `undefined` si otro proceso se adelantó. */
  private async cambiar(
    item: ItemCola,
    cambios: Partial<ItemCola>
  ): Promise<ItemCola | undefined> {
    const ahora = this.op.ahora();
    const nuevo: ItemCola = {
      ...item,
      ...cambios,
      ...marcasDePlazo(item, cambios, ahora, this.opciones.feriados),
      version: item.version + 1,
      actualizado: ahora,
    };
    if (!(await this.almacen.actualizar(nuevo, item.version))) return undefined;
    this.avisar(nuevo, item.estado);
    return nuevo;
  }

  private espera(intento: number, base: number): number {
    const ms = base * 2 ** Math.max(0, intento - 1);
    return Math.min(ms, this.op.esperaMaximaMs);
  }

  private async unaPasada(): Promise<ResultadoPasada> {
    const ahora = this.op.ahora();
    const resultado: ResultadoPasada = {
      revisados: 0,
      enviados: 0,
      consultados: 0,
      finalizados: 0,
    };
    const items = await this.almacen.listar([
      'pendiente',
      'enviando',
      'esperandoResultado',
    ]);
    const tocan = items
      .filter((i) =>
        i.estado === 'enviando'
          ? ahora - (i.enviandoDesde ?? 0) >= this.op.vencimientoEnvioMs
          : i.proximoIntento <= ahora
      )
      .sort((a, b) => a.proximoIntento - b.proximoIntento);

    let siguiente = 0;
    const trabajador = async () => {
      while (siguiente < tocan.length) {
        const item = tocan[siguiente++];
        resultado.revisados += 1;
        const final = await this.procesarItem(item, resultado);
        if (final && ESTADOS_FINALES.includes(final.estado))
          resultado.finalizados += 1;
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(this.op.concurrencia, tocan.length) },
        trabajador
      )
    );
    return resultado;
  }

  private async procesarItem(
    item: ItemCola,
    resultado: ResultadoPasada
  ): Promise<ItemCola | undefined> {
    // Un envío que quedó colgado: el proceso se cayó o se cortó a mitad.
    if (item.estado === 'enviando') {
      const recuperado = await this.cambiar(item, {
        estado: 'pendiente',
        envioIncierto: true,
        enviandoDesde: undefined,
        ultimoError:
          'El envío quedó a medias; se consulta a la DGII antes de reenviar',
      });
      if (!recuperado) return undefined;
      item = recuperado;
    }
    if (item.estado === 'esperandoResultado') {
      resultado.consultados += 1;
      return this.consultarResultado(item);
    }
    return this.enviar(item, resultado);
  }

  private async enviar(
    item: ItemCola,
    resultado: ResultadoPasada
  ): Promise<ItemCola | undefined> {
    // Antes de reenviar algo que pudo haber llegado, se pregunta a la DGII.
    if (item.envioIncierto) {
      let estado;
      try {
        estado = await this.dgii.checkDocumentStatus({
          rncEmisor: item.rncEmisor,
          encf: item.encf,
          montoTotal: item.montoTotal,
          codigoSeguridad: item.codigoSeguridad,
          rncComprador: item.rncComprador,
        });
      } catch (err) {
        // Sin poder consultar no se reenvía: se deja para la próxima.
        return this.cambiar(item, {
          ultimoError: `No se pudo consultar a la DGII antes de reenviar: ${textoError(err)}`,
          proximoIntento:
            this.op.ahora() +
            this.espera(item.intentos || 1, this.op.esperaInicialMs),
        });
      }
      if (estado.status === TrackStatusEnum.IN_PROCESS && estado.trackId) {
        return this.cambiar(item, {
          estado: 'esperandoResultado',
          trackId: estado.trackId,
          envioIncierto: false,
          proximoIntento: this.op.ahora(),
        });
      }
      const final = ESTADO_POR_DGII[estado.status];
      if (final) {
        const mensajes =
          estado.inquiry && 'mensajes' in estado.inquiry
            ? ((estado.inquiry as { mensajes?: Mensaje[] }).mensajes ??
              item.mensajes)
            : item.mensajes;
        return this.cambiar(item, {
          estado: final,
          trackId: estado.trackId ?? item.trackId,
          envioIncierto: false,
          mensajes,
        });
      }
      // No encontrado: se puede enviar.
    }

    const reclamado = await this.cambiar(item, {
      estado: 'enviando',
      enviandoDesde: this.op.ahora(),
      intentos: item.intentos + 1,
    });
    if (!reclamado) return undefined;
    resultado.enviados += 1;

    try {
      if (reclamado.destino === 'RFCE') {
        const r = await this.dgii.sendSummary(
          reclamado.rfce!,
          reclamado.nombreArchivo
        );
        const estado = ESTADO_POR_CODIGO[Number(r?.codigo)];
        if (!estado)
          throw new Error(
            `Respuesta inesperada de recepción FC: ${JSON.stringify(r?.estado)}`
          );
        return this.cambiar(reclamado, {
          estado,
          enviandoDesde: undefined,
          envioIncierto: false,
          mensajes: r?.mensajes,
          ultimoError: undefined,
        });
      }
      const r = await this.dgii.sendElectronicDocument(
        reclamado.xml,
        reclamado.nombreArchivo
      );
      if (!r?.trackId) {
        throw new Error(
          r?.error
            ? `La DGII no dio trackId: ${r.error}`
            : 'La DGII no dio trackId'
        );
      }
      return this.cambiar(reclamado, {
        estado: 'esperandoResultado',
        trackId: r.trackId,
        enviandoDesde: undefined,
        envioIncierto: false,
        consultas: 0,
        proximoIntento: this.op.ahora() + this.op.intervaloConsultaMs,
        ultimoError: undefined,
      });
    } catch (err) {
      const incierto = esIncierto(err);
      if (!incierto) {
        // La DGII contestó que no (4xx): reenviar lo mismo no lo va a arreglar.
        return this.cambiar(reclamado, {
          estado: 'rechazado',
          enviandoDesde: undefined,
          envioIncierto: false,
          mensajes: err instanceof DgiiApiError ? err.mensajes : undefined,
          ultimoError: textoError(err),
        });
      }
      const agotado = reclamado.intentos >= this.op.maxIntentos;
      return this.cambiar(reclamado, {
        estado: agotado ? 'fallido' : 'pendiente',
        enviandoDesde: undefined,
        envioIncierto: true,
        ultimoError: textoError(err),
        proximoIntento:
          this.op.ahora() +
          this.espera(reclamado.intentos, this.op.esperaInicialMs),
      });
    }
  }

  private async consultarResultado(
    item: ItemCola
  ): Promise<ItemCola | undefined> {
    const consultas = item.consultas + 1;
    const siguiente = () =>
      this.op.ahora() + this.espera(consultas, this.op.intervaloConsultaMs);
    let r;
    try {
      r = await this.dgii.statusTrackId(item.trackId!);
    } catch (err) {
      return this.cambiar(item, {
        consultas,
        ultimoError: `No se pudo consultar el resultado: ${textoError(err)}`,
        proximoIntento: siguiente(),
      });
    }
    const estado = ESTADO_POR_CODIGO[Number(r?.codigo)];
    if (!estado) {
      // 3 (En Proceso) o 0 (todavía no registrado): se vuelve a consultar.
      return this.cambiar(item, { consultas, proximoIntento: siguiente() });
    }
    return this.cambiar(item, {
      estado,
      consultas,
      mensajes: r?.mensajes,
      ultimoError: undefined,
    });
  }
}

export default ColaEnvios;
