import fs from 'fs';
import path from 'path';
import axios, { AxiosError } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { validateXMLCertificate } from '../validateXMLCertificate';
import { tieneDoctype } from '../xmlSeguro';
import { SenderReceiver, ReceivedStatus } from '../../senderReceiver';
import { DgiiApiError, toDgiiApiError } from '../../networking/DgiiApiError';
import { editXmlValue } from '../editXmlValue';
import {
  getCurrentFormattedDateTime,
  getCurrentFormattedDate,
} from '../getCurrentFormattedDateTime';
import { transformeLowercasePayloadToCamelcase } from '../customTransformers';
import { convertECF32ToRFCE } from '../convertECF32ToRFCE';
import {
  generateACECFXml,
  genrateACECFXml,
  getCommercialApprovalData,
} from '../../certification/commercialApproval';

describe('Correcciones de la revisión', () => {
  it('la medianoche sale como 00 y no como 24', () => {
    // 04:05 UTC es 00:05 en Santo Domingo
    const medianoche = new Date('2026-01-01T04:05:09Z');
    expect(getCurrentFormattedDateTime(medianoche)).toBe('01-01-2026 00:05:09');
    expect(getCurrentFormattedDate(medianoche)).toBe('01-01-2026');
  });

  it('editXmlValue reemplaza todo el contenido del elemento', () => {
    const xml = '<a><b>viejo<!--nota-->resto</b></a>';
    expect(editXmlValue(xml, 'b', 'nuevo')).toBe('<a><b>nuevo</b></a>');
    expect(editXmlValue('<a><b/></a>', 'b', 'x')).toBe('<a><b>x</b></a>');
    expect(() => editXmlValue(xml, 'c', 'x')).toThrow(
      'No se encontró el elemento c'
    );
  });

  it('el transformador ya no escribe en la consola y avisa por callback', () => {
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const desconocidas: string[] = [];
    const salida = transformeLowercasePayloadToCamelcase(
      { ecf: { encabezado: { version: '1.0' }, campoRaro: 1 } },
      undefined,
      { onUnknownKey: (k) => desconocidas.push(k) }
    );
    expect(salida.ECF.Encabezado.Version).toBe('1.0');
    expect(desconocidas).toEqual(['campoRaro']);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('el RFCE explica el error cuando no le pasan un e-CF 32', () => {
    expect(() => convertECF32ToRFCE('<RFCE/>')).toThrow('El XML no es un e-CF');
    expect(() =>
      convertECF32ToRFCE(
        '<ECF><Encabezado><IdDoc><TipoeCF>31</TipoeCF></IdDoc></Encabezado></ECF>'
      )
    ).toThrow('Solo un e-CF 32');
  });

  it('la aprobación comercial usa la fecha del CSV, el motivo de rechazo y quita el BOM', async () => {
    const datos = await getCommercialApprovalData(
      path.resolve(__dirname, '../../certification/__tests__/data/ACEEECF.csv')
    );
    expect(datos[0].Version).toBe('1.0');

    const [aprobada] = generateACECFXml(datos.slice(0, 1));
    expect(aprobada.xml).toContain(
      '<FechaHoraAprobacionComercial>13-11-2023 16:35:54</FechaHoraAprobacionComercial>'
    );
    expect(aprobada.xml).not.toContain('DetalleMotivoRechazo');

    const [rechazada] = generateACECFXml(
      [
        {
          ...datos[0],
          Estado: '2',
          DetalleMotivoRechazo: 'Monto incorrecto',
          FechaHoraAprobacionComercial: '',
        },
      ],
      new Date('2026-12-17T16:00:00Z')
    );
    expect(rechazada.xml).toContain(
      '<DetalleMotivoRechazo>Monto incorrecto</DetalleMotivoRechazo>'
    );
    expect(rechazada.xml).toContain(
      '<FechaHoraAprobacionComercial>17-12-2026 12:00:00</FechaHoraAprobacionComercial>'
    );
    expect(genrateACECFXml).toBe(generateACECFXml);
  });
});

describe('seguridad', () => {
  const muestra = () =>
    fs.readFileSync(
      path.resolve(__dirname, './sample/130359334E310000008928.xml'),
      'utf8'
    );

  it('la muestra firmada sigue siendo válida', () => {
    expect(validateXMLCertificate(muestra(), { silent: true }).isValid).toBe(
      true
    );
  });

  it('rechaza un documento con dos firmas (signature wrapping)', () => {
    const xml = muestra();
    const firma = xml.slice(xml.indexOf('<Signature'), xml.indexOf('</ECF>'));
    const envuelto = xml.replace(
      '<Encabezado>',
      `<Encabezado><Extra>${firma}</Extra>`
    );
    const r = validateXMLCertificate(envuelto, { silent: true });
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('exactly one Signature');
  });

  it('rechaza una firma que no cubre el documento completo', () => {
    const r = validateXMLCertificate(
      muestra().replace('<Reference URI="">', '<Reference URI="#otro">'),
      { silent: true }
    );
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('URI');
  });

  it('rechaza XML con DOCTYPE en el receptor', () => {
    const sr = new SenderReceiver();
    const xml =
      '<?xml version="1.0"?><!DOCTYPE ECF [<!ENTITY x "y">]><ECF><Encabezado/></ECF>';
    expect(() =>
      sr.getECFDataFromXML(xml, '131246796', ReceivedStatus['e-CF Recibido'])
    ).toThrow('DOCTYPE');
    expect(() => sr.parseBody(xml)).toThrow('DOCTYPE');
    expect(tieneDoctype(xml)).toBe(true);
    expect(tieneDoctype(muestra())).toBe(false);
  });

  it('no deja el token en el error de una petición fallida', async () => {
    const instancia = axios.create();
    const mock = new MockAdapter(instancia);
    mock.onGet('/x').reply(500, { mensaje: 'falla' });
    let capturado: unknown;
    try {
      await instancia.get('/x', {
        headers: { Authorization: 'Bearer secreto-123' },
      });
    } catch (e) {
      capturado = toDgiiApiError(e);
    }
    const err = capturado as DgiiApiError & { cause?: AxiosError };
    expect(err).toBeInstanceOf(DgiiApiError);
    const texto = JSON.stringify({
      config: err.cause?.config,
      response: err.cause?.response?.config,
      error: err,
    });
    expect(texto).not.toContain('secreto-123');
    expect(err.cause?.request).toBeUndefined();
  });
});
