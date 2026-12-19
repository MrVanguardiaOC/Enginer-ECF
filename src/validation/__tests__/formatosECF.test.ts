import fs from 'fs';
import path from 'path';
import { DOMParser } from '@xmldom/xmldom';
import {
  EstadoAprobacionComercial,
  crearAnulacionENCF,
  crearAprobacionComercial,
} from '..';
import {
  NoReceivedCode,
  ReceivedStatus,
  SenderReceiver,
} from '../../senderReceiver/SenderReceiver';
import { convertECF32ToRFCE } from '../../utils/convertECF32ToRFCE';

const valor = (xml: string, tag: string) =>
  new DOMParser().parseFromString(xml, 'text/xml').getElementsByTagName(tag)[0]
    ?.textContent;

describe('Aprobación comercial contra el Formato ACECF v1.0', () => {
  const base = {
    rncEmisor: '101850043',
    encf: 'E310000000001',
    fechaEmision: '01-12-2026',
    rncComprador: '131246796',
    estado: EstadoAprobacionComercial.APROBADO,
    fecha: new Date('2026-12-17T16:00:00Z'),
  };

  it('escribe el monto con dos decimales exactos, como pide el XSD', () => {
    expect(
      valor(
        crearAprobacionComercial({ ...base, montoTotal: 1500 }),
        'MontoTotal'
      )
    ).toBe('1500.00');
    expect(
      valor(
        crearAprobacionComercial({ ...base, montoTotal: '1180.5' }),
        'MontoTotal'
      )
    ).toBe('1180.50');
  });

  it('rechaza montos con más de dos decimales y fechas que no existen', () => {
    expect(() =>
      crearAprobacionComercial({ ...base, montoTotal: 10.555 })
    ).toThrow('dos decimales');
    expect(() =>
      crearAprobacionComercial({
        ...base,
        montoTotal: 10,
        fechaEmision: '31-02-2026',
      })
    ).toThrow('fecha real');
  });

  it('no deja un motivo de rechazo de más de 250 caracteres', () => {
    expect(() =>
      crearAprobacionComercial({
        ...base,
        montoTotal: 10,
        estado: EstadoAprobacionComercial.RECHAZADO,
        motivoRechazo: 'x'.repeat(251),
      })
    ).toThrow('hasta 250');
  });
});

describe('Acuse de recibo contra el Formato ARECF v1.0', () => {
  const sr = new SenderReceiver();
  const ecf = fs.readFileSync(
    path.resolve(
      __dirname,
      '../../senderReceiver/__tests__/sample/invoice_received.xml'
    ),
    'utf8'
  );

  it('un acuse recibido no lleva código de motivo', () => {
    const xml = sr.getECFDataFromXML(
      ecf,
      '130862346',
      ReceivedStatus['e-CF Recibido'],
      NoReceivedCode['Envío duplicado']
    );
    expect(valor(xml, 'Estado')).toBe('0');
    expect(xml).not.toContain('CodigoMotivoNoRecibido');
    expect(valor(xml, 'RNCComprador')).toBe('130862346');
  });

  it('un acuse no recibido exige el código del motivo', () => {
    expect(() =>
      sr.getECFDataFromXML(ecf, '130862346', ReceivedStatus['e-CF No Recibido'])
    ).toThrow('código del motivo');
    const xml = sr.getECFDataFromXML(
      ecf,
      '130862346',
      ReceivedStatus['e-CF No Recibido'],
      NoReceivedCode['Error de Firma Digital']
    );
    expect(valor(xml, 'CodigoMotivoNoRecibido')).toBe('2');
  });

  it('el RNCComprador del acuse es el del receptor que lo emite', () => {
    const xml = sr.getECFDataFromXML(
      ecf,
      '101850043',
      ReceivedStatus['e-CF Recibido']
    );
    expect(valor(xml, 'Estado')).toBe('1');
    expect(valor(xml, 'CodigoMotivoNoRecibido')).toBe('4');
    expect(valor(xml, 'RNCComprador')).toBe('101850043');
  });
});

describe('Anulación de e-NCF contra el Formato ANECF v1.0', () => {
  it('agrupa por tipo, numera las líneas y cuenta como el ejemplo del formato', () => {
    const xml = crearAnulacionENCF({
      rncEmisor: '101850043',
      fecha: new Date('2026-12-17T16:00:00Z'),
      rangos: [
        { desde: 'E440000000010', hasta: 'E440000000046' },
        { desde: 'E310000000005', hasta: 'E310000000050' },
        { desde: 'E310000000001' },
      ],
    });
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const anulaciones = doc.getElementsByTagName('Anulacion');
    expect(anulaciones).toHaveLength(2);
    expect(anulaciones[0].getElementsByTagName('TipoeCF')[0].textContent).toBe(
      '31'
    );
    expect(
      anulaciones[0].getElementsByTagName('CantidadeNCFAnulados')[0].textContent
    ).toBe('47');
    expect(
      anulaciones[1].getElementsByTagName('CantidadeNCFAnulados')[0].textContent
    ).toBe('37');
    expect(
      anulaciones[0].getElementsByTagName('SecuenciaeNCFDesde')[0].textContent
    ).toBe('E310000000001');
    expect(
      doc
        .getElementsByTagName('Encabezado')[0]
        .getElementsByTagName('CantidadeNCFAnulados')[0].textContent
    ).toBe('84');
    expect(valor(xml, 'FechaHoraAnulacioneNCF')).toBe('17-12-2026 12:00:00');
    expect(valor(xml, 'Version')).toBe('1.0');
  });

  it('junta los problemas: tipos distintos, orden al revés y cruces', () => {
    expect(() =>
      crearAnulacionENCF({
        rncEmisor: '123',
        rangos: [
          { desde: 'E310000000001', hasta: 'E320000000002' },
          { desde: 'E310000000009', hasta: 'E310000000003' },
          { desde: 'E340000000001', hasta: 'E340000000010' },
          { desde: 'E340000000005', hasta: 'E340000000020' },
          { desde: 'X1' },
        ],
      })
    ).toThrow(/emisor.*tipos distintos.*mayor que.*no es válido.*se cruzan/);
    expect(() =>
      crearAnulacionENCF({ rncEmisor: '101850043', rangos: [] })
    ).toThrow('No hay rangos');
  });
});

describe('RFCE contra el Formato RFCE v1.0', () => {
  it('no resume una factura de consumo de RD$250,000 o más', () => {
    const ecf32 = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../utils/__tests__/sample/convertion/signedECF32.xml'
      ),
      'utf8'
    );
    const grande = ecf32.replace(
      /<MontoTotal>[^<]*<\/MontoTotal>/,
      '<MontoTotal>250000.00</MontoTotal>'
    );
    expect(() => convertECF32ToRFCE(grande)).toThrow('menores de RD$250,000');
  });
});
