import CustomAuthentication from '../CustomAuthentication';
import path from 'path';
import fs from 'fs';
import {
  hasTestCertificate,
  readTestCertificate,
} from '../../test_cert/hasTestCertificate';

const describeWithCertificate = hasTestCertificate() ? describe : describe.skip;

describeWithCertificate('Custom Authentication', () => {
  let customAuthentication: CustomAuthentication;

  // Se crea en un hook y no dentro del `describe`: el constructor rechaza
  // llaves vacías, y Jest evalúa el cuerpo de un `describe` aunque la suite se
  // salte. Los hooks solo corren en las suites que de verdad se ejecutan.
  beforeAll(() => {
    customAuthentication = new CustomAuthentication(readTestCertificate());
  });

  it('Generate a random seed file ', () => {
    const seed = customAuthentication.generateSeed();
    expect(seed).toBeDefined();
  });

  it('Validate Seed', async () => {
    const signedSeed = fs.readFileSync(
      path.resolve(__dirname, './data/seed-test_140133.xml'),
      'utf8'
    );

    // Este ejemplo se firmó con un certificado de prueba que ya venció.
    const token = await customAuthentication.verifySignedSeed(signedSeed, {
      allowExpiredCertificate: true,
    });

    const verification = await customAuthentication.verifyToken(token);
    expect(verification.isExpired).toBeFalsy();
  });

  it('Validate Seed with failed response', async () => {
    const signedSeed = fs.readFileSync(
      path.resolve(__dirname, './data/seed-test_140133.xml'),
      'utf8'
    );

    // Este ejemplo se firmó con un certificado de prueba que ya venció.
    const token = await customAuthentication.verifySignedSeed(signedSeed, {
      allowExpiredCertificate: true,
    });

    await expect(
      customAuthentication.verifyToken(token + '1')
    ).rejects.toThrow();
  });
});
