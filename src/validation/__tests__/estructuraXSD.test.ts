import { REGLAS_XSD_POR_TIPO, VALORES_XSD, validarECFAntesDeEnviar } from '..';
import Signature from '../../Signature/Signature';
import { expandirVacios } from '../../Signature/custom/Digest';
import {
  certificadoDePrueba,
  ecfDeEjemplo,
  ecfFirmadoDeEjemplo,
  OpcionesEjemplo,
} from '../../test_cert/ecfEjemplo';
import { convertECF32ToRFCE, validateXMLCertificate } from '../../utils';

type Tipo = NonNullable<OpcionesEjemplo['tipo']>;
const TIPOS: Tipo[] = [31, 32, 33, 34, 41, 43, 44, 45, 46, 47];
const AHORA = new Date('2026-12-17T12:00:00Z');

const errores = (xml: string) =>
  validarECFAntesDeEnviar(xml, { ahora: AHORA }).errores.map(
    (e) => `${e.campo}: ${e.mensaje}`
  );

const ejemplo = (tipo: Tipo) =>
  ecfDeEjemplo({ tipo, secuencia: 5, fechaEmision: '15-12-2026' });

describe('Estructura de cada tipo de e-CF según su XSD oficial', () => {
  it('tiene reglas para los diez tipos', () => {
    expect(Object.keys(REGLAS_XSD_POR_TIPO).map(Number).sort()).toEqual(
      [...TIPOS].sort()
    );
    expect(VALORES_XSD.TipoIngresos).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
    ]);
  });

  it.each(TIPOS)('el ejemplo del tipo %i pasa sin errores', (tipo) => {
    expect(errores(ejemplo(tipo))).toEqual([]);
  });

  it('rechaza un comprador en gastos menores (43)', () => {
    const xml = ejemplo(43).replace(
      '<Totales>',
      '<Comprador><RazonSocialComprador>X</RazonSocialComprador></Comprador><Totales>'
    );
    expect(errores(xml).join('\n')).toMatch(/43 no lleva el bloque Comprador/);
  });

  it('pide el comprador en la factura de consumo (32)', () => {
    const xml = ejemplo(32).replace(
      /<Comprador>[\s\S]*?<\/Comprador>|<Comprador\/>/,
      ''
    );
    expect(errores(xml).join('\n')).toMatch(/32 necesita el bloque Comprador/);
  });

  it('no deja RNCComprador en un pago al exterior (47)', () => {
    const xml = ejemplo(47).replace(
      '<IdentificadorExtranjero>',
      '<RNCComprador>131246796</RNCComprador><IdentificadorExtranjero>'
    );
    expect(errores(xml).join('\n')).toMatch(/47 no lleva RNCComprador/);
  });

  it('pide MontoISRRetenido en cada ítem del tipo 47', () => {
    const xml = ejemplo(47).replace(
      /<MontoISRRetenido>[^<]*<\/MontoISRRetenido>/g,
      ''
    );
    expect(errores(xml).join('\n')).toMatch(/MontoISRRetenido/);
  });

  it('pide la retención en cada ítem del tipo 41', () => {
    const xml = ejemplo(41).replace(/<Retencion>[\s\S]*?<\/Retencion>/g, '');
    expect(errores(xml).join('\n')).toMatch(/Retencion/);
  });

  it('no acepta montos gravados al 18 % en el régimen especial (46)', () => {
    const xml = ejemplo(46).replace(
      '<MontoGravadoI3>',
      '<MontoGravadoI1>10.00</MontoGravadoI1><MontoGravadoI3>'
    );
    expect(errores(xml).join('\n')).toMatch(
      /46 no lleva MontoGravadoI1 en los totales/
    );
  });

  it('revisa las listas cerradas del XSD', () => {
    const xml = ejemplo(31)
      .replace(
        '<TipoIngresos>01</TipoIngresos>',
        '<TipoIngresos>07</TipoIngresos>'
      )
      .replace('<TipoPago>1</TipoPago>', '<TipoPago>9</TipoPago>');
    const texto = errores(xml).join('\n');
    expect(texto).toMatch(/TipoIngresos/);
    expect(texto).toMatch(/TipoPago/);
  });

  it('revisa el formato del monto y del teléfono', () => {
    const xml = ejemplo(31)
      .replace(
        /<MontoTotal>[^<]*<\/MontoTotal>/,
        '<MontoTotal>1180.005</MontoTotal>'
      )
      .replace('809-555-0100', '8095550100');
    const texto = errores(xml).join('\n');
    expect(texto).toMatch(/16 enteros y hasta 2 decimales/);
    expect(texto).toMatch(/TelefonoEmisor/);
  });

  it('avisa de un texto largo sin firmar y lo da por error ya firmado', () => {
    const xml = ejemplo(31).replace(
      /<NombreItem>[^<]*<\/NombreItem>/,
      `<NombreItem>${'A'.repeat(81)}</NombreItem>`
    );
    const sinFirma = validarECFAntesDeEnviar(xml, { ahora: AHORA });
    expect(sinFirma.errores).toEqual([]);
    expect(sinFirma.advertencias.map((a) => a.mensaje).join('\n')).toMatch(
      /NombreItem tiene 81 caracteres/
    );
    const { key, cert } = certificadoDePrueba();
    const firmado = new Signature(key!, cert!).signXml(xml, 'ECF', {
      limitFieldLengths: false,
    });
    expect(errores(firmado).join('\n')).toMatch(/firmar de nuevo/);
  });

  it('revisa NCFModificado y CodigoModificacion en las notas', () => {
    const xml = ejemplo(34)
      .replace(
        /<NCFModificado>[^<]*<\/NCFModificado>/,
        '<NCFModificado>E31000000001</NCFModificado>'
      )
      .replace(
        /<CodigoModificacion>[^<]*<\/CodigoModificacion>/,
        '<CodigoModificacion>6</CodigoModificacion>'
      );
    const texto = errores(xml);
    expect(texto.join('\n')).toMatch(/NCFModificado/);
    expect(texto.join('\n')).toMatch(/CodigoModificacion/);
  });

  it('no deja pasar más de 1000 ítems', () => {
    const xml = ecfDeEjemplo({
      tipo: 31,
      secuencia: 5,
      lineas: 1001,
      fechaEmision: '15-12-2026',
    });
    expect(errores(xml).join('\n')).toMatch(/1000/);
  });
});

describe('RFCE y firma con etiquetas vacías', () => {
  it('el RFCE de un consumidor sin datos lleva <Comprador> antes de los totales', () => {
    const { xml } = convertECF32ToRFCE(
      ecfFirmadoDeEjemplo({ tipo: 32, secuencia: 9, rncComprador: null })
    );
    expect(xml).toMatch(/<\/Emisor>\s*<Comprador><\/Comprador>\s*<Totales>/);
  });

  it('firma y verifica un documento con etiquetas vacías', () => {
    const { key, cert } = certificadoDePrueba();
    const firmado = new Signature(key!, cert!).signXml(
      '<RFCE><A>1</A><B/><C></C><D x="1"/></RFCE>',
      'RFCE'
    );
    expect(validateXMLCertificate(firmado, { silent: true }).isValid).toBe(
      true
    );
  });

  it('escribe las etiquetas vacías en su forma canónica', () => {
    expect(expandirVacios('<R><B/><C x="1" y="a/b"/><D>t</D></R>')).toBe(
      '<R><B></B><C x="1" y="a/b"></C><D>t</D></R>'
    );
  });
});
