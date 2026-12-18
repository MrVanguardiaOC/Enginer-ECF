"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLegacyAuthToken = exports.setAuthToken = exports.restClient = exports.dgiiHttpsAgent = exports.DEFAULT_TIMEOUT_MS = exports.BaseUrl = exports.ENVIRONMENT = void 0;
const axios_1 = __importStar(require("axios"));
const https_1 = __importDefault(require("https"));
const DgiiApiError_1 = require("./DgiiApiError");
var ENVIRONMENT;
(function (ENVIRONMENT) {
    /** Pre-certificación. */
    ENVIRONMENT["DEV"] = "TesteCF";
    /** Certificación. */
    ENVIRONMENT["CERT"] = "CerteCF";
    /** Producción. */
    ENVIRONMENT["PROD"] = "eCF";
})(ENVIRONMENT || (exports.ENVIRONMENT = ENVIRONMENT = {}));
var BaseUrl;
(function (BaseUrl) {
    BaseUrl["ECF"] = "https://ecf.dgii.gov.do";
    BaseUrl["CF"] = "https://fc.dgii.gov.do";
    BaseUrl["STATUS"] = "https://statusecf.dgii.gov.do";
})(BaseUrl || (exports.BaseUrl = BaseUrl = {}));
/** Tiempo máximo de una petición antes de cancelarla, en ms. */
exports.DEFAULT_TIMEOUT_MS = 30_000;
/**
 * Un solo agente keep-alive para todas las peticiones: el saludo TLS con la
 * DGII se paga una vez por socket y no una vez por llamada.
 */
exports.dgiiHttpsAgent = new https_1.default.Agent({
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
exports.restClient = axios_1.default.create({
    baseURL: BaseUrl.ECF,
    timeout: exports.DEFAULT_TIMEOUT_MS,
    httpsAgent: exports.dgiiHttpsAgent,
});
exports.restClient.interceptors.response.use((response) => response, (error) => {
    if ((0, axios_1.isAxiosError)(error) && error.response?.status === 401) {
        // A veces la DGII explica en el cuerpo por qué rechazó las credenciales;
        // se conserva esa explicación en vez de cambiarla por un mensaje genérico.
        throw (0, DgiiApiError_1.toDgiiApiError)(error, {
            fallbackMessage: 'ERROR 401: Unauthorized, please check your credentials',
        });
    }
    throw error;
});
let legacyAuthToken;
/**
 * @deprecated Pasa el token a `new ECF(cert, env, token)` o llama
 * `ecf.authenticate()`. Se mantiene por compatibilidad: el token lo usa
 * cualquier `RestApi` que no tenga un token propio para la DGII.
 */
const setAuthToken = (token) => {
    legacyAuthToken = token || undefined;
};
exports.setAuthToken = setAuthToken;
/** Token guardado con el obsoleto `setAuthToken`, si lo hay. */
const getLegacyAuthToken = () => legacyAuthToken;
exports.getLegacyAuthToken = getLegacyAuthToken;
exports.default = exports.restClient;
//# sourceMappingURL=restClient.js.map