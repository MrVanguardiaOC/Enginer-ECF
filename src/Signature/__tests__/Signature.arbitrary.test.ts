import Signature from '../Signature';
import fs from 'fs';
import path from 'path';
import { DOMParser } from '@xmldom/xmldom';
import xpath from 'xpath';
import {
  hasTestCertificate,
  readTestCertificate,
} from '../../test_cert/hasTestCertificate';

const describeWithCertificate = hasTestCertificate() ? describe : describe.skip;

describeWithCertificate('Sign Arbitrary XML Documents', () => {
  it('Should sign Postulacion XML document', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    const postulacionXml = fs.readFileSync(
      path.resolve(__dirname, 'sample/Postulacion.xml'),
      'utf-8'
    );

    const signature = new Signature(certs.key, certs.cert);

    // Firma un XML cualquiera con un elemento raíz propio
    const signedXml = signature.signXml(postulacionXml, 'Postulacion');

    // Revisa que la firma quedó dentro del documento
    const doc = new DOMParser().parseFromString(signedXml) as any;

    // Revisa que existe el elemento Signature
    const signatureNodes = xpath.select(
      "//*[local-name(.)='Signature']",
      doc
    ) as any;
    expect(signatureNodes.length).toBeGreaterThan(0);

    // Revisa que existe DigestValue
    const digestNodes = xpath.select(
      "//*[local-name(.)='DigestValue']",
      doc
    ) as any;
    expect(digestNodes.length).toBeGreaterThan(0);
    expect(digestNodes[0].firstChild.data).toBeTruthy();

    // Revisa que existe SignatureValue
    const signatureValueNodes = xpath.select(
      "//*[local-name(.)='SignatureValue']",
      doc
    ) as any;
    expect(signatureValueNodes.length).toBeGreaterThan(0);
    expect(signatureValueNodes[0].firstChild.data).toBeTruthy();

    // Revisa que el contenido original se conserva
    const postulacionNodes = xpath.select(
      "//*[local-name(.)='Postulacion']",
      doc
    ) as any;
    expect(postulacionNodes.length).toBe(1);

    const postulacionIDNodes = xpath.select(
      "//*[local-name(.)='PostulacionID']",
      doc
    ) as any;
    expect(postulacionIDNodes[0].firstChild.data).toBe('12345');
  });

  it('Should sign any custom XML root element', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    // Crea un XML propio
    const customXml = `<?xml version="1.0" encoding="utf-8"?>
<CustomDocument>
  <DocumentID>12345</DocumentID>
  <Title>Test Document</Title>
  <Content>This is a test</Content>
</CustomDocument>`;

    const signature = new Signature(certs.key, certs.cert);

    // Firma con un elemento raíz propio
    const signedXml = signature.signXml(customXml, 'CustomDocument');

    // Revisa que la firma quedó dentro
    const doc = new DOMParser().parseFromString(signedXml) as any;

    const signatureNodes = xpath.select(
      "//*[local-name(.)='Signature']",
      doc
    ) as any;
    expect(signatureNodes.length).toBeGreaterThan(0);

    // Revisa que el contenido original se conserva
    const customDocNodes = xpath.select(
      "//*[local-name(.)='CustomDocument']",
      doc
    ) as any;
    expect(customDocNodes.length).toBe(1);
  });

  it('Should auto-detect root element from Postulacion XML', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    const postulacionXml = fs.readFileSync(
      path.resolve(__dirname, 'sample/Postulacion.xml'),
      'utf-8'
    );

    const signature = new Signature(certs.key, certs.cert);

    // Firma sin indicar la raíz: debe detectar 'Postulacion' solo
    const signedXml = signature.signXml(postulacionXml);

    // Revisa que la firma quedó dentro
    const doc = new DOMParser().parseFromString(signedXml) as any;

    const signatureNodes = xpath.select(
      "//*[local-name(.)='Signature']",
      doc
    ) as any;
    expect(signatureNodes.length).toBeGreaterThan(0);

    // Revisa que el contenido original se conserva
    const postulacionNodes = xpath.select(
      "//*[local-name(.)='Postulacion']",
      doc
    ) as any;
    expect(postulacionNodes.length).toBe(1);

    const postulacionIDNodes = xpath.select(
      "//*[local-name(.)='PostulacionID']",
      doc
    ) as any;
    expect(postulacionIDNodes[0].firstChild.data).toBe('12345');
  });

  it('Should auto-detect root element from any custom XML', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    // Crea un XML propio
    const customXml = `<?xml version="1.0" encoding="utf-8"?>
<MyCustomRoot>
  <Field1>Value1</Field1>
  <Field2>Value2</Field2>
</MyCustomRoot>`;

    const signature = new Signature(certs.key, certs.cert);

    // Firma sin indicar la raíz: debe detectar 'MyCustomRoot' solo
    const signedXml = signature.signXml(customXml);

    // Revisa que la firma quedó dentro
    const doc = new DOMParser().parseFromString(signedXml) as any;

    const signatureNodes = xpath.select(
      "//*[local-name(.)='Signature']",
      doc
    ) as any;
    expect(signatureNodes.length).toBeGreaterThan(0);

    // Revisa que el contenido original se conserva
    const rootNodes = xpath.select(
      "//*[local-name(.)='MyCustomRoot']",
      doc
    ) as any;
    expect(rootNodes.length).toBe(1);
  });

  it('Should throw error for invalid XML with no root element (auto-detect)', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    // Entrada basura: no hay una estructura XML válida
    const invalidXml = 'this is not xml at all';

    const signature = new Signature(certs.key, certs.cert);

    // Debe lanzar un error: no se puede detectar el elemento raíz
    expect(() => signature.signXml(invalidXml)).toThrow();
  });

  it('Should throw error for XML with invalid structure (explicit root)', () => {
    const certs = readTestCertificate();

    if (!certs.key || !certs.cert) {
      return;
    }

    // XML con varias raíces: provoca un error del lector
    const invalidXml = '<Doc><A></A>';

    const signature = new Signature(certs.key, certs.cert);

    // Debe lanzar un error aunque se indique la raíz
    // (la validación es la misma se indique o se detecte la raíz)
    expect(() => signature.signXml(invalidXml, 'Doc')).toThrow('Invalid XML');
  });
});
