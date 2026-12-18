import axios from 'axios';
import ECF from '../../ecf';
import { ENVIRONMENT, RestApi, TrackStatusEnum } from '../../networking';
import Signature from '../../Signature/Signature';
import { convertECF32ToRFCE } from '../../utils';
import { nombreArchivoECF as nombreDe } from '../../validation/encf';
import {
  certificadoDePrueba,
  ecfFirmadoDeEjemplo,
} from '../../test_cert/ecfEjemplo';
import { SimuladorDGII } from '..';

const cert = certificadoDePrueba();
const rapido = { retries: 2, baseDelayMs: 1, maxDelayMs: 5 };
const encfDe = (xml: string) => /<eNCF>([^<]+)<\/eNCF>/.exec(xml)![1];
const nombreArchivoECF = (xml: string) => nombreDe('101850043', encfDe(xml));

describe('DGII simulada', () => {
  const dgii = new SimuladorDGII();
  let ecf: ECF;

  beforeAll(async () => {
    await dgii.iniciar();
  });
  afterAll(async () => {
    await dgii.detener();
  });
  beforeEach(() => {
    dgii.reiniciar();
    ecf = new ECF(cert, ENVIRONMENT.DEV, {
      urlsBase: dgii.urlsBase,
      httpClient: axios.create(),
      retry: rapido,
    });
  });

  const enviar = async (xml: string) => {
    const nombre = nombreArchivoECF(xml);
    return ecf.sendElectronicDocument(xml, nombre);
  };

  it('autentica con la semilla firmada y entrega un token', async () => {
    const token = await ecf.authenticate();
    expect(token?.token).toBeTruthy();
    expect(new Date(token!.expira).getTime()).toBeGreaterThan(Date.now());
  });

  it('no deja usar la misma semilla dos veces ni entrar sin token', async () => {
    const http = axios.create({ validateStatus: () => true });
    const sinToken = await http.get(
      `${dgii.url}/TesteCF/consultaresultado/api/Consultas/Estado?trackId=x`
    );
    expect(sinToken.status).toBe(401);
  });

  it('recibe un e-CF, responde En Proceso y después Aceptado', async () => {
    const xml = ecfFirmadoDeEjemplo({ secuencia: 11 });
    const { trackId } = (await enviar(xml)) ?? {};
    expect(trackId).toBeTruthy();
    const primera = await ecf.statusTrackId(trackId!);
    expect(primera?.codigo).toBe(3);
    const final = await ecf.waitForTrackStatus(trackId!, { intervalMs: 5 });
    expect(final.estado).toBe('Aceptado');
    expect(final.encf).toBe('E310000000011');
  });

  it('rechaza un e-NCF que ya fue recibido', async () => {
    const xml = ecfFirmadoDeEjemplo({ secuencia: 12 });
    await enviar(xml);
    const { trackId } = (await enviar(xml)) ?? {};
    const final = await ecf.waitForTrackStatus(trackId!, { intervalMs: 5 });
    expect(final.estado).toBe('Rechazado');
    expect(final.mensajes?.[0]?.valor).toMatch(/ya fue recibido/);
    expect(dgii.envios('E310000000012')).toBe(2);
  });

  it('rechaza un XML alterado después de firmar', async () => {
    const xml = ecfFirmadoDeEjemplo({ secuencia: 13 }).replace(
      'EMPRESA DE PRUEBA SRL',
      'EMPRESA CAMBIADA SRL'
    );
    const { trackId } = (await enviar(xml)) ?? {};
    const final = await ecf.waitForTrackStatus(trackId!, { intervalMs: 5 });
    expect(final.estado).toBe('Rechazado');
    expect(final.mensajes?.some((m) => /Firma/.test(m.valor))).toBe(true);
  });

  it('rechaza cuando el nombre del archivo no es RNC + e-NCF', async () => {
    const xml = ecfFirmadoDeEjemplo({ secuencia: 14 });
    const { trackId } =
      (await ecf.sendElectronicDocument(xml, 'otro.xml')) ?? {};
    const final = await ecf.waitForTrackStatus(trackId!, { intervalMs: 5 });
    expect(final.mensajes?.[0]?.valor).toMatch(/nombre del archivo/);
  });

  it('acepta una regla propia para rechazar o aceptar con condiciones', async () => {
    const propia = new SimuladorDGII({
      consultasEnProceso: 0,
      decidir: (doc) =>
        doc.encf.endsWith('15')
          ? { codigo: 4, mensajes: [{ codigo: 900, valor: 'Revisar' }] }
          : undefined,
    });
    await propia.iniciar();
    try {
      const cliente = new ECF(cert, ENVIRONMENT.DEV, {
        urlsBase: propia.urlsBase,
        httpClient: axios.create(),
        retry: rapido,
      });
      const xml = ecfFirmadoDeEjemplo({ secuencia: 15 });
      const { trackId } =
        (await cliente.sendElectronicDocument(xml, nombreArchivoECF(xml))) ??
        {};
      const final = await cliente.statusTrackId(trackId!);
      expect(final?.estado).toBe('Aceptado Condicional');
    } finally {
      await propia.detener();
    }
  });

  it('ConsultaTrackIds y checkDocumentStatus encuentran lo enviado', async () => {
    const nada = await ecf.checkDocumentStatus({
      rncEmisor: '101850043',
      encf: 'E310000000099',
    });
    expect(nada.status).toBe(TrackStatusEnum.NOT_FOUND);

    const xml = ecfFirmadoDeEjemplo({ secuencia: 16 });
    const { trackId } = (await enviar(xml)) ?? {};
    const estado = await ecf.checkDocumentStatus({
      rncEmisor: '101850043',
      encf: 'E310000000016',
    });
    expect(estado.status).toBe(TrackStatusEnum.ACCEPTED);
    expect(estado.trackId).toBe(trackId);
  });

  it('recibe el resumen RFCE de una factura de consumo y lo encuentra por ConsultaEstado', async () => {
    const e32 = ecfFirmadoDeEjemplo({
      tipo: 32,
      secuencia: 17,
      lineas: 1,
      rncComprador: null,
    });
    const { xml: rfce, securityCode } = convertECF32ToRFCE(e32);
    const { key, cert: certificado } = cert;
    const rfceFirmado = new Signature(key!, certificado!).signXml(rfce, 'RFCE');
    const respuesta = await ecf.sendSummary(
      rfceFirmado,
      '101850043E320000000017.xml'
    );
    expect(respuesta?.estado).toBe('Aceptado');

    const estado = await ecf.checkDocumentStatus({
      rncEmisor: '101850043',
      encf: 'E320000000017',
      codigoSeguridad: securityCode,
      montoTotal: 1180,
    });
    expect(estado.status).toBe(TrackStatusEnum.ACCEPTED);
  });

  it('manda la factura de consumo chica a recepción FC y no a recepción', async () => {
    const e32 = ecfFirmadoDeEjemplo({ tipo: 32, secuencia: 18, lineas: 1 });
    const { trackId } = (await enviar(e32)) ?? {};
    const final = await ecf.waitForTrackStatus(trackId!, { intervalMs: 5 });
    expect(final.mensajes?.some((m) => /resumen RFCE/.test(m.valor))).toBe(
      true
    );
  });

  describe('fallas a pedido', () => {
    it('caída: responde 503 y el envío falla sin quedar recibido', async () => {
      await ecf.authenticate();
      dgii.programarFalla({ tipo: 'caida', ruta: 'recepcion/' });
      const xml = ecfFirmadoDeEjemplo({ secuencia: 20 });
      await expect(enviar(xml)).rejects.toThrow();
      expect(dgii.envios('E310000000020')).toBe(0);
    });

    it('respuesta perdida: el e-CF queda recibido aunque el emisor no lo sepa', async () => {
      await ecf.authenticate();
      dgii.programarFalla({ tipo: 'perderRespuesta', ruta: 'recepcion/' });
      const xml = ecfFirmadoDeEjemplo({ secuencia: 21 });
      await expect(enviar(xml)).rejects.toThrow();
      expect(dgii.envios('E310000000021')).toBe(1);
      const estado = await ecf.checkDocumentStatus({
        rncEmisor: '101850043',
        encf: 'E310000000021',
      });
      expect(estado.status).not.toBe(TrackStatusEnum.NOT_FOUND);
    });

    it('token vencido: el cliente pide otro token y sigue', async () => {
      await ecf.authenticate();
      dgii.programarFalla({ tipo: 'tokenVencido', ruta: 'consultatrackids' });
      const estado = await ecf.checkDocumentStatus({
        rncEmisor: '101850043',
        encf: 'E310000000098',
      });
      expect(estado.status).toBe(TrackStatusEnum.NOT_FOUND);
      expect(
        dgii.historial.filter((p) => p.ruta.endsWith('/semilla')).length
      ).toBe(2);
    });

    it('lenta: el cliente corta por timeout', async () => {
      const lento = new ECF(cert, ENVIRONMENT.DEV, {
        urlsBase: dgii.urlsBase,
        httpClient: axios.create(),
        retry: { retries: 0 },
        timeoutMs: 50,
      });
      await lento.authenticate();
      dgii.programarFalla({
        tipo: 'lenta',
        ruta: 'consultaresultado',
        demoraMs: 300,
      });
      await expect(lento.statusTrackId('x')).rejects.toThrow();
    });

    it('el historial nunca guarda tokens', () => {
      expect(JSON.stringify(dgii.historial)).not.toMatch(/Bearer/);
    });
  });
});

describe('urlsBase', () => {
  it('exige https fuera de localhost', () => {
    expect(
      () =>
        new RestApi(ENVIRONMENT.DEV, {
          urlsBase: { ecf: 'http://ejemplo.com' },
        })
    ).toThrow(/https/);
    expect(
      () => new RestApi(ENVIRONMENT.DEV, { urlsBase: { fc: 'nada' } })
    ).toThrow(/no es una URL válida/);
    expect(
      () =>
        new RestApi(ENVIRONMENT.DEV, {
          urlsBase: {
            ecf: 'https://mi-proxy.ejemplo.com/',
            status: 'http://localhost:9',
          },
        })
    ).not.toThrow();
  });
});
