import http from 'http';
import { AddressInfo } from 'net';
import { randomBytes, randomUUID } from 'crypto';
import busboy from 'busboy';
import { crearLectorXml } from '../utils/lectorXml';
import { validateXMLCertificate } from '../utils/validateXMLCertificate';
import { getCodeSixDigitfromSignature } from '../utils/getCodeSixDigitfromSignature';
import { isSummaryInvoice } from '../utils/isSummaryInvoice';
import { validarECFAntesDeEnviar } from '../validation/preEnvio';
import type { UrlsBaseDGII } from '../networking/RestApi';
import type { Mensaje, TrackStatusCode } from '../networking/types';

/**
 * Falla que la DGII simulada mete en las próximas peticiones.
 *
 * - `caida`: responde HTTP 503, como cuando la DGII está fuera de servicio.
 * - `error500`: responde HTTP 500.
 * - `lenta`: espera `demoraMs` antes de atender (sirve para probar timeouts).
 * - `cortarConexion`: cierra la conexión sin responder y sin procesar nada.
 * - `perderRespuesta`: procesa la petición (el documento queda recibido) y
 *   luego cierra la conexión sin responder. Es el caso peligroso: el emisor no
 *   sabe si la DGII lo recibió.
 * - `tokenVencido`: responde 401 aunque el token sea bueno.
 */
export type TipoFallaSimulada =
  | 'caida'
  | 'error500'
  | 'lenta'
  | 'cortarConexion'
  | 'perderRespuesta'
  | 'tokenVencido';

export interface FallaSimulada {
  tipo: TipoFallaSimulada;
  /** Solo afecta las rutas que contienen este texto (sin importar mayúsculas). Por defecto, todas. */
  ruta?: string;
  /** Cuántas peticiones afecta. Por defecto 1. */
  veces?: number;
  /** Para `lenta`: milisegundos de espera. Por defecto 2 000. */
  demoraMs?: number;
}

/** Resultado que la DGII simulada le da a un documento. */
export interface ResultadoSimulado {
  /** 1 Aceptado, 2 Rechazado, 4 Aceptado Condicional. */
  codigo: 1 | 2 | 4;
  mensajes?: Mensaje[];
}

/** Documento que recibió la DGII simulada. */
export interface DocumentoSimulado {
  trackId?: string;
  servicio: 'recepcion' | 'recepcionfc' | 'aprobacioncomercial' | 'anulacion';
  rncEmisor: string;
  encf: string;
  tipo?: number;
  montoTotal?: number;
  codigoSeguridad?: string;
  nombreArchivo: string;
  xml: string;
  codigo: TrackStatusCode;
  mensajes: Mensaje[];
  fechaRecepcion: string;
  /** Consultas que todavía responden `En Proceso`. */
  consultasEnProceso: number;
}

export interface OpcionesSimuladorDGII {
  /** Ambiente que se simula en las rutas. Por defecto `TesteCF`. */
  ambiente?: string;
  /** Verificar las firmas de semillas y documentos. Por defecto `true`. */
  verificarFirmas?: boolean;
  /** Correr `validarECFAntesDeEnviar` y rechazar con sus errores. Por defecto `true`. */
  validarContenido?: boolean;
  /** Cuántas consultas de resultado responden `En Proceso` antes del final. Por defecto 1. */
  consultasEnProceso?: number;
  /** Duración del token en ms. Por defecto una hora, como la DGII. */
  duracionTokenMs?: number;
  /**
   * Regla propia para decidir el resultado de un documento. Si devuelve
   * `undefined`, se usan las reglas normales.
   */
  decidir?: (doc: DocumentoSimulado) => ResultadoSimulado | undefined;
}

/** Una petición que llegó, sin el token. */
export interface PeticionSimulada {
  metodo: string;
  ruta: string;
  estado: number | 'sin respuesta';
}

const MAX_CUERPO = 1024 * 1024;

const fechaDGII = (d = new Date()): string => {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()} ${dos(
    d.getHours()
  )}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;
};

const ESTADOS: Record<number, string> = {
  0: 'No encontrado',
  1: 'Aceptado',
  2: 'Rechazado',
  3: 'En Proceso',
  4: 'Aceptado Condicional',
};

class RespuestaHttp {
  constructor(
    readonly estado: number,
    readonly cuerpo: unknown,
    readonly tipo: 'json' | 'xml' = 'json'
  ) {}
}

/**
 * Servidor falso de la DGII para pruebas: autenticación por semilla,
 * recepción de e-CF y RFCE, consulta de resultado, ConsultaTrackIds,
 * ConsultaEstado, aprobación comercial y anulación, con rechazos, documentos
 * en proceso, e-NCF duplicados, tokens vencidos y caídas a pedido.
 *
 * Corre en tu propia máquina (`127.0.0.1`) y nunca habla con la DGII de
 * verdad. Sus respuestas imitan la forma de las de la DGII, pero los textos
 * y códigos de rechazo son inventados.
 *
 * @example
 * const dgii = new SimuladorDGII();
 * await dgii.iniciar();
 * const ecf = new ECF(cert, ENVIRONMENT.DEV, { urlsBase: dgii.urlsBase });
 * dgii.programarFalla({ tipo: 'caida', ruta: 'recepcion' });
 * // ... tus pruebas ...
 * await dgii.detener();
 */
export class SimuladorDGII {
  private servidor?: http.Server;
  private base?: string;
  private readonly opciones: Required<
    Omit<OpcionesSimuladorDGII, 'decidir'>
  > & { decidir?: OpcionesSimuladorDGII['decidir'] };
  private readonly semillas = new Map<string, { usada: boolean }>();
  private readonly tokens = new Map<string, number>();
  private readonly docs = new Map<string, DocumentoSimulado>();
  private readonly fallas: FallaSimulada[] = [];
  private readonly peticiones: PeticionSimulada[] = [];
  private readonly conexiones = new Set<import('net').Socket>();

  constructor(opciones: OpcionesSimuladorDGII = {}) {
    this.opciones = {
      ambiente: opciones.ambiente ?? 'TesteCF',
      verificarFirmas: opciones.verificarFirmas ?? true,
      validarContenido: opciones.validarContenido ?? true,
      consultasEnProceso: opciones.consultasEnProceso ?? 1,
      duracionTokenMs: opciones.duracionTokenMs ?? 60 * 60 * 1000,
      decidir: opciones.decidir,
    };
  }

  /** Arranca el servidor. Devuelve su URL, por ejemplo `http://127.0.0.1:53211`. */
  async iniciar(puerto = 0): Promise<string> {
    if (this.servidor) return this.url;
    const servidor = http.createServer((req, res) => {
      this.atender(req, res).catch((err: unknown) => {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ mensaje: (err as Error).message }));
        }
      });
    });
    servidor.on('connection', (s) => {
      this.conexiones.add(s);
      s.on('close', () => this.conexiones.delete(s));
    });
    await new Promise<void>((resolve) =>
      servidor.listen(puerto, '127.0.0.1', resolve)
    );
    this.servidor = servidor;
    const { port } = servidor.address() as AddressInfo;
    this.base = `http://127.0.0.1:${port}`;
    return this.base;
  }

  /** Apaga el servidor y cierra las conexiones abiertas. */
  async detener(): Promise<void> {
    const servidor = this.servidor;
    if (!servidor) return;
    this.servidor = undefined;
    for (const s of this.conexiones) s.destroy();
    await new Promise<void>((resolve) => servidor.close(() => resolve()));
  }

  /** URL del servidor. */
  get url(): string {
    if (!this.base) throw new Error('El simulador no está iniciado');
    return this.base;
  }

  /** Para pasar en `new ECF(cert, env, { urlsBase })`. */
  get urlsBase(): UrlsBaseDGII {
    return { ecf: this.url, fc: this.url, status: this.url };
  }

  /** Mete una falla en las próximas peticiones que coincidan. */
  programarFalla(falla: FallaSimulada): void {
    this.fallas.push({ veces: 1, ...falla });
  }

  /** Documentos recibidos, en orden de llegada. */
  get documentos(): DocumentoSimulado[] {
    return [...this.docs.values()];
  }

  /** Peticiones atendidas, en orden (sin tokens ni cuerpos). */
  get historial(): PeticionSimulada[] {
    return [...this.peticiones];
  }

  /** Cuántos documentos recibió de un e-NCF. */
  envios(encf: string): number {
    return this.documentos.filter((d) => d.encf === encf).length;
  }

  /** Borra documentos, tokens, semillas, fallas e historial. */
  reiniciar(): void {
    this.semillas.clear();
    this.tokens.clear();
    this.docs.clear();
    this.fallas.length = 0;
    this.peticiones.length = 0;
  }

  // -------------------------------------------------------------------------

  private tomarFalla(ruta: string): FallaSimulada | undefined {
    const i = this.fallas.findIndex(
      (f) => !f.ruta || ruta.includes(f.ruta.toLowerCase())
    );
    if (i < 0) return undefined;
    const falla = this.fallas[i];
    falla.veces = (falla.veces ?? 1) - 1;
    if (falla.veces <= 0) this.fallas.splice(i, 1);
    return falla;
  }

  private async atender(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://simulador');
    const ruta = url.pathname.toLowerCase().replace(/\/+$/, '');
    const metodo = req.method ?? 'GET';
    const registro: PeticionSimulada = {
      metodo,
      ruta,
      estado: 'sin respuesta',
    };
    this.peticiones.push(registro);

    const falla = this.tomarFalla(ruta);
    if (falla?.tipo === 'cortarConexion') {
      req.socket.destroy();
      return;
    }
    if (falla?.tipo === 'lenta') {
      await new Promise((r) => setTimeout(r, falla.demoraMs ?? 2000));
    }
    const responder = (r: RespuestaHttp) => {
      registro.estado = r.estado;
      const cuerpo =
        r.tipo === 'xml' ? String(r.cuerpo) : JSON.stringify(r.cuerpo);
      res.writeHead(r.estado, {
        'Content-Type':
          r.tipo === 'xml'
            ? 'application/xml; charset=utf-8'
            : 'application/json',
      });
      res.end(cuerpo);
    };
    if (falla?.tipo === 'caida') {
      return responder(
        new RespuestaHttp(503, { mensaje: 'Servicio no disponible (simulado)' })
      );
    }
    if (falla?.tipo === 'error500') {
      return responder(
        new RespuestaHttp(500, { mensaje: 'Error interno (simulado)' })
      );
    }

    const prefijo = `/${this.opciones.ambiente.toLowerCase()}/`;
    if (!ruta.startsWith(prefijo)) {
      return responder(
        new RespuestaHttp(404, {
          mensaje: `Ambiente o ruta desconocida para el simulador: ${ruta}`,
        })
      );
    }
    const servicio = ruta.slice(prefijo.length);

    const publica =
      servicio === 'autenticacion/api/autenticacion/semilla' ||
      servicio === 'autenticacion/api/autenticacion/validarsemilla';
    if (!publica) {
      if (falla?.tipo === 'tokenVencido' || !this.tokenValido(req)) {
        return responder(
          new RespuestaHttp(401, {
            mensaje: 'Token inválido o vencido (simulado)',
          })
        );
      }
    }

    const respuesta = await this.enrutar(metodo, servicio, url, req);
    if (falla?.tipo === 'perderRespuesta') {
      req.socket.destroy();
      return;
    }
    responder(respuesta);
  }

  private tokenValido(req: http.IncomingMessage): boolean {
    const auth = req.headers.authorization ?? '';
    const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1];
    if (!token) return false;
    const vence = this.tokens.get(token);
    return vence !== undefined && vence > Date.now();
  }

  private async enrutar(
    metodo: string,
    servicio: string,
    url: URL,
    req: http.IncomingMessage
  ): Promise<RespuestaHttp> {
    const q = (nombre: string) => {
      for (const [k, v] of url.searchParams) {
        if (k.toLowerCase() === nombre.toLowerCase()) return v;
      }
      return undefined;
    };
    switch (`${metodo} ${servicio}`) {
      case 'GET autenticacion/api/autenticacion/semilla':
        return this.semilla();
      case 'POST autenticacion/api/autenticacion/validarsemilla':
        return this.validarSemilla(await leerXml(req));
      case 'POST recepcion/api/facturaselectronicas':
        return this.recibir('recepcion', await leerXml(req));
      case 'POST recepcionfc/api/recepcion/ecf':
        return this.recibir('recepcionfc', await leerXml(req));
      case 'POST aprobacioncomercial/api/aprobacioncomercial':
        return this.recibir('aprobacioncomercial', await leerXml(req));
      case 'POST anulacionrangos/api/operaciones/anularrango':
        return this.recibir('anulacion', await leerXml(req));
      case 'GET consultaresultado/api/consultas/estado':
        return this.resultado(q('trackId'));
      case 'GET consultatrackids/api/trackids/consulta':
        return this.trackIds(q('rncEmisor'), q('encf'));
      case 'GET consultaestado/api/consultas/estado':
        return this.estado(
          q('rncEmisor'),
          q('ncfElectronico'),
          q('codigoSeguridad')
        );
      case 'GET consultadirectorio/api/consultas/obtenerdirectorioporrnc':
        return new RespuestaHttp(200, []);
      default:
        return new RespuestaHttp(404, {
          mensaje: `El simulador no conoce ${metodo} ${servicio}`,
        });
    }
  }

  private semilla(): RespuestaHttp {
    const valor = randomBytes(96).toString('base64');
    this.semillas.set(valor, { usada: false });
    const xml = `<?xml version="1.0" encoding="utf-8"?><SemillaModel xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><valor>${valor}</valor><fecha>${new Date().toISOString()}</fecha></SemillaModel>`;
    return new RespuestaHttp(200, xml, 'xml');
  }

  private validarSemilla(
    entrada: { xml: string; nombreArchivo: string } | Error
  ): RespuestaHttp {
    if (entrada instanceof Error) {
      return new RespuestaHttp(400, { mensaje: entrada.message });
    }
    const { xml } = entrada;
    let valor: string | undefined;
    try {
      const lector = crearLectorXml(xml);
      if (lector.raiz !== 'SemillaModel') throw new Error('No es una semilla');
      valor = lector.texto('valor');
    } catch (err) {
      return new RespuestaHttp(400, { mensaje: (err as Error).message });
    }
    const semilla = valor ? this.semillas.get(valor) : undefined;
    if (!semilla || semilla.usada) {
      return new RespuestaHttp(400, {
        mensaje: 'Semilla desconocida o ya usada (simulado)',
      });
    }
    if (this.opciones.verificarFirmas) {
      const firma = validateXMLCertificate(xml, { silent: true });
      if (!firma.isValid) {
        return new RespuestaHttp(400, {
          mensaje: `Firma inválida (simulado): ${firma.error ?? ''}`.trim(),
        });
      }
    }
    semilla.usada = true;
    const token = randomBytes(32).toString('base64url');
    const vence = Date.now() + this.opciones.duracionTokenMs;
    this.tokens.set(token, vence);
    return new RespuestaHttp(200, {
      token,
      expira: new Date(vence).toISOString(),
      expedido: new Date().toISOString(),
    });
  }

  private recibir(
    servicio: DocumentoSimulado['servicio'],
    entrada: { xml: string; nombreArchivo: string } | Error
  ): RespuestaHttp {
    if (entrada instanceof Error) {
      return new RespuestaHttp(400, { mensaje: entrada.message });
    }
    const { xml, nombreArchivo } = entrada;
    let lector;
    try {
      lector = crearLectorXml(xml);
    } catch (err) {
      return new RespuestaHttp(400, { mensaje: (err as Error).message });
    }
    const encabezado = lector.raiz === 'ECF' || lector.raiz === 'RFCE';
    const rncEmisor =
      (encabezado
        ? lector.texto('Encabezado/Emisor/RNCEmisor')
        : (lector.texto('DetalleAprobacionComercial/RNCEmisor') ??
          lector.texto('Encabezado/RncEmisor'))) ?? '';
    const encf =
      (encabezado
        ? lector.texto('Encabezado/IdDoc/eNCF')
        : lector.texto('DetalleAprobacionComercial/eNCF')) ?? '';
    const tipo = Number(lector.texto('Encabezado/IdDoc/TipoeCF')) || undefined;
    const montoTexto = encabezado
      ? lector.texto('Encabezado/Totales/MontoTotal')
      : lector.texto('DetalleAprobacionComercial/MontoTotal');
    const montoTotal = montoTexto ? Number(montoTexto) : undefined;

    const mensajes: Mensaje[] = [];
    const rechazar = (codigo: number, valor: string) =>
      mensajes.push({ codigo, valor });

    if (this.opciones.verificarFirmas) {
      const firma = validateXMLCertificate(xml, { silent: true });
      if (!firma.isValid)
        rechazar(101, `Firma inválida: ${firma.error ?? ''}`.trim());
    }
    if (
      (servicio === 'recepcion' || servicio === 'recepcionfc') &&
      rncEmisor &&
      encf &&
      nombreArchivo.toLowerCase() !== `${rncEmisor}${encf}.xml`.toLowerCase()
    ) {
      rechazar(102, `El nombre del archivo debe ser ${rncEmisor}${encf}.xml`);
    }
    if (servicio === 'recepcion' && lector.raiz !== 'ECF') {
      rechazar(103, 'El servicio de recepción espera un <ECF>');
    }
    if (servicio === 'recepcionfc' && lector.raiz !== 'RFCE') {
      rechazar(103, 'El servicio de recepción FC espera un <RFCE>');
    }
    if (servicio === 'recepcion' && isSummaryInvoice(encf, montoTotal)) {
      rechazar(
        104,
        'Un e-CF 32 menor de RD$250,000 se envía como resumen RFCE a recepción FC'
      );
    }
    if (
      servicio === 'recepcion' &&
      this.opciones.validarContenido &&
      lector.raiz === 'ECF'
    ) {
      for (const e of validarECFAntesDeEnviar(xml).errores) {
        rechazar(110, `${e.campo}: ${e.mensaje}`);
      }
    }
    const yaAceptado = this.documentos.some(
      (d) =>
        d.servicio === servicio &&
        d.rncEmisor === rncEmisor &&
        d.encf === encf &&
        (d.codigo === 1 || d.codigo === 4 || d.codigo === 3)
    );
    if (servicio !== 'aprobacioncomercial' && yaAceptado) {
      rechazar(200, 'Secuencia utilizada: el e-NCF ya fue recibido (simulado)');
    }

    const doc: DocumentoSimulado = {
      trackId: servicio === 'recepcion' ? randomUUID() : undefined,
      servicio,
      rncEmisor,
      encf,
      tipo,
      montoTotal,
      codigoSeguridad:
        servicio === 'recepcionfc'
          ? lector.texto('Encabezado/CodigoSeguridadeCF')
          : safeCodigo(xml),
      nombreArchivo,
      xml,
      codigo: mensajes.length ? 2 : 1,
      mensajes,
      fechaRecepcion: fechaDGII(),
      consultasEnProceso: this.opciones.consultasEnProceso,
    };
    const propio = this.opciones.decidir?.(doc);
    if (propio) {
      doc.codigo = propio.codigo;
      doc.mensajes = propio.mensajes ?? doc.mensajes;
    }
    this.docs.set(doc.trackId ?? randomUUID(), doc);

    switch (servicio) {
      case 'recepcion':
        return new RespuestaHttp(200, { trackId: doc.trackId });
      case 'recepcionfc':
        return new RespuestaHttp(200, {
          codigo: doc.codigo,
          estado: ESTADOS[doc.codigo],
          mensajes: doc.mensajes,
          encf,
          secuenciaUtilizada: doc.codigo !== 2,
        });
      case 'aprobacioncomercial':
        return new RespuestaHttp(200, {
          codigo: doc.codigo === 2 ? '02' : '01',
          estado:
            doc.codigo === 2
              ? 'Aprobacion Comercial Rechazada.'
              : 'Aprobación Comercial Aprobada.',
          mensaje: doc.mensajes.map((m) => m.valor),
        });
      default:
        return new RespuestaHttp(200, {
          rnc: rncEmisor,
          codigo: doc.codigo === 2 ? '2' : '1',
          nombre: 'Anulación (simulada)',
          mensajes: doc.mensajes.map((m) => m.valor),
        });
    }
  }

  private resultado(trackId?: string): RespuestaHttp {
    const doc = trackId ? this.docs.get(trackId) : undefined;
    if (!doc) {
      return new RespuestaHttp(200, {
        trackId,
        codigo: 0,
        estado: ESTADOS[0],
        mensajes: [],
      });
    }
    let codigo: TrackStatusCode = doc.codigo;
    if (doc.consultasEnProceso > 0) {
      doc.consultasEnProceso -= 1;
      codigo = 3;
    }
    return new RespuestaHttp(200, {
      trackId: doc.trackId,
      codigo,
      estado: ESTADOS[codigo],
      rnc: doc.rncEmisor,
      encf: doc.encf,
      secuenciaUtilizada: codigo !== 2,
      fechaRecepcion: doc.fechaRecepcion,
      mensajes: codigo === 3 ? [] : doc.mensajes,
    });
  }

  private trackIds(rncEmisor?: string, encf?: string): RespuestaHttp {
    const lista = this.documentos.filter(
      (d) =>
        d.servicio === 'recepcion' &&
        d.rncEmisor === rncEmisor &&
        d.encf === encf
    );
    if (lista.length === 0) {
      return new RespuestaHttp(400, {
        codigo: 0,
        estado: 'TrackId no encontrado.',
      });
    }
    return new RespuestaHttp(
      200,
      lista.map((d) => ({
        trackId: d.trackId,
        estado: ESTADOS[d.codigo],
        fechaRecepcion: d.fechaRecepcion,
      }))
    );
  }

  private estado(
    rncEmisor?: string,
    encf?: string,
    codigoSeguridad?: string
  ): RespuestaHttp {
    const doc = [...this.documentos]
      .reverse()
      .find(
        (d) =>
          (d.servicio === 'recepcion' || d.servicio === 'recepcionfc') &&
          d.rncEmisor === rncEmisor &&
          d.encf === encf &&
          (d.servicio === 'recepcion' || d.codigoSeguridad === codigoSeguridad)
      );
    if (!doc) {
      return new RespuestaHttp(200, { codigo: 0, estado: ESTADOS[0] });
    }
    return new RespuestaHttp(200, {
      codigo: doc.codigo,
      estado: ESTADOS[doc.codigo],
      rncEmisor: doc.rncEmisor,
      ncfElectronico: doc.encf,
      montoTotal: doc.montoTotal,
      codigoSeguridad: doc.codigoSeguridad,
    });
  }
}

const safeCodigo = (xml: string): string | undefined => {
  try {
    return getCodeSixDigitfromSignature(xml);
  } catch {
    return undefined;
  }
};

/** Lee la única parte `xml` de un cuerpo multipart, con tope de tamaño. */
const leerXml = (
  req: http.IncomingMessage
): Promise<{ xml: string; nombreArchivo: string } | Error> =>
  new Promise((resolve) => {
    let resultado: { xml: string; nombreArchivo: string } | Error = new Error(
      'Multipart cannot be empty'
    );
    let bb: busboy.Busboy;
    try {
      bb = busboy({
        headers: req.headers,
        limits: { files: 1, fileSize: MAX_CUERPO, fields: 5, parts: 6 },
      });
    } catch (err) {
      resolve(err as Error);
      req.resume();
      return;
    }
    bb.on('file', (_campo, archivo, info) => {
      const partes: Buffer[] = [];
      archivo.on('data', (p: Buffer) => partes.push(p));
      archivo.on('limit', () => {
        resultado = new Error('Archivo demasiado grande');
      });
      archivo.on('end', () => {
        if (!(
          resultado instanceof Error && resultado.message.includes('grande')
        )) {
          resultado = {
            xml: Buffer.concat(partes).toString('utf8'),
            nombreArchivo: info.filename ?? '',
          };
        }
      });
    });
    bb.on('close', () => resolve(resultado));
    bb.on('error', (err) => resolve(err as Error));
    req.pipe(bb);
  });

export default SimuladorDGII;
