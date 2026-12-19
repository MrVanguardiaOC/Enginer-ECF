import {
  esReemplazoContingencia,
  redondearDGII,
  revisarCuadreTotales,
  validarCuadreTotales,
  validarECFAntesDeEnviar,
} from '..';
import {
  abreviaturaUnidadMedida,
  esCodigoUbicacion,
  grupoImpuestoAdicional,
  IMPUESTOS_ADICIONALES,
  nombreUbicacion,
  PROVINCIAS_MUNICIPIOS,
  provinciaDe,
  UNIDADES_MEDIDA,
} from '../../tablas';

interface Item {
  indicador: number;
  precio: string;
  cantidad?: string;
  monto: string;
  descuento?: string;
  subDescuentos?: string[];
  extra?: string;
}

const item = (it: Item, i: number) =>
  `<Item><NumeroLinea>${i + 1}</NumeroLinea><IndicadorFacturacion>${it.indicador}</IndicadorFacturacion><NombreItem>Ítem ${i + 1}</NombreItem><IndicadorBienoServicio>1</IndicadorBienoServicio><CantidadItem>${it.cantidad ?? '1'}</CantidadItem><UnidadMedida>43</UnidadMedida>${it.extra ?? ''}<PrecioUnitarioItem>${it.precio}</PrecioUnitarioItem>${
    it.descuento
      ? `<DescuentoMonto>${it.descuento}</DescuentoMonto><TablaSubDescuento>${(it.subDescuentos ?? [it.descuento]).map((d) => `<SubDescuento><TipoSubDescuento>$</TipoSubDescuento><MontoSubDescuento>${d}</MontoSubDescuento></SubDescuento>`).join('')}</TablaSubDescuento>`
      : ''
  }<MontoItem>${it.monto}</MontoItem></Item>`;

/** Factura de crédito fiscal (31) con 18 %, 16 % y exento que cuadra. */
const factura = ({
  items = [
    { indicador: 1, precio: '1000.00', cantidad: '2', monto: '2000.00' },
    { indicador: 2, precio: '500.00', monto: '500.00' },
    { indicador: 4, precio: '300.00', monto: '300.00' },
  ] as Item[],
  totales = '<MontoGravadoTotal>2500.00</MontoGravadoTotal><MontoGravadoI1>2000.00</MontoGravadoI1><MontoGravadoI2>500.00</MontoGravadoI2><MontoExento>300.00</MontoExento><ITBIS1>18</ITBIS1><ITBIS2>16</ITBIS2><TotalITBIS>440.00</TotalITBIS><TotalITBIS1>360.00</TotalITBIS1><TotalITBIS2>80.00</TotalITBIS2><MontoTotal>3240.00</MontoTotal>',
  tipo = 31,
  idDoc = '',
  despues = '',
  otraMoneda = '',
} = {}) =>
  `<ECF><Encabezado><Version>1.0</Version><IdDoc><TipoeCF>${tipo}</TipoeCF><eNCF>E${tipo}0000000001</eNCF>${idDoc}</IdDoc><Emisor><RNCEmisor>101850043</RNCEmisor><FechaEmision>01-12-2026</FechaEmision></Emisor><Totales>${totales}</Totales>${otraMoneda}</Encabezado><DetallesItems>${items.map(item).join('')}</DetallesItems>${despues}</ECF>`;

const errores = (xml: string, opciones = {}) =>
  validarCuadreTotales(xml, opciones).filter((p) => p.gravedad === 'error');
const advertencias = (xml: string, opciones = {}) =>
  validarCuadreTotales(xml, opciones).filter(
    (p) => p.gravedad === 'advertencia'
  );

describe('Cuadre de ítems con totales (Formato e-CF v1.0)', () => {
  it('da por buena una factura que cuadra', () => {
    expect(validarCuadreTotales(factura())).toEqual([]);
  });

  it('rechaza un MontoItem que no es precio × cantidad', () => {
    const xml = factura({
      items: [
        { indicador: 1, precio: '1000.00', cantidad: '2', monto: '2100.00' },
        { indicador: 2, precio: '500.00', monto: '500.00' },
        { indicador: 4, precio: '300.00', monto: '300.00' },
      ],
    });
    expect(errores(xml).map((e) => e.campo)).toContain(
      'DetallesItems/Item[1]/MontoItem'
    );
  });

  it('rechaza un monto gravado que no es la suma de sus ítems', () => {
    const xml = factura({
      totales:
        '<MontoGravadoTotal>2600.00</MontoGravadoTotal><MontoGravadoI1>2100.00</MontoGravadoI1><MontoGravadoI2>500.00</MontoGravadoI2><MontoExento>300.00</MontoExento><ITBIS1>18</ITBIS1><ITBIS2>16</ITBIS2><TotalITBIS>458.00</TotalITBIS><TotalITBIS1>378.00</TotalITBIS1><TotalITBIS2>80.00</TotalITBIS2><MontoTotal>3358.00</MontoTotal>',
    });
    const campos = errores(xml).map((e) => e.campo);
    expect(campos).toEqual(['Encabezado/Totales/MontoGravadoI1']);
  });

  it('rechaza ITBIS mal calculado, tasa equivocada y MontoTotal que no suma', () => {
    const xml = factura({
      totales:
        '<MontoGravadoTotal>2500.00</MontoGravadoTotal><MontoGravadoI1>2000.00</MontoGravadoI1><MontoGravadoI2>500.00</MontoGravadoI2><MontoExento>300.00</MontoExento><ITBIS1>16</ITBIS1><ITBIS2>16</ITBIS2><TotalITBIS>450.00</TotalITBIS><TotalITBIS1>370.00</TotalITBIS1><TotalITBIS2>80.00</TotalITBIS2><MontoTotal>3200.00</MontoTotal>',
    });
    expect(errores(xml).map((e) => e.campo)).toEqual([
      'Encabezado/Totales/ITBIS1',
      'Encabezado/Totales/TotalITBIS1',
      'Encabezado/Totales/MontoTotal',
    ]);
  });

  it('pide los totales que faltan para los indicadores usados', () => {
    const xml = factura({
      totales: '<MontoTotal>3240.00</MontoTotal>',
    });
    const campos = errores(xml).map((e) => e.campo);
    expect(campos).toEqual(
      expect.arrayContaining([
        'Encabezado/Totales/MontoGravadoI1',
        'Encabezado/Totales/MontoGravadoI2',
        'Encabezado/Totales/MontoExento',
        'Encabezado/Totales/ITBIS1',
        'Encabezado/Totales/TotalITBIS1',
      ])
    );
  });

  it('acepta un centavo de redondeo y avisa del redondeo por línea', () => {
    // 3 ítems de 33.33 a 18 %: 99.99 × 18 % = 17.9982 → 18.00; por línea
    // 6.00 × 3 = 18.00. Con 17.99 está a un centavo: se acepta.
    const items = [1, 2, 3].map(() => ({
      indicador: 1,
      precio: '33.33',
      monto: '33.33',
    }));
    const totales = (itbis: string, total: string) =>
      `<MontoGravadoTotal>99.99</MontoGravadoTotal><MontoGravadoI1>99.99</MontoGravadoI1><ITBIS1>18</ITBIS1><TotalITBIS>${itbis}</TotalITBIS><TotalITBIS1>${itbis}</TotalITBIS1><MontoTotal>${total}</MontoTotal>`;
    expect(
      validarCuadreTotales(
        factura({ items, totales: totales('17.99', '117.98') })
      )
    ).toEqual([]);
    // 0.02 de diferencia con 3 líneas: advertencia, no error
    const xml = factura({ items, totales: totales('17.98', '117.97') });
    expect(errores(xml)).toEqual([]);
    expect(advertencias(xml).map((a) => a.campo)).toEqual([
      'Encabezado/Totales/TotalITBIS1',
    ]);
    // Con tolerancia cero el centavo ya avisa
    expect(
      advertencias(factura({ items, totales: totales('17.99', '117.98') }), {
        toleranciaRedondeo: 0,
      })
    ).toHaveLength(1);
  });

  it('separa el ITBIS incluido en el precio (IndicadorMontoGravado 1)', () => {
    const xml = factura({
      idDoc: '<IndicadorMontoGravado>1</IndicadorMontoGravado>',
      items: [{ indicador: 1, precio: '1180.00', monto: '1180.00' }],
      totales:
        '<MontoGravadoTotal>1000.00</MontoGravadoTotal><MontoGravadoI1>1000.00</MontoGravadoI1><ITBIS1>18</ITBIS1><TotalITBIS>180.00</TotalITBIS><TotalITBIS1>180.00</TotalITBIS1><MontoTotal>1180.00</MontoTotal>',
    });
    expect(validarCuadreTotales(xml)).toEqual([]);
  });

  it('revisa descuentos por ítem y globales', () => {
    const items: Item[] = [
      {
        indicador: 1,
        precio: '100.00',
        cantidad: '10',
        descuento: '100.00',
        subDescuentos: ['60.00', '40.00'],
        monto: '900.00',
      },
    ];
    const global =
      '<DescuentosORecargos><DescuentoORecargo><NumeroLinea>1</NumeroLinea><TipoAjuste>D</TipoAjuste><DescripcionDescuentooRecargo>Pronto pago</DescripcionDescuentooRecargo><TipoValor>$</TipoValor><MontoDescuentooRecargo>100.00</MontoDescuentooRecargo><IndicadorFacturacionDescuentooRecargo>1</IndicadorFacturacionDescuentooRecargo></DescuentoORecargo></DescuentosORecargos>';
    const totales =
      '<MontoGravadoTotal>800.00</MontoGravadoTotal><MontoGravadoI1>800.00</MontoGravadoI1><ITBIS1>18</ITBIS1><TotalITBIS>144.00</TotalITBIS><TotalITBIS1>144.00</TotalITBIS1><MontoTotal>944.00</MontoTotal>';
    expect(
      validarCuadreTotales(factura({ items, totales, despues: global }))
    ).toEqual([]);
    // Sin el descuento global, MontoGravadoI1 debería ser 900
    expect(errores(factura({ items, totales })).map((e) => e.campo)).toEqual([
      'Encabezado/Totales/MontoGravadoI1',
    ]);
    // Subdescuentos que no suman el DescuentoMonto
    const malos = [{ ...items[0], subDescuentos: ['60.00', '30.00'] }];
    expect(
      errores(factura({ items: malos, totales, despues: global })).map(
        (e) => e.campo
      )
    ).toEqual(['DetallesItems/Item[1]/DescuentoMonto']);
  });

  it('suma el ISC a la base del ITBIS y cuadra el impuesto adicional', () => {
    const extra =
      '<CantidadReferencia>12</CantidadReferencia><UnidadReferencia>Botella</UnidadReferencia><TablaSubcantidad><SubcantidadItem><Subcantidad>0.750</Subcantidad><CodigoSubcantidad>31</CodigoSubcantidad></SubcantidadItem></TablaSubcantidad><GradosAlcohol>40.00</GradosAlcohol>';
    const items: Item[] = [
      { indicador: 1, precio: '1000.00', monto: '1000.00', extra },
    ];
    const conImpuesto = (xml: string) =>
      xml.replace(
        '<MontoItem>',
        '<TablaImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>006</TipoImpuesto></ImpuestoAdicional></TablaImpuestoAdicional><MontoItem>'
      );
    const totales = (itbis: string, total: string, isc = '2277.29') =>
      `<MontoGravadoTotal>1000.00</MontoGravadoTotal><MontoGravadoI1>1000.00</MontoGravadoI1><ITBIS1>18</ITBIS1><TotalITBIS>${itbis}</TotalITBIS><TotalITBIS1>${itbis}</TotalITBIS1><MontoImpuestoAdicional>${isc}</MontoImpuestoAdicional><ImpuestosAdicionales><ImpuestoAdicional><TipoImpuesto>006</TipoImpuesto><TasaImpuestoAdicional>632.58</TasaImpuestoAdicional><MontoImpuestoSelectivoConsumoEspecifico>${isc}</MontoImpuestoSelectivoConsumoEspecifico></ImpuestoAdicional></ImpuestosAdicionales><MontoTotal>${total}</MontoTotal>`;
    // ISC = 632.58 × 40 % × 12 × 0.750 × 1 = 2277.29 (Informe Técnico §14)
    // ITBIS = (1000 + 2277.29) × 18 % = 589.91
    expect(
      validarCuadreTotales(
        conImpuesto(factura({ items, totales: totales('589.91', '3867.20') }))
      )
    ).toEqual([]);
    // ISC que no sale de la fórmula del Informe Técnico
    expect(
      errores(
        conImpuesto(
          factura({ items, totales: totales('216.00', '1416.00', '200.00') })
        )
      ).map((e) => e.campo)
    ).toEqual([
      'Encabezado/Totales/ImpuestosAdicionales/ImpuestoAdicional[1]/MontoImpuestoSelectivoConsumoEspecifico',
    ]);
    // ITBIS sin el ISC en la base: solo aviso
    const sinISC = conImpuesto(
      factura({ items, totales: totales('180.00', '3457.29') })
    );
    expect(errores(sinISC)).toEqual([]);
    expect(advertencias(sinISC).map((a) => a.campo)).toEqual([
      'Encabezado/Totales/TotalITBIS1',
    ]);
    // Impuesto en el ítem pero no en los totales
    expect(
      errores(
        conImpuesto(
          factura({
            items,
            totales:
              '<MontoTotal>1180.00</MontoTotal><MontoGravadoTotal>1000.00</MontoGravadoTotal><MontoGravadoI1>1000.00</MontoGravadoI1><ITBIS1>18</ITBIS1><TotalITBIS>180.00</TotalITBIS><TotalITBIS1>180.00</TotalITBIS1>',
          })
        )
      ).map((e) => e.campo)
    ).toEqual(['DetallesItems/Item[1]/TablaImpuestoAdicional']);
  });

  it('aplica la tolerancia de la DGII con el ejemplo del Informe Técnico §12', () => {
    // Ejemplo oficial: tres líneas con 0.99, 0.74 y 1.00 de diferencia y 2.72
    // en el total; todo dentro de la tolerancia (± 1 por línea, 3 en total)
    const items: Item[] = [
      { indicador: 4, precio: '100.33', cantidad: '5.50', monto: '552.80' },
      { indicador: 4, precio: '555.44', cantidad: '10.25', monto: '5694.00' },
      { indicador: 4, precio: '333.25', cantidad: '2.00', monto: '667.50' },
    ];
    const totales =
      '<MontoExento>6914.30</MontoExento><MontoTotal>6914.30</MontoTotal>';
    const xml = factura({ items, totales });
    expect(errores(xml)).toEqual([]);
    expect(advertencias(xml).map((a) => a.campo)).toEqual([
      'DetallesItems/Item[1]/MontoItem',
      'DetallesItems/Item[2]/MontoItem',
      'DetallesItems/Item[3]/MontoItem',
    ]);
    expect(advertencias(xml)[0].mensaje).toMatch(/tolerancia de la DGII/);
    // Más de ± 1 en una línea: Aceptado Condicional
    const fuera = factura({
      items: [{ ...items[0], monto: '553.50' }, items[1], items[2]],
      totales:
        '<MontoExento>6915.00</MontoExento><MontoTotal>6915.00</MontoTotal>',
    });
    expect(errores(fuera).map((e) => e.campo)).toEqual([
      'DetallesItems/Item[1]/MontoItem',
    ]);
    expect(errores(fuera)[0].mensaje).toMatch(/Aceptado Condicional/);
    // En el encabezado, la tolerancia es una unidad por línea
    const una = (total: string) =>
      factura({
        items: [{ indicador: 4, precio: '100.00', monto: '100.00' }],
        totales: `<MontoExento>100.00</MontoExento><MontoTotal>${total}</MontoTotal>`,
      });
    expect(errores(una('100.50'))).toEqual([]);
    expect(advertencias(una('100.50'))).toHaveLength(1);
    expect(errores(una('101.50')).map((e) => e.campo)).toEqual([
      'Encabezado/Totales/MontoTotal',
    ]);
  });

  it('redondea como el Informe Técnico §13', () => {
    expect(redondearDGII(750.5276)).toBe(750.53);
    expect(redondearDGII(750.5212)).toBe(750.52);
    expect(redondearDGII(1.005)).toBe(1.01);
    expect(redondearDGII(2.675)).toBe(2.68);
    expect(redondearDGII(-1.005)).toBe(-1.01);
    expect(redondearDGII(0)).toBe(0);
  });

  it('calcula los otros impuestos con los ejemplos del Informe Técnico §15', () => {
    const cdt = (
      montoItem: string,
      otros: string,
      {
        incluido = false,
        norma1007 = false,
        descuento = '',
      }: { incluido?: boolean; norma1007?: boolean; descuento?: string } = {}
    ) => {
      const xml = factura({
        idDoc: incluido
          ? '<IndicadorMontoGravado>1</IndicadorMontoGravado>'
          : '<IndicadorMontoGravado>0</IndicadorMontoGravado>',
        items: [{ indicador: 1, precio: montoItem, monto: montoItem }],
        despues:
          norma1007 || descuento
            ? `<DescuentosORecargos><DescuentoORecargo><NumeroLinea>1</NumeroLinea><TipoAjuste>D</TipoAjuste>${norma1007 ? '<IndicadorNorma1007>1</IndicadorNorma1007>' : ''}<DescripcionDescuentooRecargo>Descuento</DescripcionDescuentooRecargo><TipoValor>$</TipoValor><MontoDescuentooRecargo>${descuento || '100.00'}</MontoDescuentooRecargo><IndicadorFacturacionDescuentooRecargo>1</IndicadorFacturacionDescuentooRecargo></DescuentoORecargo></DescuentosORecargos>`
            : '',
        totales: `<ImpuestosAdicionales><ImpuestoAdicional><TipoImpuesto>002</TipoImpuesto><TasaImpuestoAdicional>2</TasaImpuestoAdicional><OtrosImpuestosAdicionales>${otros}</OtrosImpuestosAdicionales></ImpuestoAdicional></ImpuestosAdicionales>`,
      }).replace(
        '<MontoItem>',
        '<TablaImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>002</TipoImpuesto></ImpuestoAdicional></TablaImpuestoAdicional><MontoItem>'
      );
      return validarCuadreTotales(xml).filter((p) =>
        p.campo.endsWith('OtrosImpuestosAdicionales')
      );
    };
    // 500 × 2 % = 10.00
    expect(cdt('500.00', '10.00')).toEqual([]);
    expect(cdt('500.00', '12.00').map((p) => p.gravedad)).toEqual(['error']);
    // ITBIS incluido: 500 / 1.18 × 2 % = 8.47
    expect(cdt('500.00', '8.47', { incluido: true })).toEqual([]);
    // Norma 10-07: 500 / (1 + 0.18 + 0.02 + 0.10) × 2 % = 7.69
    expect(cdt('500.00', '7.69', { incluido: true, norma1007: true })).toEqual(
      []
    );
  });

  it('reparte el descuento global en los otros impuestos (Informe Técnico §15)', () => {
    // 200 y 300 con CDT y 130 sin ella; descuento global de 100:
    // (500 − 79.37) × 2 % = 8.41
    const conCDT =
      '<TablaImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>002</TipoImpuesto></ImpuestoAdicional></TablaImpuestoAdicional>';
    const items: Item[] = [
      { indicador: 4, precio: '200.00', monto: '200.00', extra: '' },
      { indicador: 4, precio: '300.00', monto: '300.00' },
      { indicador: 4, precio: '130.00', monto: '130.00' },
    ];
    let xml = factura({
      items,
      despues:
        '<DescuentosORecargos><DescuentoORecargo><NumeroLinea>1</NumeroLinea><TipoAjuste>D</TipoAjuste><DescripcionDescuentooRecargo>Descuento</DescripcionDescuentooRecargo><TipoValor>$</TipoValor><MontoDescuentooRecargo>100.00</MontoDescuentooRecargo><IndicadorFacturacionDescuentooRecargo>4</IndicadorFacturacionDescuentooRecargo></DescuentoORecargo></DescuentosORecargos>',
      totales:
        '<MontoExento>530.00</MontoExento><MontoImpuestoAdicional>8.41</MontoImpuestoAdicional><ImpuestosAdicionales><ImpuestoAdicional><TipoImpuesto>002</TipoImpuesto><TasaImpuestoAdicional>2</TasaImpuestoAdicional><OtrosImpuestosAdicionales>8.41</OtrosImpuestosAdicionales></ImpuestoAdicional></ImpuestosAdicionales><MontoTotal>538.41</MontoTotal>',
    });
    // CDT en las dos primeras líneas
    let n = 0;
    xml = xml.replace(/<MontoItem>/g, (m) => (n++ < 2 ? conCDT + m : m));
    expect(validarCuadreTotales(xml)).toEqual([]);
  });

  it('calcula el ISC de cigarrillos y alcoholes con los ejemplos del Informe Técnico §14', () => {
    // Cigarrillos: 1 × 20 × 25.86 = 517.20; ad valorem 20 %:
    // ((200 / 1.18 − 25.86) / 1.20) × 1 × 20 × 0.20 = 478.77
    const cigarrillo = factura({
      items: [
        {
          indicador: 1,
          precio: '1450.00',
          monto: '1450.00',
          extra:
            '<CantidadReferencia>20</CantidadReferencia><UnidadReferencia>Unidad</UnidadReferencia><TablaSubcantidad><SubcantidadItem><Subcantidad>1.000</Subcantidad><CodigoSubcantidad>43</CodigoSubcantidad></SubcantidadItem></TablaSubcantidad><PrecioUnitarioReferencia>200.00</PrecioUnitarioReferencia>',
        },
      ],
      totales:
        '<ImpuestosAdicionales><ImpuestoAdicional><TipoImpuesto>019</TipoImpuesto><TasaImpuestoAdicional>25.86</TasaImpuestoAdicional><MontoImpuestoSelectivoConsumoEspecifico>517.20</MontoImpuestoSelectivoConsumoEspecifico></ImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>036</TipoImpuesto><TasaImpuestoAdicional>20</TasaImpuestoAdicional><MontoImpuestoSelectivoConsumoAdvalorem>478.77</MontoImpuestoSelectivoConsumoAdvalorem></ImpuestoAdicional></ImpuestosAdicionales>',
    }).replace(
      '<MontoItem>',
      '<TablaImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>019</TipoImpuesto></ImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>036</TipoImpuesto></ImpuestoAdicional></TablaImpuestoAdicional><MontoItem>'
    );
    const delISC = (xml: string) =>
      validarCuadreTotales(xml).filter((p) =>
        /MontoImpuestoSelectivo/.test(p.campo)
      );
    expect(delISC(cigarrillo)).toEqual([]);
    expect(
      delISC(cigarrillo.replace('517.20<', '600.00<')).map((p) => p.gravedad)
    ).toEqual(['error']);

    // Alcohol: 617.93 × 4.30 % × 16 × 0.65 × 1 = 276.34; ad valorem 10 %:
    // ((80 / 1.18 − 276.342 / 16) / 1.10) × 1 × 16 × 0.10 = 73.49
    const ron = factura({
      items: [
        {
          indicador: 1,
          precio: '1063.97',
          monto: '1063.97',
          extra:
            '<CantidadReferencia>16</CantidadReferencia><UnidadReferencia>Botella</UnidadReferencia><TablaSubcantidad><SubcantidadItem><Subcantidad>0.650</Subcantidad><CodigoSubcantidad>31</CodigoSubcantidad></SubcantidadItem></TablaSubcantidad><GradosAlcohol>4.30</GradosAlcohol><PrecioUnitarioReferencia>80.00</PrecioUnitarioReferencia>',
        },
      ],
      totales:
        '<ImpuestosAdicionales><ImpuestoAdicional><TipoImpuesto>006</TipoImpuesto><TasaImpuestoAdicional>617.93</TasaImpuestoAdicional><MontoImpuestoSelectivoConsumoEspecifico>276.34</MontoImpuestoSelectivoConsumoEspecifico></ImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>023</TipoImpuesto><TasaImpuestoAdicional>10</TasaImpuestoAdicional><MontoImpuestoSelectivoConsumoAdvalorem>73.49</MontoImpuestoSelectivoConsumoAdvalorem></ImpuestoAdicional></ImpuestosAdicionales>',
    }).replace(
      '<MontoItem>',
      '<TablaImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>006</TipoImpuesto></ImpuestoAdicional><ImpuestoAdicional><TipoImpuesto>023</TipoImpuesto></ImpuestoAdicional></TablaImpuestoAdicional><MontoItem>'
    );
    expect(delISC(ron)).toEqual([]);
  });

  it('pide IndicadorMontoGravado 1 con un descuento de la Norma 10-07', () => {
    const xml = factura({
      despues:
        '<DescuentosORecargos><DescuentoORecargo><NumeroLinea>1</NumeroLinea><TipoAjuste>D</TipoAjuste><IndicadorNorma1007>1</IndicadorNorma1007><DescripcionDescuentooRecargo>Norma 10-07</DescripcionDescuentooRecargo><TipoValor>$</TipoValor><MontoDescuentooRecargo>10.00</MontoDescuentooRecargo><IndicadorFacturacionDescuentooRecargo>1</IndicadorFacturacionDescuentooRecargo></DescuentoORecargo></DescuentosORecargos>',
    });
    expect(errores(xml).map((e) => e.campo)).toContain(
      'Encabezado/IdDoc/IndicadorMontoGravado'
    );
  });

  it('cuadra no facturable, período, valor a pagar y retenciones', () => {
    const items: Item[] = [
      { indicador: 4, precio: '1000.00', monto: '1000.00' },
      { indicador: 0, precio: '50.00', monto: '50.00' },
    ];
    const totales = (valorPagar: string) =>
      `<MontoExento>1000.00</MontoExento><MontoTotal>1000.00</MontoTotal><MontoNoFacturable>50.00</MontoNoFacturable><MontoPeriodo>1050.00</MontoPeriodo><SaldoAnterior>200.00</SaldoAnterior><MontoAvancePago>100.00</MontoAvancePago><ValorPagar>${valorPagar}</ValorPagar>`;
    expect(
      validarCuadreTotales(factura({ items, totales: totales('1100.00') }))
    ).toEqual([]);
    expect(
      errores(factura({ items, totales: totales('1000.00') })).map(
        (e) => e.campo
      )
    ).toEqual(['Encabezado/Totales/ValorPagar']);
  });

  it('pide el indicador de facturación que exige cada tipo', () => {
    const xml = factura({
      tipo: 44,
      items: [{ indicador: 1, precio: '100.00', monto: '100.00' }],
      totales:
        '<MontoExento>100.00</MontoExento><MontoTotal>100.00</MontoTotal>',
    });
    expect(errores(xml).map((e) => e.campo)).toContain(
      'DetallesItems/Item[1]/IndicadorFacturacion'
    );
  });

  it('no deja que una nota de crédito pase del comprobante que modifica', () => {
    const xml = factura({ tipo: 34 });
    expect(errores(xml, { montoTotalModificado: 5000 })).toEqual([]);
    expect(
      errores(xml, { montoTotalModificado: 5000, montoYaAcreditado: 2000 }).map(
        (e) => e.campo
      )
    ).toEqual(['Encabezado/Totales/MontoTotal']);
  });

  it('acepta una nota de crédito en cero para corregir texto', () => {
    const xml = factura({
      tipo: 34,
      items: [{ indicador: 4, precio: '100.00', monto: '0.00' }],
      totales: '<MontoExento>0.00</MontoExento><MontoTotal>0.00</MontoTotal>',
    });
    expect(validarCuadreTotales(xml)).toEqual([]);
  });

  it('cuadra la otra moneda y avisa si la tasa no da el total en pesos', () => {
    const items: Item[] = [
      {
        indicador: 4,
        precio: '6000.00',
        monto: '6000.00',
      },
    ];
    const otraMoneda = (tasa: string) =>
      `<OtraMoneda><TipoMoneda>USD</TipoMoneda><TipoCambio>${tasa}</TipoCambio><MontoExentoOtraMoneda>100.00</MontoExentoOtraMoneda><MontoTotalOtraMoneda>100.00</MontoTotalOtraMoneda></OtraMoneda>`;
    const totales =
      '<MontoExento>6000.00</MontoExento><MontoTotal>6000.00</MontoTotal>';
    expect(
      validarCuadreTotales(
        factura({ items, totales, otraMoneda: otraMoneda('60.0000') })
      )
    ).toEqual([]);
    expect(
      advertencias(
        factura({ items, totales, otraMoneda: otraMoneda('58.0000') })
      ).map((a) => a.campo)
    ).toEqual(['Encabezado/Totales/MontoTotal']);
  });

  it('va dentro de validarECFAntesDeEnviar y se puede apagar', () => {
    const malo = factura({
      totales:
        '<MontoGravadoTotal>2500.00</MontoGravadoTotal><MontoGravadoI1>2000.00</MontoGravadoI1><MontoGravadoI2>500.00</MontoGravadoI2><MontoExento>300.00</MontoExento><ITBIS1>18</ITBIS1><ITBIS2>16</ITBIS2><TotalITBIS>440.00</TotalITBIS><TotalITBIS1>360.00</TotalITBIS1><TotalITBIS2>80.00</TotalITBIS2><MontoTotal>3000.00</MontoTotal>',
    });
    const conCuadre = validarECFAntesDeEnviar(malo);
    expect(conCuadre.errores.map((e) => e.campo)).toContain(
      'Encabezado/Totales/MontoTotal'
    );
    const sinCuadre = validarECFAntesDeEnviar(malo, { cuadre: false });
    expect(sinCuadre.errores.map((e) => e.campo)).not.toContain(
      'Encabezado/Totales/MontoTotal'
    );
  });

  it('revisarCuadreTotales acepta el nodo ya leído', () => {
    expect(revisarCuadreTotales(undefined)).toEqual([]);
  });
});

describe('Campos condicionales en validarECFAntesDeEnviar', () => {
  const campos = (xml: string) =>
    validarECFAntesDeEnviar(xml, {
      ahora: new Date('2026-12-17T12:00:00Z'),
    }).errores.map((e) => e.campo);

  it('pide FechaLimitePago a crédito y no la acepta antes de la emisión', () => {
    expect(campos(factura({ idDoc: '<TipoPago>2</TipoPago>' }))).toContain(
      'Encabezado/IdDoc/FechaLimitePago'
    );
    expect(
      campos(
        factura({
          idDoc:
            '<TipoPago>2</TipoPago><FechaLimitePago>30-11-2026</FechaLimitePago>',
        })
      )
    ).toContain('Encabezado/IdDoc/FechaLimitePago');
    expect(
      campos(
        factura({
          idDoc:
            '<TipoPago>2</TipoPago><FechaLimitePago>31-12-2026</FechaLimitePago>',
        })
      )
    ).not.toContain('Encabezado/IdDoc/FechaLimitePago');
  });

  it('solo deja pagar con bonos (forma 5) en facturas de consumo', () => {
    const bonos =
      '<TablaFormasPago><FormaDePago><FormaPago>5</FormaPago><MontoPago>3240.00</MontoPago></FormaDePago></TablaFormasPago>';
    expect(campos(factura({ idDoc: bonos }))).toContain(
      'Encabezado/IdDoc/TablaFormasPago/FormaDePago[1]/FormaPago'
    );
  });

  it('revisa unidades de medida y la Tabla III de ubicaciones', () => {
    const xml = factura()
      .replace(
        '<UnidadMedida>43</UnidadMedida>',
        '<UnidadMedida>99</UnidadMedida>'
      )
      .replace(
        '<FechaEmision>',
        '<Municipio>999999</Municipio><Provincia>010000</Provincia><FechaEmision>'
      );
    expect(campos(xml)).toEqual(
      expect.arrayContaining([
        'DetallesItems/Item[1]/UnidadMedida',
        'Encabezado/Emisor/Municipio',
      ])
    );
  });
});

describe('Reemplazo de comprobantes de contingencia (Informe Técnico §19)', () => {
  const ahora = { ahora: new Date('2026-12-17T12:00:00Z') };
  const reemplazo = (ncf: string, fecha = '01-12-2026') =>
    factura().replace(
      '</DetallesItems>',
      `</DetallesItems><InformacionReferencia><NCFModificado>${ncf}</NCFModificado><FechaNCFModificado>${fecha}</FechaNCFModificado><CodigoModificacion>4</CodigoModificacion></InformacionReferencia>`
    );
  const campos = (xml: string) =>
    validarECFAntesDeEnviar(xml, ahora).errores.map((e) => e.campo);

  it('acepta un e-CF 31 que reemplaza un B01 y lo reconoce', () => {
    const xml = reemplazo('B0100000123');
    expect(campos(xml)).not.toContain('InformacionReferencia/NCFModificado');
    expect(esReemplazoContingencia(xml)).toBe(true);
    expect(esReemplazoContingencia(factura())).toBe(false);
  });

  it('pide el tipo equivalente, un NCF de papel y la fecha', () => {
    expect(campos(reemplazo('B0200000123'))).toContain(
      'InformacionReferencia/NCFModificado'
    );
    expect(campos(reemplazo('E310000000001'))).toContain(
      'InformacionReferencia/NCFModificado'
    );
    expect(campos(reemplazo('B0100000123', '15-12-2026'))).toContain(
      'InformacionReferencia/FechaNCFModificado'
    );
  });
});

describe('Tablas de codificación del Formato e-CF', () => {
  it('trae las 582 provincias y municipios de la Tabla III', () => {
    expect(Object.keys(PROVINCIAS_MUNICIPIOS)).toHaveLength(582);
    expect(esCodigoUbicacion('010000')).toBe(true);
    expect(esCodigoUbicacion('999999')).toBe(false);
    expect(nombreUbicacion('010000')).toBe('Distrito Nacional');
    expect(provinciaDe('010100')).toBe('010000');
  });

  it('trae las 62 unidades de medida y los 39 impuestos adicionales', () => {
    expect(Object.keys(UNIDADES_MEDIDA)).toHaveLength(62);
    expect(abreviaturaUnidadMedida('43')).toBe('UND');
    expect(Object.keys(IMPUESTOS_ADICIONALES)).toHaveLength(39);
    expect(IMPUESTOS_ADICIONALES['001'].tasa).toBe(10);
    expect(grupoImpuestoAdicional('006')).toBe('iscEspecifico');
    expect(grupoImpuestoAdicional('023')).toBe('iscAdvalorem');
    expect(grupoImpuestoAdicional('002')).toBe('otros');
  });
});
