import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import P12Reader from '../P12Reader';
import Signature from '../Signature/Signature';

/**
 * Los archivos de referencia los produjo el motor original dgii-ecf 1.11.0 con
 * el SAMPLE_CERT.p12 incluido. Las firmas RSA PKCS#1 v1.5 son deterministas, así
 * que la reescritura debe dar cada byte igual: la DGII ya acepta esa salida.
 */
const sample = (...p: string[]) => path.resolve(__dirname, ...p);
const golden = (name: string) =>
  fs.readFileSync(sample('sample', 'golden', name), 'utf8');
const sha = (value?: string) =>
  createHash('sha256')
    .update(value ?? '')
    .digest('hex');

describe('Byte-for-byte compatibility with the original engine', () => {
  const data = new P12Reader('pass123').getKeyFromFile(
    sample('sample', 'SAMPLE_CERT.p12')
  );
  const signature = new Signature(data.key ?? '', data.cert ?? '');

  it('reads the same key, certificate and public key', () => {
    const expected = JSON.parse(golden('p12.sha256.json'));
    expect(sha(data.key)).toBe(expected.key);
    expect(sha(data.cert)).toBe(expected.cert);
    expect(sha(data.publicKey)).toBe(expected.publicKey);
  });

  const cases: Array<[string, string, Parameters<Signature['signXml']>[1]]> = [
    [
      'seed.xml.signed',
      '../Signature/__tests__/sample/seed.xml',
      'SemillaModel',
    ],
    [
      'Postulacion.xml.signed',
      '../Signature/__tests__/sample/Postulacion.xml',
      undefined,
    ],
    ['ECF.xml.signed', '../ecf/__tests__/sample/ECF.xml', 'ECF'],
    [
      'rfce.xml.signed',
      '../utils/__tests__/sample/convertion/rfce.xml',
      'RFCE',
    ],
    [
      'customer_receipt.xml.signed',
      '../transformers/__test__/sample/customer_receipt.xml',
      undefined,
    ],
  ];

  // customer_receipt.xml ya trae una firma. xml-crypto 6.1.2 (el de la 1.11.0)
  // quitaba esa firma anterior del nuevo resumen, así que la segunda firma no
  // verificaba. La 6.4 la incluye, como pide XMLDSig; el archivo de referencia
  // de ese caso se regeneró (la primera firma no cambia). En la 2.7.0 se
  // regeneró otra vez: la firma anterior trae etiquetas vacías y ahora el
  // resumen usa la forma canónica <X></X>, la misma que calcula la DGII.
  it.each(cases)('%s is identical', (goldenName, input, root) => {
    const xml = fs.readFileSync(path.resolve(__dirname, input), 'utf8');
    expect(signature.signXml(xml, root)).toBe(golden(goldenName));
  });
});
