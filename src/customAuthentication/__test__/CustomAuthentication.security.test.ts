import fs from 'fs';
import path from 'path';
import forge from 'node-forge';
import CustomAuthentication from '../CustomAuthentication';
import Signature from '../../Signature/Signature';
import P12Reader from '../../P12Reader';

/** Certificado autofirmado desechable, válido por un día. */
const makeCertificate = () => {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 60_000);
  cert.validity.notAfter = new Date(Date.now() + 24 * 3600_000);
  const attrs = [{ name: 'commonName', value: 'Emisor de prueba' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return {
    key: forge.pki.privateKeyToPem(keys.privateKey),
    cert: forge.pki.certificateToPem(cert),
    publicKey: forge.pki.publicKeyToPem(keys.publicKey),
  };
};

describe('CustomAuthentication seed verification', () => {
  const receiver = new CustomAuthentication(
    new P12Reader('pass123').getKeyFromFile(
      path.resolve(__dirname, '../../__tests__/sample/SAMPLE_CERT.p12')
    )
  );
  const sender = makeCertificate();
  const signer = new Signature(sender.key, sender.cert);

  it('accepts a seed signed by a valid certificate and issues a usable token', async () => {
    const signed = signer.signXml(receiver.generateSeed(), 'SemillaModel');
    const token = await receiver.verifySignedSeed(signed);
    const { decoded, isExpired } = await receiver.verifyToken(token);
    expect(isExpired).toBe(false);
    expect(decoded.valor.length).toBeGreaterThan(100);
  });

  it('rejects a seed whose value was changed after signing', async () => {
    const signed = signer.signXml(receiver.generateSeed(), 'SemillaModel');
    const tampered = signed.replace(/<valor>([^<]{4})/, '<valor>AAAA');
    expect(tampered).not.toBe(signed);
    await expect(receiver.verifySignedSeed(tampered)).rejects.toThrow(
      /Verification failed: Invalid signature/
    );
  });

  it('rejects an unsigned seed', async () => {
    await expect(
      receiver.verifySignedSeed(receiver.generateSeed())
    ).rejects.toThrow(/Verification failed/);
  });

  it('rejects an expired certificate unless explicitly allowed', async () => {
    const sample = fs.readFileSync(
      path.resolve(__dirname, './data/seed-test_140133.xml'),
      'utf8'
    );
    await expect(receiver.verifySignedSeed(sample)).rejects.toThrow(
      /certificate is not valid now/
    );
    await expect(
      receiver.verifySignedSeed(sample, { allowExpiredCertificate: true })
    ).resolves.toEqual(expect.any(String));
  });

  it('asks the caller whether the seed was issued and the signer is trusted', async () => {
    const seed = receiver.generateSeed();
    const signed = signer.signXml(seed, 'SemillaModel');
    const isSeedIssued = jest.fn().mockResolvedValue(false);
    await expect(
      receiver.verifySignedSeed(signed, { isSeedIssued })
    ).rejects.toThrow(/not issued by this receiver/);
    expect(isSeedIssued).toHaveBeenCalledWith({
      valor: expect.any(String),
      fecha: expect.any(String),
    });

    await expect(
      receiver.verifySignedSeed(signed, { trustCertificate: () => false })
    ).rejects.toThrow(/not trusted/);
  });

  it('rejects old seeds when maxSeedAgeMs is set', async () => {
    const signed = signer.signXml(
      receiver
        .generateSeed()
        .replace(
          /<fecha>[^<]+<\/fecha>/,
          '<fecha>2020-01-01T00:00:00.000-04:00</fecha>'
        ),
      'SemillaModel'
    );
    await expect(
      receiver.verifySignedSeed(signed, { maxSeedAgeMs: 5 * 60_000 })
    ).rejects.toThrow(/Seed has expired/);
  });
});
