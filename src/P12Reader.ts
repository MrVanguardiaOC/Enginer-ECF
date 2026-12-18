import fs from 'fs';
import forge from 'node-forge';

export interface P12ReaderData {
  key: string | undefined;
  cert: string | undefined;
  publicKey?: string | undefined;
}

export interface P12CertificateInfo {
  subject: string;
  issuer: string;
  validFrom: Date;
  validTo: Date;
  serialNumber: string;
}

interface ParsedP12 {
  privateKey: forge.pki.rsa.PrivateKey;
  certificate: forge.pki.Certificate;
}

const formatName = (attributes: forge.pki.CertificateField[]): string =>
  attributes.map((attr) => `${attr.shortName}=${attr.value}`).join(', ');

const describeError = (err: unknown): string => {
  const message = err instanceof Error ? err.message : String(err);
  // forge reporta una contraseña equivocada como un fallo de MAC o de descifrado.
  if (/mac could not be verified|invalid password|PKCS#12 MAC/i.test(message)) {
    return `Unable to open the .p12: wrong passphrase? (${message})`;
  }
  return message;
};

/**
 * Lee la llave privada y el certificado de firma de un archivo .p12 / .pfx.
 *
 * Los certificados emitidos para la DGII (Avansi, Viafirma, Cámara de
 * Comercio…) suelen traer la cadena completa. El certificado que se devuelve
 * es siempre el que corresponde a la llave privada, nunca uno de la CA.
 */
class P12Reader {
  private readonly passphrase: string;

  constructor(passphrase: string) {
    this.passphrase = passphrase;
  }

  private parse = (p12Base64: string): ParsedP12 => {
    const p12Der = forge.util.decode64(p12Base64);
    const p12Asn1 = forge.asn1.fromDer(p12Der);
    const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, this.passphrase);

    const keyBags = [
      ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
        forge.pki.oids.pkcs8ShroudedKeyBag
      ] ?? []),
      ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[
        forge.pki.oids.keyBag
      ] ?? []),
    ];
    const keyBag = keyBags.find((bag) => bag.key);
    if (!keyBag?.key) {
      throw new Error('Unable to get private key.');
    }
    const privateKey = keyBag.key as forge.pki.rsa.PrivateKey;

    const certBags = (
      p12.getBags({ bagType: forge.pki.oids.certBag })[
        forge.pki.oids.certBag
      ] ?? []
    ).filter((bag) => bag.cert);
    if (!certBags.length) {
      throw new Error('Certificate bags not found');
    }

    const matchesKey = (cert: forge.pki.Certificate) => {
      const publicKey = cert.publicKey as forge.pki.rsa.PublicKey;
      return (
        !!publicKey?.n &&
        publicKey.n.equals(privateKey.n) &&
        publicKey.e.equals(privateKey.e)
      );
    };
    const certificate = (
      certBags.find((bag) => bag.cert && matchesKey(bag.cert)) ?? certBags[0]
    ).cert as forge.pki.Certificate;

    return { privateKey, certificate };
  };

  private toData = ({ privateKey, certificate }: ParsedP12): P12ReaderData => ({
    key: forge.pki.privateKeyToPem(privateKey),
    cert: forge.pki.certificateToPem(certificate),
    publicKey: forge.pki.publicKeyToPem(certificate.publicKey),
  });

  private toInfo = ({ certificate }: ParsedP12): P12CertificateInfo => ({
    subject: formatName(certificate.subject.attributes),
    issuer: formatName(certificate.issuer.attributes),
    validFrom: certificate.validity.notBefore,
    validTo: certificate.validity.notAfter,
    serialNumber: certificate.serialNumber,
  });

  /**
   * Lee la llave y el certificado de un archivo .p12
   * @param fileName Ruta completa del archivo .p12
   */
  getKeyFromFile = (fileName: string): P12ReaderData => {
    try {
      return this.toData(this.parse(fs.readFileSync(fileName, 'base64')));
    } catch (err) {
      throw new Error(
        `${describeError(err)}: use path.resolve(__dirname, filename) if needed`
      );
    }
  };

  /**
   * Lee el .p12 desde un texto base64 (por ejemplo, guardado en S3, un vault o una base de datos).
   * @param p12file El .p12 en base64
   */
  getKeyFromStringBase64 = (p12file: string): P12ReaderData => {
    try {
      return this.toData(this.parse(p12file));
    } catch (err) {
      throw new Error(describeError(err));
    }
  };

  /**
   * Datos básicos del certificado .p12, incluida la fecha de vencimiento.
   * @param fileName Ruta completa del archivo .p12
   */
  getCertificateInfo = (fileName: string): P12CertificateInfo => {
    try {
      return this.toInfo(this.parse(fs.readFileSync(fileName, 'base64')));
    } catch (err) {
      throw new Error(
        `Unable to extract certificate info: ${describeError(err)}`
      );
    }
  };

  /**
   * Datos básicos de un certificado .p12 en base64, incluida la fecha de vencimiento.
   * @param p12base64 El certificado .p12 en base64
   */
  getCertificateInfoFromBase64 = (p12base64: string): P12CertificateInfo => {
    try {
      return this.toInfo(this.parse(p12base64));
    } catch (err) {
      throw new Error(
        `Unable to extract certificate info: ${describeError(err)}`
      );
    }
  };
}

export default P12Reader;
