import https from 'https';
export declare enum ENVIRONMENT {
    /** Pre-certificación. */
    DEV = "TesteCF",
    /** Certificación. */
    CERT = "CerteCF",
    /** Producción. */
    PROD = "eCF"
}
export declare enum BaseUrl {
    ECF = "https://ecf.dgii.gov.do",//Crédito fiscal
    CF = "https://fc.dgii.gov.do",//Factura de consumo < 250K
    STATUS = "https://statusecf.dgii.gov.do"
}
/** Tiempo máximo de una petición antes de cancelarla, en ms. */
export declare const DEFAULT_TIMEOUT_MS = 30000;
/**
 * Un solo agente keep-alive para todas las peticiones: el saludo TLS con la
 * DGII se paga una vez por socket y no una vez por llamada.
 */
export declare const dgiiHttpsAgent: https.Agent;
/**
 * Instancia de axios compartida por todos los `RestApi`.
 *
 * Ya no guarda credenciales propias: cada `RestApi` manda su propio token en
 * cada petición, así dos instancias de `ECF` (dos empresas, o la DGII y un
 * comprador) nunca se pisan la sesión.
 */
export declare const restClient: import("axios").AxiosInstance;
/**
 * @deprecated Pasa el token a `new ECF(cert, env, token)` o llama
 * `ecf.authenticate()`. Se mantiene por compatibilidad: el token lo usa
 * cualquier `RestApi` que no tenga un token propio para la DGII.
 */
export declare const setAuthToken: (token: string) => void;
/** Token guardado con el obsoleto `setAuthToken`, si lo hay. */
export declare const getLegacyAuthToken: () => string | undefined;
export default restClient;
