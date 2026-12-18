import fs from 'fs';
import path from 'path';
import { inflateSync } from 'zlib';
import {
  extraerDatosImpresion,
  generarRepresentacionImpresa,
  urlCodigoQR,
  formatearMonto,
} from '..';
import { ENVIRONMENT } from '../../networking';
import { getCodeSixDigitfromSignature } from '../../utils';
import { ecfDeEjemplo, ecfFirmadoDeEjemplo } from '../../test_cert/ecfEjemplo';

/** Guarda el PDF para revisarlo a ojo cuando se corre con SALIDA_PDF=carpeta. */
const guardar = (nombre: string, pdf: Buffer) => {
  const carpeta = process.env.SALIDA_PDF;
  if (carpeta) fs.writeFileSync(path.join(carpeta, nombre), pdf);
};

/** Cuenta las páginas de un PDF. */
const paginas = (pdf: Buffer): number =>
  (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

/** Texto de los flujos del PDF (descomprimidos), para buscar lo que se escribió. */
const textoPDF = (pdf: Buffer): string => {
  const crudo = pdf.toString('latin1');
  const partes: string[] = [];
  const patron = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = patron.exec(crudo))) {
    const inicio = m.index + m[0].length;
    const fin = crudo.indexOf('endstream', inicio);
    try {
      partes.push(inflateSync(pdf.subarray(inicio, fin)).toString('latin1'));
    } catch {
      // flujo sin comprimir o imagen
    }
  }
  // pdfkit escribe cada línea como [<hex> kerning <hex> ...] TJ: se juntan
  // los pedazos en hexadecimal y se ignoran los números del kerning.
  const lineas: string[] = [];
  for (const arreglo of partes.join('\n').matchAll(/\[([^\]]*)\]\s*TJ/g)) {
    const pedazos = [...arreglo[1].matchAll(/<([0-9a-fA-F]*)>/g)];
    lineas.push(
      pedazos.map((p) => Buffer.from(p[1], 'hex').toString('latin1')).join('')
    );
  }
  return lineas.join('\n');
};

describe('representación impresa', () => {
  const firmado = ecfFirmadoDeEjemplo({ lineas: 4 });

  it('lee los datos del e-CF firmado', () => {
    const datos = extraerDatosImpresion(firmado);
    expect(datos).toMatchObject({
      tipo: 31,
      nombreTipo: 'Factura de Crédito Fiscal Electrónica',
      encf: 'E310000000001',
      fechaEmision: '15-12-2026',
      fechaVencimientoSecuencia: '31-12-2027',
      fechaFirma: '15-12-2026 10:30:00',
      esConsumoMenor250k: false,
      emisor: { rnc: '101850043', nombreComercial: 'Tienda de Prueba' },
      comprador: { rnc: '131246796' },
    });
    expect(datos.items).toHaveLength(4);
    expect(datos.items[3].indicadorFacturacion).toBe(4);
    expect(datos.codigoSeguridad).toBe(getCodeSixDigitfromSignature(firmado));
    expect(datos.codigoSeguridad).toHaveLength(6);
    // 3 gravadas (1x1000 + 2x1000 + 3x1000) + 1 exenta (1x1000) + 18 % de ITBIS
    expect(datos.totales).toMatchObject({
      montoGravadoTotal: 6000,
      montoExento: 1000,
      totalITBIS: 1080,
      montoTotal: 8080,
    });
  });

  it('no imprime un e-CF sin firmar', () => {
    expect(() => extraerDatosImpresion(ecfDeEjemplo())).toThrow(
      /no está firmado/
    );
  });

  it('no imprime otra cosa que un ECF ni XML con DOCTYPE', () => {
    expect(() => extraerDatosImpresion('<RFCE><x/></RFCE>')).toThrow(/<RFCE>/);
    expect(() =>
      extraerDatosImpresion('<!DOCTYPE x [<!ENTITY a "b">]><ECF/>')
    ).toThrow(/DOCTYPE/);
  });

  it('arma la URL del QR de un e-CF con el formato de la DGII', () => {
    const datos = extraerDatosImpresion(firmado);
    const url = new URL(urlCodigoQR(datos, ENVIRONMENT.DEV));
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://ecf.dgii.gov.do/TesteCF/ConsultaTimbre'
    );
    expect([...url.searchParams.keys()]).toEqual([
      'RncEmisor',
      'RncComprador',
      'ENCF',
      'FechaEmision',
      'MontoTotal',
      'FechaFirma',
      'CodigoSeguridad',
    ]);
    expect(url.searchParams.get('MontoTotal')).toBe('8080.00');
    expect(url.searchParams.get('FechaFirma')).toBe('15-12-2026 10:30:00');
    expect(url.searchParams.get('CodigoSeguridad')).toBe(datos.codigoSeguridad);
  });

  it('usa la URL corta de factura de consumo para un e-CF 32 menor de RD$250,000', () => {
    const consumo = extraerDatosImpresion(
      ecfFirmadoDeEjemplo({ tipo: 32, precio: 100, rncComprador: null })
    );
    expect(consumo.esConsumoMenor250k).toBe(true);
    const url = new URL(urlCodigoQR(consumo, ENVIRONMENT.PROD));
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://fc.dgii.gov.do/eCF/ConsultaTimbreFC'
    );
    expect([...url.searchParams.keys()]).toEqual([
      'RncEmisor',
      'ENCF',
      'MontoTotal',
      'CodigoSeguridad',
    ]);
  });

  it('codifica un código de seguridad con + y / para que no se rompa la consulta', () => {
    const datos = {
      ...extraerDatosImpresion(firmado),
      codigoSeguridad: 'a+b/c=',
    };
    expect(urlCodigoQR(datos, ENVIRONMENT.DEV)).toContain(
      'CodigoSeguridad=a%2Bb%2Fc%3D'
    );
  });

  it('omite el RNC del comprador en gastos menores (43)', () => {
    const datos = extraerDatosImpresion(ecfFirmadoDeEjemplo({ tipo: 43 }));
    expect(urlCodigoQR(datos, ENVIRONMENT.DEV)).not.toContain('RncComprador');
  });

  it('genera un PDF carta con el e-NCF, el código de seguridad y la fecha de firma', async () => {
    const pdf = await generarRepresentacionImpresa(firmado, {
      ambiente: ENVIRONMENT.DEV,
      leyenda: 'Gracias por su compra.',
      creadoEn: new Date('2026-12-15T14:30:00Z'),
    });
    guardar('carta.pdf', pdf);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(paginas(pdf)).toBe(1);
    const texto = textoPDF(pdf);
    const datos = extraerDatosImpresion(firmado);
    expect(texto).toContain('E310000000001');
    expect(texto).toContain(datos.codigoSeguridad);
    expect(texto).toContain('15-12-2026 10:30:00');
    expect(texto).toContain('8,080.00');
    expect(texto).toContain('Gracias por su compra.');
  });

  it('reparte un detalle largo en varias páginas con "Página X de Y"', async () => {
    const pdf = await generarRepresentacionImpresa(
      ecfFirmadoDeEjemplo({ lineas: 60 }),
      { ambiente: ENVIRONMENT.DEV, formato: 'a4' }
    );
    guardar('varias-paginas.pdf', pdf);
    const total = paginas(pdf);
    expect(total).toBeGreaterThan(1);
    const texto = textoPDF(pdf);
    expect(texto).toContain(`gina 1 de ${total}`);
    expect(texto).toContain(`gina ${total} de ${total}`);
  });

  it('usa rollo de 80 mm para la factura de consumo menor de RD$250,000', async () => {
    const pdf = await generarRepresentacionImpresa(
      ecfFirmadoDeEjemplo({ tipo: 32, precio: 250, rncComprador: null }),
      { ambiente: ENVIRONMENT.PROD }
    );
    guardar('rollo80.pdf', pdf);
    const caja = pdf
      .toString('latin1')
      .match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    expect(Number(caja?.[1])).toBeCloseTo(226.77, 1);
    expect(Number(caja?.[2])).toBeLessThan(1000);
  });

  it('marca el envío diferido al pie', async () => {
    const pdf = await generarRepresentacionImpresa(
      ecfFirmadoDeEjemplo({ diferido: true }),
      { ambiente: ENVIRONMENT.DEV }
    );
    expect(textoPDF(pdf)).toMatch(/env.o diferido/);
  });

  it('pide el ambiente, porque de él depende el QR', async () => {
    await expect(
      generarRepresentacionImpresa(firmado, {} as never)
    ).rejects.toThrow(/ambiente/);
  });

  it('formatea montos con miles y dos decimales', () => {
    expect(formatearMonto(1234567.5)).toBe('1,234,567.50');
  });
});
