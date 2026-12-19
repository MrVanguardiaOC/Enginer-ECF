import {
  armarTxtFormato,
  generarFormato606,
  generarFormato607,
  generarFormato608,
  montoFormato,
  revisarMonto,
  revisarPeriodoNG0718,
  umbralConsumo607,
} from '..';

const RNC = '101850043';
const CEDULA = '00113918205';

describe('Piezas comunes del TXT', () => {
  it('escribe montos con punto y dos decimales, sin miles', () => {
    expect(montoFormato(1500)).toBe('1500.00');
    expect(montoFormato(0.1 + 0.2)).toBe('0.30');
    expect(revisarMonto('1500.5')).toBeUndefined();
    expect(revisarMonto('1,500.00')).toContain('no es un monto');
    expect(revisarMonto(-1)).toContain('negativo');
    expect(revisarMonto(1.234)).toContain('dos decimales');
    expect(revisarMonto(1234567890)).toContain('12 posiciones');
    expect(revisarMonto(999999999.99)).toBeUndefined();
  });

  it('rechaza períodos anteriores a mayo 2018', () => {
    expect(revisarPeriodoNG0718('201805')).toBeUndefined();
    expect(revisarPeriodoNG0718('201804')).toContain('anterior a mayo 2018');
  });

  it('arma el encabezado y las líneas separadas por pipe', () => {
    expect(
      armarTxtFormato('608', RNC, '202612', [['B0100000001', '20261201', '01']])
    ).toBe(`608|${RNC}|202612|1\r\nB0100000001|20261201|01`);
  });

  it('usa RD$50,000 en mayo y junio de 2018 y RD$250,000 después', () => {
    expect(umbralConsumo607('201805')).toBe(50000);
    expect(umbralConsumo607('201806')).toBe(50000);
    expect(umbralConsumo607('201807')).toBe(250000);
    expect(umbralConsumo607('202612')).toBe(250000);
  });
});

describe('Formato 606', () => {
  const compra = {
    rncOCedula: RNC,
    tipoBienesServicios: 2,
    ncf: 'E310000000005',
    fechaComprobante: '03-12-2026',
    fechaPago: '2026-12-10',
    montoServicios: 1000,
    montoBienes: '500.50',
    itbisFacturado: 270.09,
    itbisRetenido: 54.02,
    itbisLlevadoAlCosto: 70.09,
    tipoRetencionISR: 2,
    montoRetencionRenta: 100,
    formaPago: 2,
  };

  it('arma los 23 campos del Anexo A con sus cálculos', () => {
    const f = generarFormato606(RNC, '202612', [compra]);
    expect(f.errores).toEqual([]);
    expect(f.avisos).toEqual([]);
    expect(f.nombreArchivo).toBe(`DGII_F_606_${RNC}_202612.TXT`);
    expect(f.fechaLimite).toBe('2027-01-15');
    const [encabezado, linea] = f.txt.split('\r\n');
    expect(encabezado).toBe(`606|${RNC}|202612|1`);
    const campos = linea.split('|');
    expect(campos).toHaveLength(23);
    expect(campos).toEqual([
      RNC,
      '1',
      '02',
      'E310000000005',
      '',
      '20261203',
      '20261210',
      '1000.00',
      '500.50',
      '1500.50',
      '270.09',
      '54.02',
      '',
      '70.09',
      '200.00',
      '',
      '02',
      '100.00',
      '',
      '',
      '',
      '',
      '02',
    ]);
  });

  it('marca la cédula como tipo 2', () => {
    const f = generarFormato606(RNC, '202612', [
      { ...compra, rncOCedula: '001-1391820-5' },
    ]);
    expect(f.registros[0].tipoId).toBe(2);
    expect(f.registros[0].rncOCedula).toBe(CEDULA);
  });

  it('revisa códigos, montos, retenciones y campos no habilitados', () => {
    const f = generarFormato606(RNC, '202612', [
      {
        ...compra,
        tipoBienesServicios: 12,
        formaPago: 8,
        tipoRetencionISR: undefined,
        itbisPercibido: 5,
        montoBienes: 1.234,
        itbisLlevadoAlCosto: 300,
      },
      compra,
      compra,
    ]);
    const campos = f.errores.map((e) => `${e.linea}:${e.campo}`);
    expect(campos).toEqual(
      expect.arrayContaining([
        '1:Tipo Bienes y Servicios Comprados',
        '1:Monto Facturado en Bienes',
        '1:ITBIS percibido en compras',
        '1:ITBIS llevado al Costo',
        '1:Tipo de Retención en ISR',
        '1:Forma de Pago',
        '3:NCF',
      ])
    );
    expect(f.txt).toBe('');
  });

  it('avisa si hay retención sin fecha de pago', () => {
    const f = generarFormato606(RNC, '202612', [
      { ...compra, fechaPago: undefined },
    ]);
    expect(f.errores).toEqual([]);
    expect(f.avisos[0].campo).toBe('Fecha Pago');
  });

  it('sin compras pide el informativo en cero', () => {
    const f = generarFormato606(RNC, '202612', []);
    expect(f.errores[0].mensaje).toContain('informativo en cero');
  });
});

describe('Formato 607', () => {
  const venta = {
    identificacion: '131246796',
    ncf: 'E310000000009',
    tipoIngreso: 1,
    fechaComprobante: '05-12-2026',
    montoFacturado: 10000,
    itbisFacturado: 1800,
    propinaLegal: 1000,
    formasCobro: { tarjeta: 12800 },
  };

  it('arma los 23 campos del Anexo B', () => {
    const f = generarFormato607(RNC, '202612', [venta]);
    expect(f.errores).toEqual([]);
    expect(f.avisos).toEqual([]);
    const [encabezado, linea] = f.txt.split('\r\n');
    expect(encabezado).toBe(`607|${RNC}|202612|1`);
    const campos = linea.split('|');
    expect(campos).toHaveLength(23);
    expect(campos.slice(0, 9)).toEqual([
      '131246796',
      '1',
      'E310000000009',
      '',
      // Tipo de ingreso en una posición, como lo escribe la herramienta
      '1',
      '20261205',
      '',
      '10000.00',
      '1800.00',
    ]);
    expect(campos[15]).toBe('1000.00');
    expect(campos[18]).toBe('12800.00');
  });

  it('acepta pasaporte con tipo 3 y deduce cédula', () => {
    const f = generarFormato607(RNC, '202612', [
      { ...venta, identificacion: 'ab123456', tipoIdentificacion: 3 },
      { ...venta, identificacion: CEDULA, ncf: 'E310000000010' },
    ]);
    expect(f.errores).toEqual([]);
    expect(f.registros[0].identificacion).toBe('AB123456');
    expect(f.registros[1].tipoIdentificacion).toBe(2);
  });

  it('pide la fecha de retención y no deja los percibidos', () => {
    const f = generarFormato607(RNC, '202612', [
      { ...venta, itbisRetenidoTerceros: 540, isrPercibido: 1 },
      { ...venta, identificacion: '12345', tipoIngreso: 7 },
    ]);
    const campos = f.errores.map((e) => `${e.linea}:${e.campo}`);
    expect(campos).toEqual(
      expect.arrayContaining([
        '1:Fecha de Retención',
        '1:ISR Percibido',
        '2:RNC, Cédula o Pasaporte',
        '2:Tipo de Ingreso',
        '2:Número Comprobante Fiscal',
      ])
    );
  });

  it('avisa si las formas de cobro no cuadran y si la factura de consumo es chica', () => {
    const f = generarFormato607(RNC, '202612', [
      {
        ...venta,
        ncf: 'E320000000001',
        formasCobro: { efectivo: 5000 },
      },
    ]);
    expect(f.errores).toEqual([]);
    expect(f.avisos.map((a) => a.campo)).toEqual([
      'Formas de pago',
      'Número Comprobante Fiscal',
    ]);
    expect(f.avisos[1].mensaje).toContain('RD$250,000');
  });

  it('rechaza un período de antes de la NG 07-2018', () => {
    const f = generarFormato607(RNC, '201712', [venta]);
    expect(f.errores[0].campo).toBe('Periodo');
    expect(f.fechaLimite).toBeUndefined();
  });
});

describe('Formato 608 en TXT', () => {
  it('escribe el TXT del Anexo C', () => {
    const f = generarFormato608(RNC, '202612', [
      { ncf: 'b0100000005', fecha: '03-12-2026', tipoAnulacion: 3 },
      { ncf: 'B0400000009', fecha: '2026-12-10', tipoAnulacion: 10 },
    ]);
    // CR+LF como el archivo de la herramienta, sin salto final
    expect(f.txt).toBe(
      `608|${RNC}|202612|2\r\nB0100000005|20261203|03\r\nB0400000009|20261210|10`
    );
  });

  it('no escribe TXT si hay errores', () => {
    const f = generarFormato608(RNC, '202612', [
      { ncf: 'X1', fecha: '03-12-2026', tipoAnulacion: 3 },
    ]);
    expect(f.txt).toBe('');
  });
});
