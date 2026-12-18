import forge from 'node-forge';
import P12Reader from '../P12Reader';

const makeCert = (
  publicKey: forge.pki.PublicKey,
  subject: string,
  issuer: string,
  signer: forge.pki.rsa.PrivateKey
) => {
  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = String(Math.floor(Math.random() * 1e6));
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 3600_000);
  cert.setSubject([{ name: 'commonName', value: subject }]);
  cert.setIssuer([{ name: 'commonName', value: issuer }]);
  cert.sign(signer, forge.md.sha256.create());
  return cert;
};

describe('P12Reader with a certificate chain', () => {
  it('returns the certificate that matches the private key, not the CA', () => {
    const caKeys = forge.pki.rsa.generateKeyPair(1024);
    const userKeys = forge.pki.rsa.generateKeyPair(1024);
    const ca = makeCert(
      caKeys.publicKey,
      'CA de prueba',
      'CA de prueba',
      caKeys.privateKey
    );
    const user = makeCert(
      userKeys.publicKey,
      'Firmante',
      'CA de prueba',
      caKeys.privateKey
    );

    // La CA va primero a propósito: el lector viejo devolvía el primer certificado.
    const p12 = forge.pkcs12.toPkcs12Asn1(
      userKeys.privateKey,
      [ca, user],
      'clave',
      {
        algorithm: '3des',
      }
    );
    const base64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());

    const data = new P12Reader('clave').getKeyFromStringBase64(base64);
    const read = forge.pki.certificateFromPem(data.cert ?? '');
    expect(read.subject.getField('CN').value).toBe('Firmante');
    expect(data.publicKey).toContain('BEGIN PUBLIC KEY');
  });

  it('explains a wrong passphrase', () => {
    const keys = forge.pki.rsa.generateKeyPair(1024);
    const cert = makeCert(keys.publicKey, 'X', 'X', keys.privateKey);
    const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'correcta', {
      algorithm: '3des',
    });
    const base64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());
    expect(() =>
      new P12Reader('mala').getKeyFromStringBase64(base64)
    ).toThrow();
  });
});
