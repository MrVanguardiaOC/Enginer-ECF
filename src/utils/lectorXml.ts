import * as xpath from 'xpath';
import { DOMParser } from '@xmldom/xmldom';
import { asegurarXmlSinDoctype } from './xmlSeguro';

/**
 * Lector pequeño de XML de la DGII: busca por nombres locales, así no
 * importa si el documento trae prefijos o espacios de nombres.
 */
export interface LectorXml {
  /** Texto del primer nodo de la ruta (relativa a la raíz), sin espacios a los lados. */
  texto(ruta: string, contexto?: Node): string | undefined;
  /** Todos los nodos de la ruta. */
  nodos(ruta: string, contexto?: Node): Node[];
  /** Nombre del elemento raíz, por ejemplo `ECF` o `RFCE`. */
  raiz: string;
}

/** Convierte `Encabezado/IdDoc/eNCF` en una expresión XPath por nombre local. */
const aXPath = (ruta: string): string =>
  ruta
    .split('/')
    .filter(Boolean)
    .map((parte) => `*[local-name(.)='${parte.replace(/'/g, '')}']`)
    .join('/');

/**
 * Crea un lector para un XML de la DGII.
 *
 * @throws Error si el XML trae DOCTYPE o ENTITY, o no tiene elemento raíz
 */
export const crearLectorXml = (xml: string): LectorXml => {
  asegurarXmlSinDoctype(xml);
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const raiz = doc.documentElement;
  if (!raiz) {
    throw new Error('XML inválido: no tiene elemento raíz');
  }
  const seleccionar = (ruta: string, contexto?: Node): Node[] => {
    const expresion = ruta ? `./${aXPath(ruta)}` : '.';
    const resultado = xpath.select(expresion, (contexto ?? raiz) as Node);
    return Array.isArray(resultado) ? (resultado as Node[]) : [];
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
