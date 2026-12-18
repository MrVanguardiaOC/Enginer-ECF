import axios, { isAxiosError } from 'axios';
import https from 'https';
import { toDgiiApiError } from './DgiiApiError';

export enum ENVIRONMENT {
  /** Pre-certificación. */
  DEV = 'TesteCF',
  /** Certificación. */
  CERT = 'CerteCF',
  /** Producción. */
  PROD = 'eCF',
}

export enum BaseUrl {
  ECF = 'https://ecf.dgii.gov.do', //Crédito fiscal
  CF = 'https://fc.dgii.gov.do', //Factura de consumo < 250K
  STATUS = 'https://statusecf.dgii.gov.do', // servicio de estatus
}

/** Tiempo máximo de una petición antes de cancelarla, en ms. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Un solo agente keep-alive para todas las peticiones: el saludo TLS con la
 * DGII se paga una vez por socket y no una vez por llamada.
 */
export const dgiiHttpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 32,
  minVersion: 'TLSv1.2',
  maxVersion: 'TLSv1.3',
  ciphers: [
    'ECDHE-ECDSA-AES128-GCM-SHA256',
    'ECDHE-RSA-AES128-GCM-SHA256',
    'ECDHE-ECDSA-AES256-GCM-SHA384',
    'ECDHE-RSA-AES256-GCM-SHA384',
    'DHE-RSA-AES128-GCM-SHA256',
    'DHE-RSA-AES256-GCM-SHA384',
  ].join(':'),
  honorCipherOrder: true,
});

/**
 * Instancia de axios compartida por todos los `RestApi`.
 *
 * Ya no guarda credenciales propias: cada `RestApi` manda su propio token en
 * cada petición, así dos instancias de `ECF` (dos empresas, o la DGII y un
 * comprador) nunca se pisan la sesión.
 */
export const restClient = axios.create({
  baseURL: BaseUrl.ECF,
  timeout: DEFAULT_TIMEOUT_MS,
  httpsAgent: dgiiHttpsAgent,
});

restClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (isAxiosError(error) && error.response?.status === 401) {
      // A veces la DGII explica en el cuerpo por qué rechazó las credenciales;
      // se conserva esa explicación en vez de cambiarla por un mensaje genérico.
      throw toDgiiApiError(error, {
        fallbackMessage:
          'ERROR 401: Unauthorized, please check your credentials',
      });
    }
    throw error;
  }
);

let legacyAuthToken: string | undefined;

/**
 * @deprecated Pasa el token a `new ECF(cert, env, token)` o llama
 * `ecf.authenticate()`. Se mantiene por compatibilidad: el token lo usa
 * cualquier `RestApi` que no tenga un token propio para la DGII.
 */
export const setAuthToken = (token: string) => {
  legacyAuthToken = token || undefined;
};

/** Token guardado con el obsoleto `setAuthToken`, si lo hay. */
export const getLegacyAuthToken = (): string | undefined => legacyAuthToken;

export default restClient;
