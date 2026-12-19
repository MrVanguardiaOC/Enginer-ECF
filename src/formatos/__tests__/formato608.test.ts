import {
  MAXIMO_REGISTROS_608,
  esNCFFormato608,
  esNumeroComprobante,
  fechaFormato,
  fechaLimiteEnvioFormato,
  generarFormato608,
  nombreArchivoFormato,
  revisarPeriodo,
} from '..';

const RNC = '101850043';

describe('Piezas comunes de los formatos', () => {
  it('revisa el período AAAAMM', () => {
    expect(revisarPeriodo('202612')).toBeUndefined();
    expect(revisarPeriodo('202613')).toContain('no existe');
    expect(revisarPeriodo('2026-12')).toContain('6 posiciones');
  });

  it('da el día 15 del mes siguiente como fecha límite', () => {
    expect(fechaLimiteEnvioFormato('202611')).toBe('2026-12-15');
    expect(fechaLimiteEnvioFormato('202612')).toBe('2027-01-15');
    expect(() => fechaLimiteEnvioFormato('202600')).toThrow();
  });

  it('convierte fechas a AAAAMMDD y rechaza las que no existen', () => {
    expect(fechaFormato('15-12-2026')).toBe('20261215');
    expect(fechaFormato('2026-12-15')).toBe('20261215');
    expect(fechaFormato('20261215')).toBe('20261215');
    expect(fechaFormato(new Date(Date.UTC(2026, 1, 3)))).toBe('20260203');
    expect(fechaFormato('30-02-2026')).toBeUndefined();
    expect(fechaFormato('15/12/2026')).toBeUndefined();
  });

  it('reconoce NCF serie B, e-NCF y NCF anteriores a 2019', () => {
    expect(esNumeroComprobante('B0100000001')).toBe(true);
    expect(esNumeroComprobante('E310000000001')).toBe(true);
    expect(esNumeroComprobante('A010010010100000001')).toBe(true);
    expect(esNumeroComprobante('B01000001')).toBe(false);
  });

  it('nombra el archivo como la herramienta de la DGII', () => {
    expect(nombreArchivoFormato('608', RNC, '201805')).toBe(
      `DGII_F_608_${RNC}_201805.TXT`
    );
  });
});

describe('Formato 608', () => {
  it('no acepta e-NCF: se anulan con la ANECF', () => {
    const f = generarFormato608(RNC, '202612', [
      { ncf: 'E310000000009', fecha: '2026-12-10', tipoAnulacion: 10 },
    ]);
    expect(f.txt).toBe('');
    expect(f.errores[0].mensaje).toMatch(/ANECF/);
  });

  it('acepta las series y tipos de la herramienta y revisa la fecha', () => {
    expect(esNCFFormato608('B0100000001')).toBe(true);
    expect(esNCFFormato608('P1100000001')).toBe(true);
    expect(esNCFFormato608('A010010010100000001')).toBe(true);
    expect(esNCFFormato608('B0500000001')).toBe(false);
    expect(esNCFFormato608('C0100000001')).toBe(false);
    const f = generarFormato608(RNC, '202612', [
      { ncf: 'B0100000001', fecha: '30-11-2026', tipoAnulacion: 1 },
    ]);
    expect(f.errores.map((e) => e.campo)).toEqual(['Fecha de Comprobante']);
  });

  it('arma los registros en el orden de la herramienta', () => {
    const f = generarFormato608(RNC, '202612', [
      { ncf: 'b0100000005', fecha: '03-12-2026', tipoAnulacion: 3 },
      { ncf: 'B0400000009', fecha: '2026-12-10', tipoAnulacion: 10 },
    ]);
    expect(f.errores).toEqual([]);
    expect(f.encabezado).toEqual({
      rncOCedula: RNC,
      periodo: '202612',
      cantidadRegistros: 2,
    });
    expect(f.registros[0]).toEqual({
      ncf: 'B0100000005',
      fechaComprobante: '20261203',
      tipoAnulacion: 3,
    });
    expect(f.planilla).toBe(
      'B0100000005\t20261203\t3\nB0400000009\t20261210\t10'
    );
    expect(f.nombreArchivo).toBe(`DGII_F_608_${RNC}_202612.TXT`);
    expect(f.fechaLimite).toBe('2027-01-15');
  });

  it('señala cada error con su línea y campo', () => {
    const f = generarFormato608('123', '202613', [
      { ncf: 'X1', fecha: '31-04-2026', tipoAnulacion: 11 },
      { ncf: 'B0100000001', fecha: '20260401', tipoAnulacion: 1 },
      { ncf: 'B0100000001', fecha: '20260402', tipoAnulacion: 2 },
    ]);
    const campos = f.errores.map((e) => `${e.linea}:${e.campo}`);
    expect(campos).toEqual([
      '0:RNC o Cédula',
      '0:Período',
      '1:Número de Comprobante Fiscal',
      '1:Fecha de Comprobante',
      '1:Tipo de Anulación',
      '3:Número de Comprobante Fiscal',
    ]);
    expect(f.errores[5].mensaje).toContain('línea 2');
    expect(f.fechaLimite).toBeUndefined();
  });

  it('sin registros manda a presentarlo en cero, y no pasa del máximo', () => {
    expect(generarFormato608(RNC, '202612', []).errores[0].mensaje).toContain(
      'Declaraciones en Cero'
    );
    const muchos = Array.from({ length: MAXIMO_REGISTROS_608 + 1 }, (_, i) => ({
      ncf: `B01${String(i + 1).padStart(8, '0')}`,
      fecha: '20261201',
      tipoAnulacion: 1,
    }));
    const f = generarFormato608(RNC, '202612', muchos);
    expect(f.errores.map((e) => e.campo)).toEqual(['Cantidad Registros']);
  });
});
