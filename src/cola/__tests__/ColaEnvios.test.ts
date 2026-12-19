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
  leerFechaHoraFirma,
  revisarPlazosDGII,
  sumarDiasHabiles,
  feriadosRD,
  plazosContingencia,
  DIAS_PARA_SUBSANAR,
  PLAZO_ENVIO_CONTINGENCIA_MS,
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

  it('anota los plazos de la Norma 01-20: 24 horas En proceso y 15 días hábiles para subsanar', async () => {
    const propia = new SimuladorDGII({ decidir: () => ({ codigo: 4 }) });
    await propia.iniciar();
    try {
      const cliente = new ECF(cert, ENVIRONMENT.DEV, {
        urlsBase: propia.urlsBase,
        httpClient: axios.create(),
        retry: { retries: 0 },
      });
      const cola = new ColaEnvios(cliente, opcionesRapidas);
      await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 110 }));
      const envio = reloj;
      await cola.procesar();
      const enProceso = await cola.obtener('101850043', 'E310000000110');
      expect(enProceso?.estado).toBe('esperandoResultado');
      expect(enProceso?.enProcesoDesde).toBe(envio);
      expect(revisarPlazosDGII(enProceso!, envio + 60_000)).toEqual([]);
      const tarde = revisarPlazosDGII(enProceso!, envio + 25 * 3_600_000);
      expect(tarde.map((a) => a.tipo)).toEqual(['enProcesoVencido']);
      expect(tarde[0].mensaje).toContain('24 horas');

      await hastaTerminar(cola);
      const item = await cola.obtener('101850043', 'E310000000110');
      expect(item?.estado).toBe('aceptadoCondicional');
      // Notificado el martes 15-12-2026: los 15 días hábiles empiezan el 16 y
      // terminan el martes 05-01-2027 a medianoche, hora de RD (Ley 107-13,
      // art. 20)
      expect(item!.subsanarAntesDe).toBe(Date.UTC(2027, 0, 6, 3, 59, 59, 999));
      expect(
        revisarPlazosDGII(item!, item!.aceptadoCondicionalEn! + 1).map(
          (a) => a.tipo
        )
      ).toEqual(['subsanacionPendiente']);
      expect(
        revisarPlazosDGII(item!, item!.subsanarAntesDe! + 1).map((a) => a.tipo)
      ).toEqual(['subsanacionVencida']);
    } finally {
      await propia.detener();
    }
  });

  it('cuenta días hábiles sin fines de semana ni feriados (Ley 107-13, art. 20)', () => {
    // Viernes 04-12-2026, 15:00 hora de RD
    const viernes = Date.UTC(2026, 11, 4, 19, 0, 0);
    // Empieza el lunes 7: 1 día hábil vence el lunes 7 a medianoche de RD
    expect(sumarDiasHabiles(viernes, 1)).toBe(
      Date.UTC(2026, 11, 8, 3, 59, 59, 999)
    );
    // Con el lunes 7 feriado, pasa al martes 8
    expect(sumarDiasHabiles(viernes, 1, ['2026-12-07'])).toBe(
      Date.UTC(2026, 11, 9, 3, 59, 59, 999)
    );
    // 15 días hábiles desde el viernes 4: del lunes 7 al viernes 25
    expect(sumarDiasHabiles(viernes, DIAS_PARA_SUBSANAR)).toBe(
      Date.UTC(2026, 11, 26, 3, 59, 59, 999)
    );
    // Con el 25 de diciembre feriado, el día 15 es el lunes 28
    expect(sumarDiasHabiles(viernes, DIAS_PARA_SUBSANAR, ['2026-12-25'])).toBe(
      Date.UTC(2026, 11, 29, 3, 59, 59, 999)
    );
  });

  it('calcula los feriados con la Ley 139-97', () => {
    expect(feriadosRD(2026)).toEqual([
      '2026-01-01',
      '2026-01-05', // Reyes, martes 6 → lunes 5
      '2026-01-21',
      '2026-01-26',
      '2026-02-27',
      '2026-04-03', // Viernes Santo
      '2026-05-04', // Trabajo, viernes 1 → lunes 4
      '2026-06-04', // Corpus Christi
      '2026-08-16',
      '2026-09-24',
      '2026-11-09', // Constitución, viernes 6 → lunes 9
      '2026-12-25',
    ]);
    expect(feriadosRD(2027).slice(0, 4)).toEqual([
      '2027-01-01',
      '2027-01-04',
      '2027-01-21',
      '2027-01-25',
    ]);
  });

  it('calcula los plazos de contingencia del Instructivo de la DGII', () => {
    const inicio = Date.UTC(2026, 11, 1, 14, 0, 0); // martes 01-12-2026
    const plazos = plazosContingencia(inicio);
    expect(plazos.finSerieB).toBe(Date.UTC(2026, 11, 17, 3, 59, 59, 999));
    expect(plazos.envioSustitutos).toBe(Date.UTC(2027, 0, 16, 3, 59, 59, 999));
    const terminada = plazosContingencia(
      inicio,
      Date.UTC(2026, 11, 5, 14, 0, 0)
    );
    expect(terminada.envioSustitutos).toBe(
      Date.UTC(2027, 0, 5, 3, 59, 59, 999)
    );
    expect(PLAZO_ENVIO_CONTINGENCIA_MS).toBe(72 * 3_600_000);
  });

  it('no avisa plazos de lo aceptado ni de lo rechazado', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 111 }));
    await hastaTerminar(cola);
    const item = await cola.obtener('101850043', 'E310000000111');
    expect(item?.estado).toBe('aceptado');
    expect(item?.subsanarAntesDe).toBeUndefined();
    expect(revisarPlazosDGII(item!, reloj + 30 * 86_400_000)).toEqual([]);
  });

  it('avisa el plazo de 72 horas desde la firma mientras el e-CF no llega a la DGII', async () => {
    const cola = new ColaEnvios(ecf, opcionesRapidas);
    await cola.encolar(ecfFirmadoDeEjemplo({ secuencia: 112 }));
    const pendiente = await cola.obtener('101850043', 'E310000000112');
    // El ejemplo se firma el 15-12-2026 a las 10:30:00, hora de RD (UTC-4).
    const firma = Date.UTC(2026, 11, 15, 14, 30, 0);
    expect(pendiente?.firmadoEn).toBe(firma);
    const hora = 3_600_000;
    expect(revisarPlazosDGII(pendiente!, firma + hora)).toEqual([]);
    expect(
      revisarPlazosDGII(pendiente!, firma + 50 * hora).map((a) => a.tipo)
    ).toEqual(['envioPorVencer']);
    const tarde = revisarPlazosDGII(pendiente!, firma + 73 * hora);
    expect(tarde.map((a) => a.tipo)).toEqual(['envioFueraDePlazo']);
    expect(tarde[0].vence).toBe(firma + 72 * hora);
    expect(tarde[0].mensaje).toContain('72 horas');

    await hastaTerminar(cola);
    const enviado = await cola.obtener('101850043', 'E310000000112');
    expect(enviado?.estado).toBe('aceptado');
    expect(revisarPlazosDGII(enviado!, firma + 73 * hora)).toEqual([]);
  });

  it('lee FechaHoraFirma como hora de República Dominicana', () => {
    expect(leerFechaHoraFirma('01-01-2027 00:00:00')).toBe(
      Date.UTC(2027, 0, 1, 4, 0, 0)
    );
    expect(leerFechaHoraFirma('31-02-2026 10:00:00')).toBeUndefined();
    expect(leerFechaHoraFirma('15-12-2026 24:00:00')).toBeUndefined();
    expect(leerFechaHoraFirma('2026-12-15 10:30:00')).toBeUndefined();
    expect(leerFechaHoraFirma(undefined)).toBeUndefined();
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
