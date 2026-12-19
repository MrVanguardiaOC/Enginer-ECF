import fs from 'fs';
import path from 'path';
import {
  calcularDigitoRNC,
  crearAprobacionComercial,
  EstadoAprobacionComercial,
  construirENCF,
  desglosarENCF,
  esCedulaValida,
  esENCFValido,
  esRNCValido,
  nombreArchivoECF,
  validarECFAntesDeEnviar,
  validarRNCoCedula,
} from '..';

const muestra = (ruta: string) =>
  fs.readFileSync(path.resolve(__dirname, ruta), 'utf8');

/**
 * Reparte el monto total entre los ítems, en centavos, para que el detalle
 * cuadre con los totales. Si el monto no es un número válido, los ítems van
 * en cero (esas pruebas revisan el monto, no el cuadre).
 */
const montosItems = (monto: string, items: number): string[] => {
  const centavos = /^\d+(\.\d{1,2})?$/.test(monto)
    ? Math.round(Number(monto) * 100)
    : 0;
  return Array.from({ length: items }, (_, i) => {
    const parte = Math.floor(centavos / items);
    return ((i === 0 ? centavos - parte * (items - 1) : parte) / 100).toFixed(
      2
    );
  });
};

/** Ítems exentos (tasa 0 en exportaciones) con el monto repartido. */
const itemsDe = (tipo: string, monto: string, items: number) =>
  montosItems(monto, items)
    .map(
      (m, i) =>
        `<Item><NumeroLinea>${i + 1}</NumeroLinea><IndicadorFacturacion>${tipo === '46' ? 3 : 4}</IndicadorFacturacion><NombreItem>Servicio</NombreItem><IndicadorBienoServicio>2</IndicadorBienoServicio><CantidadItem>1</CantidadItem><PrecioUnitarioItem>${m}</PrecioUnitarioItem><MontoItem>${m}</MontoItem></Item>`
    )
    .join('');

/** Totales que cuadran con `itemsDe`. */
const totalesDe = (tipo: string, monto: string, items: number) => {
  const base = montosItems(monto, items)
    .reduce((a, m) => a + Math.round(Number(m) * 100), 0)
    .toString();
  const valor = (Number(base) / 100).toFixed(2);
  return items === 0
    ? ''
    : tipo === '46'
      ? `<MontoGravadoTotal>${valor}</MontoGravadoTotal><MontoGravadoI3>${valor}</MontoGravadoI3><ITBIS3>0</ITBIS3><TotalITBIS>0.00</TotalITBIS><TotalITBIS3>0.00</TotalITBIS3>`
      : `<MontoExento>${valor}</MontoExento>`;
};

/** e-CF mínimo para las pruebas. Un texto vacío deja fuera ese campo. */
const ecf = ({
  tipo = '31',
  encf = 'E310000000001',
  rncEmisor = '101850043',
  fecha = '01-04-2020',
  rncComprador = '131246796',
  razonComprador = 'CLIENTE SRL',
  monto = '1180.00',
  items = 1,
  firma = false,
  indicador = '',
  referencia = '',
  vencimiento = ['32', '34'].includes(tipo)
    ? ''
    : `31-12-${Number(fecha.slice(-4)) + 1}`,
} = {}) => `<?xml version="1.0" encoding="utf-8"?>
<ECF>
  <Encabezado>
    <Version>1.0</Version>
    <IdDoc><TipoeCF>${tipo}</TipoeCF><eNCF>${encf}</eNCF>${vencimiento ? `<FechaVencimientoSecuencia>${vencimiento}</FechaVencimientoSecuencia>` : ''}${indicador ? `<IndicadorNotaCredito>${indicador}</IndicadorNotaCredito>` : ''}${['41', '43', '47'].includes(tipo) ? '' : '<TipoIngresos>01</TipoIngresos>'}<TipoPago>1</TipoPago></IdDoc>
    <Emisor><RNCEmisor>${rncEmisor}</RNCEmisor><FechaEmision>${fecha}</FechaEmision></Emisor>
    <Comprador>${rncComprador ? `<RNCComprador>${rncComprador}</RNCComprador>` : ''}${razonComprador ? `<RazonSocialComprador>${razonComprador}</RazonSocialComprador>` : ''}</Comprador>
    <Totales>${totalesDe(tipo, monto, items)}<MontoTotal>${monto}</MontoTotal></Totales>
  </Encabezado>
  <DetallesItems>${itemsDe(tipo, monto, items)}</DetallesItems>
  ${referencia ? `<InformacionReferencia>${referencia}</InformacionReferencia>` : ''}
  ${firma ? '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"></Signature>' : ''}
</ECF>`;

const AHORA = new Date('2026-12-17T12:00:00Z');

describe('RNC y cédula', () => {
  it('acepta RNC con dígito verificador correcto', () => {
    expect(esRNCValido('101850043')).toBe(true);
    expect(esRNCValido('1-01-85004-3')).toBe(true);
    expect(esRNCValido('131246796')).toBe(true);
    expect(calcularDigitoRNC('10185004')).toBe(3);
  });

  it('rechaza RNC con dígito malo, letras, largo malo o repetidos', () => {
    expect(esRNCValido('101850042')).toBe(false);
    expect(esRNCValido('1018A0043')).toBe(false);
    expect(esRNCValido('10185004')).toBe(false);
    expect(esRNCValido('111111111')).toBe(false);
  });

  it('valida la cédula con Luhn', () => {
    expect(esCedulaValida('00113918205')).toBe(true);
    expect(esCedulaValida('001-1391820-5')).toBe(true);
    expect(esCedulaValida('00113918204')).toBe(false);
    expect(esCedulaValida('00000000000')).toBe(false);
  });

  it('distingue RNC de cédula por el largo', () => {
    expect(validarRNCoCedula('101850043')).toMatchObject({
      tipo: 'RNC',
      digitoValido: true,
    });
    expect(validarRNCoCedula('00113918205')).toMatchObject({
      tipo: 'CEDULA',
      digitoValido: true,
    });
    expect(validarRNCoCedula('12345')).toMatchObject({ formatoValido: false });
  });
});

describe('e-NCF', () => {
  it('separa tipo y secuencia', () => {
    expect(desglosarENCF('E310000000123')).toEqual({
      encf: 'E310000000123',
      tipo: 31,
      nombreTipo: 'Factura de Crédito Fiscal Electrónica',
      secuencia: 123,
    });
    expect(desglosarENCF('e320000000001')?.tipo).toBe(32);
  });

  it('rechaza formas y tipos que no existen', () => {
    expect(esENCFValido('E3100000001')).toBe(false); // corto
    expect(esENCFValido('B310000000001')).toBe(false); // serie B no es electrónica
    expect(esENCFValido('E350000000001')).toBe(false); // tipo 35 no existe
    expect(esENCFValido('E420000000001')).toBe(false); // tipo 42 no existe
  });

  it('arma el e-NCF y el nombre del archivo', () => {
    expect(construirENCF(31, 1)).toBe('E310000000001');
    expect(() => construirENCF(35, 1)).toThrow();
    expect(() => construirENCF(31, 0)).toThrow();
    expect(() => construirENCF(31, 10_000_000_000)).toThrow();
    expect(nombreArchivoECF('101672919', 'E310000000001')).toBe(
      '101672919E310000000001.xml'
    );
    expect(() => nombreArchivoECF('123', 'E310000000001')).toThrow();
    expect(() => nombreArchivoECF('101672919', 'E31')).toThrow();
  });
});

describe('validarECFAntesDeEnviar', () => {
  it('da por bueno un e-CF 31 completo', () => {
    const r = validarECFAntesDeEnviar(ecf(), { ahora: AHORA });
    expect(r.errores).toEqual([]);
    expect(r.advertencias).toEqual([]);
    expect(r.valido).toBe(true);
    expect(r.destino).toBe('ECF');
    expect(r.nombreArchivo).toBe('101850043E310000000001.xml');
  });

  it('acepta un e-CF real de los ejemplos del proyecto', () => {
    const r = validarECFAntesDeEnviar(
      muestra('../../utils/__tests__/sample/130359334E310000008928.xml'),
      { requiereFirma: true, ahora: AHORA }
    );
    expect(r.errores).toEqual([]);
    expect(r.nombreArchivo).toBe('130359334E310000008928.xml');
  });

  it('detecta XML roto y raíz equivocada', () => {
    expect(validarECFAntesDeEnviar('<ECF><sin cerrar').valido).toBe(false);
    expect(validarECFAntesDeEnviar('<RFCE></RFCE>').errores[0].campo).toBe(
      'ECF'
    );
  });

  it('detecta un tipo que no coincide con el e-NCF', () => {
    const r = validarECFAntesDeEnviar(ecf({ tipo: '32' }), { ahora: AHORA });
    expect(r.errores.map((e) => e.campo)).toContain('Encabezado/IdDoc/TipoeCF');
  });

  it('detecta e-NCF, RNC, fecha y monto malos', () => {
    const r = validarECFAntesDeEnviar(
      ecf({
        encf: 'E31000001',
        rncEmisor: '12AB',
        fecha: '31-02-2026',
        monto: 'mil',
      }),
      { ahora: AHORA }
    );
    const campos = r.errores.map((e) => e.campo);
    expect(campos).toEqual(
      expect.arrayContaining([
        'Encabezado/IdDoc/eNCF',
        'Encabezado/Emisor/RNCEmisor',
        'Encabezado/Emisor/FechaEmision',
        'Encabezado/Totales/MontoTotal',
      ])
    );
    expect(r.nombreArchivo).toBeUndefined();
  });

  it('pide RNC del comprador en crédito fiscal', () => {
    const r = validarECFAntesDeEnviar(ecf({ rncComprador: '' }), {
      ahora: AHORA,
    });
    expect(r.errores.map((e) => e.campo)).toContain(
      'Encabezado/Comprador/RNCComprador'
    );
  });

  it('manda la factura de consumo pequeña como RFCE', () => {
    const r = validarECFAntesDeEnviar(
      ecf({
        tipo: '32',
        encf: 'E320000000001',
        rncComprador: '',
        razonComprador: '',
        monto: '249999.99',
      }),
      { ahora: AHORA }
    );
    expect(r.valido).toBe(true);
    expect(r.destino).toBe('RFCE');
  });

  it('pide comprador en consumo de RD$250,000 o más', () => {
    const r = validarECFAntesDeEnviar(
      ecf({
        tipo: '32',
        encf: 'E320000000001',
        rncComprador: '',
        razonComprador: '',
        monto: '250000',
      }),
      { ahora: AHORA }
    );
    expect(r.destino).toBe('ECF');
    expect(r.errores.map((e) => e.campo)).toContain('Encabezado/Comprador');
    expect(r.advertencias.map((e) => e.campo)).toContain(
      'Encabezado/Comprador/RazonSocialComprador'
    );
  });

  it('advierte dígito verificador malo y fecha futura sin bloquear', () => {
    const r = validarECFAntesDeEnviar(
      ecf({ rncEmisor: '101850042', fecha: '01-01-2030' }),
      { ahora: AHORA }
    );
    expect(r.valido).toBe(true);
    expect(r.advertencias.map((e) => e.campo)).toEqual([
      'Encabezado/Emisor/RNCEmisor',
      'Encabezado/Emisor/FechaEmision',
    ]);
  });

  it('pide la fecha de vencimiento de la secuencia salvo en 32 y 34', () => {
    const VENCE = 'Encabezado/IdDoc/FechaVencimientoSecuencia';
    const sinVence = validarECFAntesDeEnviar(ecf({ vencimiento: '' }), {
      ahora: AHORA,
    });
    expect(sinVence.errores.map((e) => e.campo)).toEqual([VENCE]);

    const consumo = validarECFAntesDeEnviar(
      ecf({ tipo: '32', encf: 'E320000000001', monto: '100.00' }),
      { ahora: AHORA }
    );
    expect(consumo.errores).toEqual([]);
    expect(consumo.advertencias).toEqual([]);

    const consumoConVence = validarECFAntesDeEnviar(
      ecf({
        tipo: '32',
        encf: 'E320000000001',
        monto: '100.00',
        vencimiento: '31-12-2021',
      }),
      { ahora: AHORA }
    );
    expect(consumoConVence.valido).toBe(true);
    expect(consumoConVence.advertencias.map((e) => e.campo)).toEqual([VENCE]);
  });

  it('rechaza una secuencia vencida y avisa de un vencimiento fuera de rango', () => {
    const VENCE = 'Encabezado/IdDoc/FechaVencimientoSecuencia';
    const vencida = validarECFAntesDeEnviar(
      ecf({ fecha: '02-01-2022', vencimiento: '31-12-2021' }),
      { ahora: AHORA }
    );
    expect(vencida.valido).toBe(false);
    expect(vencida.errores[0]).toMatchObject({ campo: VENCE });
    expect(vencida.errores[0].mensaje).toContain('venció');

    const mala = validarECFAntesDeEnviar(ecf({ vencimiento: '31-13-2021' }), {
      ahora: AHORA,
    });
    expect(mala.errores.map((e) => e.campo)).toEqual([VENCE]);

    const lejos = validarECFAntesDeEnviar(
      ecf({ fecha: '01-04-2020', vencimiento: '31-12-2022' }),
      { ahora: AHORA }
    );
    expect(lejos.valido).toBe(true);
    expect(lejos.advertencias.map((e) => e.campo)).toEqual([VENCE]);
  });

  it('pide ítems y, si se pide, la firma', () => {
    const r = validarECFAntesDeEnviar(ecf({ items: 0 }), {
      requiereFirma: true,
      ahora: AHORA,
    });
    expect(r.errores.map((e) => e.campo)).toEqual([
      'DetallesItems/Item',
      'Signature',
    ]);
    expect(
      validarECFAntesDeEnviar(ecf({ firma: true }), {
        requiereFirma: true,
        ahora: AHORA,
      }).valido
    ).toBe(true);
  });
});

describe('notas de débito y crédito', () => {
  const ref = (fecha: string, ncf = 'E310000000001') =>
    `<NCFModificado>${ncf}</NCFModificado><FechaNCFModificado>${fecha}</FechaNCFModificado><CodigoModificacion>3</CodigoModificacion>`;
  const campos = (r: ReturnType<typeof validarECFAntesDeEnviar>) =>
    r.errores.map((e) => e.campo);

  it('exige el comprobante modificado en una nota', () => {
    const r = validarECFAntesDeEnviar(
      ecf({ tipo: '33', encf: 'E330000000001' }),
      { ahora: AHORA }
    );
    expect(campos(r)).toEqual(
      expect.arrayContaining([
        'InformacionReferencia/NCFModificado',
        'InformacionReferencia/FechaNCFModificado',
      ])
    );
  });

  it('acepta una nota de crédito de 30 días con indicador 0', () => {
    const r = validarECFAntesDeEnviar(
      ecf({
        tipo: '34',
        encf: 'E340000000001',
        fecha: '31-01-2026',
        indicador: '0',
        referencia: ref('01-01-2026'),
      }),
      { ahora: AHORA }
    );
    expect(r.errores).toEqual([]);
  });

  it('pide indicador 1 cuando pasan más de 30 días y avisa del ITBIS', () => {
    const mal = validarECFAntesDeEnviar(
      ecf({
        tipo: '34',
        encf: 'E340000000001',
        fecha: '01-02-2026',
        indicador: '0',
        referencia: ref('01-01-2026'),
      }),
      { ahora: AHORA }
    );
    expect(mal.errores[0].mensaje).toContain('debe ser 1');

    const bien = validarECFAntesDeEnviar(
      ecf({
        tipo: '34',
        encf: 'E340000000001',
        fecha: '01-02-2026',
        indicador: '1',
        referencia: ref('01-01-2026'),
      }),
      { ahora: AHORA }
    );
    expect(bien.valido).toBe(true);
    expect(bien.advertencias.map((a) => a.mensaje).join()).toContain('ITBIS');
  });

  it('rechaza una nota sin indicador o con fecha modificada posterior', () => {
    const sinIndicador = validarECFAntesDeEnviar(
      ecf({
        tipo: '34',
        encf: 'E340000000001',
        referencia: ref('01-01-2020'),
      }),
      { ahora: AHORA }
    );
    expect(campos(sinIndicador)).toContain(
      'Encabezado/IdDoc/IndicadorNotaCredito'
    );

    const posterior = validarECFAntesDeEnviar(
      ecf({
        tipo: '33',
        encf: 'E330000000001',
        fecha: '01-01-2026',
        referencia: ref('05-01-2026'),
      }),
      { ahora: AHORA }
    );
    expect(campos(posterior)).toContain(
      'InformacionReferencia/FechaNCFModificado'
    );
  });
});

describe('XML peligroso', () => {
  it('rechaza un e-CF con DOCTYPE', () => {
    const xml = ecf().replace(
      '<ECF>',
      '<!DOCTYPE ECF [<!ENTITY x SYSTEM "file:///etc/passwd">]><ECF>'
    );
    const r = validarECFAntesDeEnviar(xml, { ahora: AHORA });
    expect(r.valido).toBe(false);
    expect(r.errores[0].mensaje).toContain('DOCTYPE');
  });
});

describe('aprobación comercial', () => {
  const base = {
    rncEmisor: '101850043',
    encf: 'E310000000001',
    fechaEmision: '01-12-2026',
    montoTotal: '1180.00',
    rncComprador: '131246796',
    fecha: new Date('2026-12-17T16:00:00Z'),
  };

  it('arma un ACECF aprobado sin motivo', () => {
    const xml = crearAprobacionComercial({
      ...base,
      estado: EstadoAprobacionComercial.APROBADO,
    });
    expect(xml).toContain('<Estado>1</Estado>');
    expect(xml).not.toContain('DetalleMotivoRechazo');
    expect(xml).toContain(
      '<FechaHoraAprobacionComercial>17-12-2026 12:00:00</FechaHoraAprobacionComercial>'
    );
  });

  it('exige el motivo en un rechazo y lo incluye', () => {
    expect(() =>
      crearAprobacionComercial({
        ...base,
        estado: EstadoAprobacionComercial.RECHAZADO,
      })
    ).toThrow('motivo');
    const xml = crearAprobacionComercial({
      ...base,
      estado: EstadoAprobacionComercial.RECHAZADO,
      motivoRechazo: 'Mercancía no recibida',
    });
    expect(xml).toContain(
      '<DetalleMotivoRechazo>Mercancía no recibida</DetalleMotivoRechazo>'
    );
  });

  it('no arma aprobación comercial para los tipos 32, 41, 43, 46 y 47', () => {
    for (const tipo of [32, 41, 43, 46, 47]) {
      expect(() =>
        crearAprobacionComercial({
          ...base,
          encf: `E${tipo}0000000001`,
          estado: EstadoAprobacionComercial.APROBADO,
        })
      ).toThrow(/no lleva aprobación comercial/);
    }
    expect(() =>
      crearAprobacionComercial({
        ...base,
        encf: 'E450000000001',
        estado: EstadoAprobacionComercial.APROBADO,
      })
    ).not.toThrow();
  });

  it('junta todos los problemas en un error', () => {
    expect(() =>
      crearAprobacionComercial({
        ...base,
        rncEmisor: '123',
        encf: 'X1',
        estado: EstadoAprobacionComercial.APROBADO,
      })
    ).toThrow(/emisor.*e-NCF/);
  });
});
