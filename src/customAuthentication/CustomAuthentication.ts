import { DOMParser } from '@xmldom/xmldom';
import * as xpath from 'xpath';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { P12ReaderData } from '../P12Reader';
import { validateXMLCertificate } from '../utils/validateXMLCertificate';
import { asegurarXmlSinDoctype } from '../utils/xmlSeguro';

export interface DecodedToken {
  valor: string;
  timestamp: string;
  iat: number;
  exp: number;
}

export interface VerifySignedSeedOptions {
  /**
   * Confirma que la semilla la emitiste tú y que no se ha usado (la DGII
   * recomienda esta revisión). Devuelve `false` para rechazarla. Muy
   * recomendado: sin esto, una semilla bien firmada se podría reutilizar.
   */
  isSeedIssued?: (seed: {
    valor: string;
    fecha: string;
  }) => boolean | Promise<boolean>;
  /**
   * Decisión extra sobre el certificado que firmó la semilla, por ejemplo
   * comparar el RNC o la cédula de su sujeto con el remitente. Devuelve `false` para rechazar.
   */
  trustCertificate?: (
    cert: crypto.X509Certificate
  ) => boolean | Promise<boolean>;
  /** Rechaza semillas cuya `fecha` tenga más de estos milisegundos. */
  maxSeedAgeMs?: number;
  /** Acepta semillas firmadas con un certificado vencido. Por defecto `false`. */
  allowExpiredCertificate?: boolean;
  /** Duración del token emitido, en el formato de jsonwebtoken. Por defecto `1h`. */
  expiresIn?: jwt.SignOptions['expiresIn'];
}

/** Diferencia horaria de República Dominicana (sin horario de verano). */
const DR_OFFSET_HOURS = -4;

/**
 * Autenticación propia que usa un receptor (comunicación emisor-receptor)
 * para emitir semillas, validar la semilla firmada y emitir un token.
 */
class CustomAuthentication {
  private readonly cert: P12ReaderData;

  constructor(cert: P12ReaderData) {
    if (!cert.key || !cert.publicKey) {
      throw new Error('Certificate key and Pem are not defined');
    }
    this.cert = cert;
  }

  /** Arma una semilla nueva sin firmar (`SemillaModel`) con 128 bytes al azar. */
  generateSeed(): string {
    const randomValue = crypto.randomBytes(128).toString('base64');

    const localDate = new Date(Date.now() + DR_OFFSET_HOURS * 3600 * 1000);
    const formattedDate = localDate.toISOString().replace('Z', '-04:00');

    return `<?xml version="1.0" encoding="utf-8"?>
    <SemillaModel xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
        <valor>${randomValue}</valor>
        <fecha>${formattedDate}</fecha>
    </SemillaModel>`;
  }

  /**
   * Verifica una semilla firmada y devuelve un token bearer (JWT RS256, 1 hora).
   *
   * La firma XML se verifica criptográficamente con el certificado que viene
   * en `KeyInfo`, así que una semilla alterada o una firma falsa se rechazan.
   * Los certificados vencidos se rechazan, salvo que se permitan.
   */
  async verifySignedSeed(
    signedXml: string,
    options: VerifySignedSeedOptions = {}
  ): Promise<string> {
    try {
      asegurarXmlSinDoctype(signedXml);
      const doc = new DOMParser().parseFromString(signedXml, 'text/xml');
      const root = doc.documentElement;
      if (!root || root.localName !== 'SemillaModel') {
        throw new Error('Root element must be SemillaModel');
      }

      const valor = String(
        xpath.select1(
          "string(/*[local-name(.)='SemillaModel']/*[local-name(.)='valor'])",
          doc
        ) ?? ''
      ).trim();
      const fecha = String(
        xpath.select1(
          "string(/*[local-name(.)='SemillaModel']/*[local-name(.)='fecha'])",
          doc
        ) ?? ''
      ).trim();
      const signatureValue = String(
        xpath.select1("string(//*[local-name(.)='SignatureValue'])", doc) ?? ''
      ).trim();

      if (!valor || !signatureValue) {
        throw new Error('Required XML elements not found');
      }

      const validation = validateXMLCertificate(signedXml, { silent: true });
      if (!validation.isValid || !validation.cert) {
        throw new Error(
          `Invalid signature: ${validation.error ?? 'unknown error'}`
        );
      }
      if (validation.isExpired && !options.allowExpiredCertificate) {
        throw new Error(
          `Signing certificate is not valid now (valid from ${validation.cert.validFrom} to ${validation.cert.validTo})`
        );
      }

      if (options.maxSeedAgeMs !== undefined) {
        const issuedAt = Date.parse(fecha);
        if (Number.isNaN(issuedAt)) {
          throw new Error('Seed fecha is missing or invalid');
        }
        if (Date.now() - issuedAt > options.maxSeedAgeMs) {
          throw new Error('Seed has expired');
        }
      }

      if (
        options.trustCertificate &&
        !(await options.trustCertificate(validation.cert))
      ) {
        throw new Error('Signing certificate is not trusted');
      }

      if (
        options.isSeedIssued &&
        !(await options.isSeedIssued({ valor, fecha }))
      ) {
        throw new Error(
          'Seed was not issued by this receiver or was already used'
        );
      }

      if (!this.cert.key) {
        throw new Error('Certificate key is not defined');
      }

      return jwt.sign(
        { valor, timestamp: new Date().toISOString() },
        this.cert.key,
        { algorithm: 'RS256', expiresIn: options.expiresIn ?? '1h' }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Verification failed: ${message}`);
    }
  }

  /**
   * Valida el token de acceso. Lanza un error si el token es inválido, fue
   * alterado o venció (jsonwebtoken revisa `exp`); `isExpired` se mantiene por compatibilidad.
   */
  public async verifyToken(
    token: string
  ): Promise<{ decoded: DecodedToken; isExpired: boolean }> {
    try {
      if (!this.cert.publicKey) {
        throw new Error('Public key is not defined');
      }
      const decoded = jwt.verify(token, this.cert.publicKey, {
        algorithms: ['RS256'],
      }) as DecodedToken;

      const currentTime = Math.floor(Date.now() / 1000);
      const isExpired = decoded.exp ? decoded.exp < currentTime : true;

      return { decoded, isExpired };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Token verification failed: ${message}`);
    }
  }
}

export default CustomAuthentication;
