import fs from 'fs';
import path from 'path';

import P12Reader, { P12ReaderData } from '../P12Reader';

/**
 * El certificado de pruebas de la DGII es privado: `*.p12` está en
 * .gitignore y la integración continua lo baja de un repositorio privado con
 * `CERTIFICATE_ACCESS_TOKEN`. Por eso no está en un clon nuevo ni en los pull
 * requests que vienen de forks, a los que GitHub no les da los secretos.
 *
 * Las suites que necesitan firmar o autenticarse con la DGII usan estas
 * funciones para saltarse cuando falta el certificado, en vez de fallar con
 * una ruta ilegible. Todo lo que no lo necesita sigue corriendo, así quien no
 * lo tiene recibe un resultado útil y no una build en rojo.
 *
 * @returns Ruta absoluta del certificado, o `null` si no está disponible.
 */
export const getTestCertificatePath = (): string | null => {
  const certificateName = process.env.CERTIFICATE_NAME;

  if (!certificateName) {
    return null;
  }

  const certificatePath = path.resolve(__dirname, certificateName);

  return fs.existsSync(certificatePath) ? certificatePath : null;
};

/**
 * Si el certificado de pruebas de la DGII está disponible en esta corrida.
 *
 * @see getTestCertificatePath
 */
export const hasTestCertificate = (): boolean =>
  getTestCertificatePath() !== null;

/**
 * Carga el certificado de pruebas de la DGII, o llaves vacías si no está
 * disponible.
 *
 * Devolver en vez de lanzar un error es a propósito: Jest evalúa el cuerpo
 * de un `describe` aunque la suite se salte, así que una suite que carga el
 * certificado dentro del `describe` igual explotaría si falta el archivo.
 * Las llaves vacías también mantienen útiles los `if (!certs.key || !certs.cert)`
 * que ya tienen las pruebas.
 */
export const readTestCertificate = (): P12ReaderData => {
  const certificatePath = getTestCertificatePath();

  if (!certificatePath) {
    return { key: undefined, cert: undefined, publicKey: undefined };
  }

  const reader = new P12Reader(process.env.CERTIFICATE_TEST_PASSWORD || '');

  return reader.getKeyFromFile(certificatePath);
};

/**
 * Las suites de integración llaman al ambiente de pruebas real de la DGII.
 * Solo corren si el certificado está Y además `DGII_INTEGRATION=1`, así un
 * `pnpm test` normal nunca le manda nada a la DGII.
 */
export const hasDgiiIntegration = (): boolean =>
  process.env.DGII_INTEGRATION === '1' && hasTestCertificate();
