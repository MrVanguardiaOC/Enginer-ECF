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
Object.defineProperty(exports, "__esModule", { value: true });
exports.crearLectorXml = void 0;
const xpath = __importStar(require("xpath"));
const xmldom_1 = require("@xmldom/xmldom");
const xmlSeguro_1 = require("./xmlSeguro");
/** Convierte `Encabezado/IdDoc/eNCF` en una expresión XPath por nombre local. */
const aXPath = (ruta) => ruta
    .split('/')
    .filter(Boolean)
    .map((parte) => `*[local-name(.)='${parte.replace(/'/g, '')}']`)
    .join('/');
/**
 * Crea un lector para un XML de la DGII.
 *
 * @throws Error si el XML trae DOCTYPE o ENTITY, o no tiene elemento raíz
 */
const crearLectorXml = (xml) => {
    (0, xmlSeguro_1.asegurarXmlSinDoctype)(xml);
    const doc = new xmldom_1.DOMParser().parseFromString(xml, 'text/xml');
    const raiz = doc.documentElement;
    if (!raiz) {
        throw new Error('XML inválido: no tiene elemento raíz');
    }
    const seleccionar = (ruta, contexto) => {
        const expresion = ruta ? `./${aXPath(ruta)}` : '.';
        const resultado = xpath.select(expresion, (contexto ?? raiz));
        return Array.isArray(resultado) ? resultado : [];
    };
    return {
        raiz: raiz.localName ?? raiz.nodeName,
        nodos: seleccionar,
        texto(ruta, contexto) {
            const nodo = seleccionar(ruta, contexto)[0];
            const valor = nodo?.textContent?.trim();
            return valor ? valor : undefined;
        },
    };
};
exports.crearLectorXml = crearLectorXml;
//# sourceMappingURL=lectorXml.js.map