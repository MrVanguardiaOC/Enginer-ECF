import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import axios from 'axios';
import ECF from '../../ecf';
import { ENVIRONMENT } from '../../networking';
import Signature from '../../Signature/Signature';
import { SimuladorDGII } from '../../simulador';
import {
  certificadoDePrueba,
  ecfFirmadoDeEjemplo,
} from '../../test_cert/ecfEjemplo';
import {
  AlmacenArchivo,
  AlmacenMemoria,
  ColaEnvios,
  ENCFDuplicadoError,
  EstadoCola,
  ItemCola,
} from '..';

const cert = certificadoDePrueba();
const firmante = new Signature(cert.key!, cert.cert!);

describe('ColaEnvios contra la DGII simulada', () => {
  const dgii = new SimuladorDGII();
  let ecf: ECF;
  let reloj: number;
  const ahora = () => reloj;
  const opcionesRapidas = {
    ahora,
    esperaInicialMs: 1_000,
    intervaloConsultaMs: 1_000,
    esperaMaximaMs: 60_000,
    firmante,
  };

  /** Corre pasadas adelantando el reloj hasta que el documento termine. */
  const hastaTerminar = async (cola: ColaEnvios, maxPasadas = 20) => {
    for (let i = 0; i < maxPasadas; i++) {
      await cola.procesar();
      reloj += 61_000;
      const abiertos = await cola.listar([
        'pendiente',
        'enviando',
        'esperandoResultado',
      ]);
      if (abiertos.length === 0) return;
    }
  };

  beforeAll(async () => {
    await dgii.iniciar();
  });
  afterAll(async () => {
    await dgii.detener();
  });
  beforeEach(() => {
    dgii.reiniciar();
    reloj = Date.UTC(2026, 11, 15, 14, 0, 0);
    ecf = new ECF(cert, ENVIRONMENT.DEV, {
      urlsBase: dgii.urlsBase,
      httpClient: axios.create(),
      retry: { retries: 0 },
      timeoutMs: 2_000,
    });
  });

  it('envía, consulta el resultado y avisa cada cambio de estado', async () => {
    const cambios: Array<[EstadoCola | undefined, EstadoCola]> = [];
    const cola = new ColaEnvios(ecf, {
      ...opcionesRapidas,
      alCambiarEstado: (item, antes) => cambios.push([antes, item.estado]),
    });
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 101 }));
    await hastaTerminar(cola);
    const item = await cola.obtener('101850043', 'E310000000101');
    expect(item?.estado).toBe('aceptado');
    expect(item?.trackId).toBeTruthy();
    expect(cambios).toEqual([
      [undefined, 'pendiente'],
      ['pendiente', 'enviando'],
      ['enviando', 'esperandoResultado'],
      ['esperandoResultado', 'aceptado'],
    ]);
  });

  it('es idempotente: el mismo XML entra una vez y otro XML con el mismo e-NCF se rechaza', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    const xml = ecfFirmadoDeEjemplo({ secuencia: 102 });
    const a = await cola.encolar(xml);
    const b = await cola.encolar(xml);
    expect(b.id).toBe(a.id);
    expect(await cola.listar()).toHaveLength(1);
    const otro = ecfFirmadoDeEjemplo({ secuencia: 102, precio: 2000 });
    await expect(cola.encolar(otro)).rejects.toBeInstanceOf(ENCFDuplicadoError);
    await hastaTerminar(cola);
    await cola.encolar(xml);
    await hastaTerminar(cola);
    expect(dgii.envios('E310000000102')).toBe(1);
  });

  it('reintenta tras una caída de la DGII', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 103 }));
    dgii.programarFalla({ tipo: 'caida', ruta: 'recepcion/', veces: 2 });
    await hastaTerminar(cola);
    const item = await cola.obtener('101850043', 'E310000000103');
    expect(item?.estado).toBe('aceptado');
    expect(item?.intentos).toBe(3);
    expect(dgii.envios('E310000000103')).toBe(1);
  });

  it('respuesta perdida: consulta a la DGII y no manda el e-CF dos veces', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 104 }));
    dgii.programarFalla({ tipo: 'perderRespuesta', ruta: 'recepcion/' });
    await hastaTerminar(cola);
    const item = await cola.obtener('101850043', 'E310000000104');
    expect(item?.estado).toBe('aceptado');
    expect(item?.intentos).toBe(1);
    expect(dgii.envios('E310000000104')).toBe(1);
  });

  it('se recupera de un proceso que se cayó a mitad del envío', async () => {
    const almacen = new AlmacenMemoria();
    const cola = new ColaEnvios(ecf, { ...opcionesRapidas, almacen });
    const item = await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 105 }));
    // Simula el envío que llegó a la DGII, y el proceso que murió antes de anotar el trackId.
    await ecf.sendElectronicDocument(item.xml, item.nombreArchivo);
    await almacen.actualizar(
      {
        ...item,
        estado: 'enviando',
        enviandoDesde: reloj,
        intentos: 1,
        version: 2,
      },
      1
    );
    reloj += 6 * 60_000;
    await hastaTerminar(cola);
    const final = await cola.obtener('101850043', 'E310000000105');
    expect(final?.estado).toBe('aceptado');
    expect(dgii.envios('E310000000105')).toBe(1);
  });

  it('marca rechazado lo que la DGII rechaza, con sus mensajes', async () => {
    const propia = new SimuladorDGII({
      decidir: () => ({
        codigo: 2,
        mensajes: [{ codigo: 999, valor: 'Rechazo de prueba' }],
      }),
    });
    await propia.iniciar();
    try {
      const cliente = new ECF(cert, ENVIRONMENT.DEV, {
        urlsBase: propia.urlsBase,
        httpClient: axios.create(),
        retry: { retries: 0 },
      });
      const cola = new ColaEnvios(cliente, opcionesRapidas);
      await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 106 }));
      await hastaTerminar(cola);
      const item = await cola.obtener('101850043', 'E310000000106');
      expect(item?.estado).toBe('rechazado');
      expect(item?.mensajes?.[0]?.valor).toBe('Rechazo de prueba');
    } finally {
      await propia.detener();
    }
  });

  it('se rinde después de maxIntentos y deja reintentar a mano', async () => {
    const cola = new ColaEnvios(ecf, { ...opcionesRapidas, maxIntentos: 2 });
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 107 }));
    dgii.programarFalla({ tipo: 'caida', ruta: 'recepcion/', veces: 5 });
    await hastaTerminar(cola);
    expect((await cola.obtener('101850043', 'E310000000107'))?.estado).toBe(
      'fallido'
    );
    dgii.reiniciar();
    await cola.reintentar('101850043', 'E310000000107');
    await hastaTerminar(cola);
    expect((await cola.obtener('101850043', 'E310000000107'))?.estado).toBe(
      'aceptado'
    );
    expect(dgii.envios('E310000000107')).toBe(1);
  });

  it('manda la factura de consumo chica como resumen RFCE', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    const item = await cola.encolar(
      ecfFirmadoDeEjemplo({
        tipo: 32,
        secuencia: 108,
        lineas: 1,
        rncComprador: null,
      })
    );
    expect(item.destino).toBe('RFCE');
    expect(item.codigoSeguridad).toHaveLength(6);
    await hastaTerminar(cola);
    expect((await cola.obtener('101850043', 'E320000000108'))?.estado).toBe(
      'aceptado'
    );
    expect(dgii.documentos[0].servicio).toBe('recepcionfc');
  });

  it('pide un firmante para el RFCE y no encola XML sin firma ni con errores', async () => {
    const sinFirmante = new ColaEnvios(ecf, { ahora });
    await expect(
      sinFirmante.encolar(
        ecfFirmadoDeEjemplo({ tipo: 32, secuencia: 109, lineas: 1 })
      )
    ).rejects.toThrow(/firmante/);
    const sinFirma = ecfFirmadoDeEjemplo({ secuencia: 110 }).replace(
      /<SignatureValue>[^<]*<\/SignatureValue>/,
      '<SignatureValue></SignatureValue>'
    );
    await expect(sinFirmante.encolar(sinFirma)).rejects.toThrow(
      /no está firmado/
    );
  });

  it('una sola pasada a la vez, y no elimina lo que sigue abierto', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 111 }));
    const [a, b] = [cola.procesar(), cola.procesar()];
    expect(a).toBe(b);
    await a;
    await expect(cola.eliminar('101850043', 'E310000000111')).rejects.toThrow(
      /No se elimina/
    );
    await hastaTerminar(cola);
    await cola.eliminar('101850043', 'E310000000111');
    expect(await cola.listar()).toHaveLength(0);
  });

  it('iniciar y detener corren pasadas solas', async () => {
    const cola = new ColaEnvios(ecf, {
      ...opcionesRapidas,
      ahora: Date.now,
      intervaloMs: 10,
      intervaloConsultaMs: 10,
      esperaInicialMs: 10,
    });
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 112 }));
    cola.iniciar();
    const limite = Date.now() + 5_000;
    while (Date.now() < limite) {
      const item = await cola.obtener('101850043', 'E310000000112');
      if (item?.estado === 'aceptado') break;
      await new Promise((r) => setTimeout(r, 20));
    }
    await cola.detener();
    expect((await cola.obtener('101850043', 'E310000000112'))?.estado).toBe(
      'aceptado'
    );
  });
});

describe('Almacenes', () => {
  const base = (id: string): ItemCola => ({
    id,
    rncEmisor: '101850043',
    encf: id,
    tipo: 31,
    montoTotal: 100,
    destino: 'ECF',
    xml: '<ECF/>',
    huella: 'h',
    nombreArchivo: `${id}.xml`,
    estado: 'pendiente',
    intentos: 0,
    consultas: 0,
    proximoIntento: 0,
    envioIncierto: false,
    creado: 0,
    actualizado: 0,
    version: 1,
  });

  it('AlmacenMemoria no pisa cambios de otra versión', async () => {
    const almacen = new AlmacenMemoria();
    await almacen.agregarSiNoExiste(base('A'));
    expect(await almacen.actualizar({ ...base('A'), version: 2 }, 1)).toBe(
      true
    );
    expect(await almacen.actualizar({ ...base('A'), version: 2 }, 1)).toBe(
      false
    );
    const { creado } = await almacen.agregarSiNoExiste(base('A'));
    expect(creado).toBe(false);
  });

  it('AlmacenArchivo guarda en disco con permisos privados y vuelve a cargar', async () => {
    const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'cola-'));
    const ruta = path.join(carpeta, 'sub', 'cola.json');
    const uno = new AlmacenArchivo(ruta);
    await uno.agregarSiNoExiste(base('A'));
    await uno.agregarSiNoExiste(base('B'));
    await uno.actualizar({ ...base('B'), estado: 'aceptado', version: 2 }, 1);
    const dos = new AlmacenArchivo(ruta);
    const items = await dos.listar(['aceptado']);
    expect(items.map((i) => i.id)).toEqual(['B']);
    if (process.platform !== 'win32') {
      expect((await fs.stat(ruta)).mode & 0o777).toBe(0o600);
    }
    expect(
      (await fs.readdir(path.dirname(ruta))).filter((f) => f.endsWith('.tmp'))
    ).toEqual([]);
    await fs.rm(carpeta, { recursive: true, force: true });
  });

  it('AlmacenArchivo rechaza un archivo con otro formato', async () => {
    const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'cola-'));
    const ruta = path.join(carpeta, 'cola.json');
    await fs.writeFile(ruta, '{"otra":"cosa"}');
    await expect(new AlmacenArchivo(ruta).listar()).rejects.toThrow(/formato/);
    await fs.rm(carpeta, { recursive: true, force: true });
  });
});
