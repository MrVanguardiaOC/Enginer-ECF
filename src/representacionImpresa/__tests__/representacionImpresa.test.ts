import fs from 'fs';
import path from 'path';
import { inflateSync } from 'zlib';
import {
  extraerDatosImpresion,
  generarRepresentacionImpresa,
  urlCodigoQR,
  codificarCodigoSeguridad,
  crearCodigoQR,
  VERSION_QR_DGII,
  LEYENDA_CONTINGENCIA,
  leyendaDocumentoSinECF,
  formatearMonto,
  leyendaDestino,
  textoLineaDetalle,
  CODIGOS_MODIFICACION,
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
      'https://ecf.dgii.gov.do/testecf/consultatimbre'
    );
    expect([...url.searchParams.keys()]).toEqual([
      'rncemisor',
      'rnccomprador',
      'encf',
      'fechaemision',
      'montototal',
      'fechafirma',
      'codigoseguridad',
    ]);
    expect(url.searchParams.get('montototal')).toBe('8080.00');
    expect(url.searchParams.get('fechafirma')).toBe('15-12-2026 10:30:00');
    expect(url.searchParams.get('codigoseguridad')).toBe(datos.codigoSeguridad);
    expect(url.search).toContain('%2010:30:00');
  });

  it('codifica el código de seguridad con la tabla de la DGII y usa QR versión 8', () => {
    expect(codificarCodigoSeguridad('a-b.c_d+e/f')).toBe(
      'a%2Db%2Ec%5Fd%2Be%2Ff'
    );
    expect(codificarCodigoSeguridad('dcp79q')).toBe('dcp79q');
    const corta =
      'https://fc.dgii.gov.do/testecf/consultatimbrefc?rncemisor=131880738&encf=E320000000064&montototal=6225.09&codigoseguridad=uabnyh';
    expect(crearCodigoQR(corta).version).toBe(VERSION_QR_DGII);
    // Una URL que no cabe en la versión 8 usa la menor que la contenga
    expect(crearCodigoQR(`${corta}${'x'.repeat(120)}`).version).toBeGreaterThan(
      8
    );
  });

  it('usa la URL corta de factura de consumo para un e-CF 32 menor de RD$250,000', () => {
    const consumo = extraerDatosImpresion(
      ecfFirmadoDeEjemplo({ tipo: 32, precio: 100, rncComprador: null })
    );
    expect(consumo.esConsumoMenor250k).toBe(true);
    const url = new URL(urlCodigoQR(consumo, ENVIRONMENT.PROD));
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://fc.dgii.gov.do/ecf/consultatimbrefc'
    );
    expect([...url.searchParams.keys()]).toEqual([
      'rncemisor',
      'encf',
      'montototal',
      'codigoseguridad',
    ]);
  });

  it('codifica un código de seguridad con + y / para que no se rompa la consulta', () => {
    const datos = {
      ...extraerDatosImpresion(firmado),
      codigoSeguridad: 'a+b/c=',
    };
    expect(urlCodigoQR(datos, ENVIRONMENT.DEV)).toContain(
      'codigoseguridad=a%2Bb%2Fc%3D'
    );
  });

  // La DGII respondió a una consulta (diciembre 2026) que el QR debe contener
  // RncEmisor, ENCF y RncComprador. Se revisa en cada tipo que tiene RNC del
  // comprador, con esos nombres exactos.
  it.each([31, 33, 34, 41, 44, 45, 46] as const)(
    'el QR del tipo %i lleva RncEmisor, ENCF y RncComprador',
    (tipo) => {
      const datos = extraerDatosImpresion(
        ecfFirmadoDeEjemplo({ tipo, secuencia: 7 })
      );
      const url = new URL(urlCodigoQR(datos, ENVIRONMENT.DEV));
      expect(url.searchParams.get('rncemisor')).toBe('101850043');
      expect(url.searchParams.get('encf')).toBe(datos.encf);
      expect(url.searchParams.get('rnccomprador')).toBe('131246796');
    }
  );

  it('el QR de un consumo de RD$250,000 o más lleva el RNC del comprador', () => {
    const datos = extraerDatosImpresion(
      ecfFirmadoDeEjemplo({ tipo: 32, precio: 250000, secuencia: 8 })
    );
    expect(datos.esConsumoMenor250k).toBe(false);
    const url = new URL(urlCodigoQR(datos, ENVIRONMENT.DEV));
    expect(url.searchParams.get('rnccomprador')).toBe('131246796');
  });

  it('omite el RNC del comprador en gastos menores (43)', () => {
    const datos = extraerDatosImpresion(ecfFirmadoDeEjemplo({ tipo: 43 }));
    expect(urlCodigoQR(datos, ENVIRONMENT.DEV)).not.toContain('rnccomprador');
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
    expect(textoPDF(pdf)).toMatch(/modalidad Env.o Diferido/);
    expect(textoPDF(pdf)).toMatch(/veinticuatro\s+\(24\)\s+horas/);
  });

  it('imprime la leyenda de contingencia de la DGII', async () => {
    const pdf = await generarRepresentacionImpresa(ecfFirmadoDeEjemplo(), {
      ambiente: ENVIRONMENT.DEV,
      contingencia: true,
    });
    expect(textoPDF(pdf)).toMatch(/modalidad de Contingencia/);
    expect(textoPDF(pdf)).toMatch(/setenta\s+y\s+dos\s+\(72\)\s+horas/);
    expect(LEYENDA_CONTINGENCIA).toMatch(
      /^e-CF emitido en modalidad de Contingencia/
    );
    expect(leyendaDocumentoSinECF('https://mi-empresa.do/ecf')).toMatch(
      /^Documento no válido para fines fiscales/
    );
  });

  it('imprime la abreviatura de la unidad de medida (Tabla IV)', async () => {
    const pdf = await generarRepresentacionImpresa(ecfFirmadoDeEjemplo(), {
      ambiente: ENVIRONMENT.DEV,
      formato: 'carta',
    });
    expect(textoPDF(pdf)).toMatch(/UND/);
  });

  it('pone la "E" a la izquierda del ítem exento y el código del ítem (Decreto 254-06, art. 8.1)', async () => {
    const datos = extraerDatosImpresion(
      ecfFirmadoDeEjemplo({ lineas: 4, codigos: true })
    );
    expect(datos.items[0].codigo).toBe('COD-1');
    expect(textoLineaDetalle(datos.items[3])).toBe(
      'E COD-4 · Servicio exento número 4'
    );
    expect(textoLineaDetalle(datos.items[0])).toMatch(/^COD-1 · Art/);
    const pdf = await generarRepresentacionImpresa(
      ecfFirmadoDeEjemplo({ lineas: 4, codigos: true }),
      { ambiente: ENVIRONMENT.DEV }
    );
    expect(textoPDF(pdf)).toContain('E COD-4');
    const rollo = await generarRepresentacionImpresa(
      ecfFirmadoDeEjemplo({
        tipo: 32,
        lineas: 4,
        precio: 250,
        rncComprador: null,
      }),
      { ambiente: ENVIRONMENT.DEV }
    );
    expect(textoPDF(rollo)).toContain('E Servicio exento');
  });

  it('imprime original o copia en crédito fiscal y notas (Decreto 254-06, art. 9)', async () => {
    expect(leyendaDestino(31)).toBe('Original para el adquirente o usuario');
    expect(leyendaDestino(34, 'emisor')).toBe(
      'Copia para el emisor o vendedor'
    );
    expect(leyendaDestino(31, false)).toBeUndefined();
    expect(leyendaDestino(32)).toBeUndefined();
    expect(leyendaDestino(43)).toBeUndefined();

    const original = textoPDF(
      await generarRepresentacionImpresa(firmado, { ambiente: ENVIRONMENT.DEV })
    );
    expect(original).toContain('Original para el adquirente o usuario');
    const copia = textoPDF(
      await generarRepresentacionImpresa(firmado, {
        ambiente: ENVIRONMENT.DEV,
        copia: 'emisor',
      })
    );
    expect(copia).toContain('Copia para el emisor o vendedor');
    const consumo = textoPDF(
      await generarRepresentacionImpresa(
        ecfFirmadoDeEjemplo({ tipo: 32, precio: 250, rncComprador: null }),
        { ambiente: ENVIRONMENT.DEV }
      )
    );
    expect(consumo).not.toContain('adquirente');
  });

  it('imprime el e-NCF modificado con su fecha en una nota', async () => {
    const nota = ecfFirmadoDeEjemplo({ tipo: 34 });
    expect(extraerDatosImpresion(nota).referencia).toMatchObject({
      ncfModificado: 'E310000000001',
      fechaNCFModificado: '10-12-2026',
    });
    const texto = textoPDF(
      await generarRepresentacionImpresa(nota, { ambiente: ENVIRONMENT.DEV })
    );
    expect(texto).toContain('E310000000001 del 10-12-2026');
  });

  it('pide el ambiente, porque de él depende el QR', async () => {
    await expect(
      generarRepresentacionImpresa(firmado, {} as never)
    ).rejects.toThrow(/ambiente/);
  });

  it('imprime el código de modificación en palabras y los datos del ISC (Informe Técnico §18)', () => {
    expect(CODIGOS_MODIFICACION['3']).toBe('Corrige montos del NCF modificado');
    expect(CODIGOS_MODIFICACION['4']).toMatch(/contingencia/);
    expect(
      textoLineaDetalle({
        linea: 1,
        nombre: 'Ron',
        cantidad: 1,
        precioUnitario: 500,
        monto: 500,
        gradosAlcohol: 40,
        precioReferencia: 650,
      })
    ).toBe('Ron · 40 % alc. · PVP 650.00');
  });

  it('formatea montos con miles y dos decimales', () => {
    expect(formatearMonto(1234567.5)).toBe('1,234,567.50');
  });
});
