/**
 * Defensas para XML que llega de afuera (de otro emisor, de un comprador o de
 * un archivo del usuario).
 *
 * Los lectores que usa el motor (@xmldom/xmldom y sax, por xml-js) no buscan
 * entidades externas ni expanden entidades propias, así que hoy no hay XXE ni
 * "billion laughs". Aun así, un e-CF, un acuse o una aprobación comercial nunca
 * traen `<!DOCTYPE>`: rechazarlo de entrada cierra la puerta si algún día se
 * cambia de lector, y evita que esos lectores llenen la consola de errores.
 */

/** `true` si el texto trae una declaración `<!DOCTYPE` o `<!ENTITY`. */
export const tieneDoctype = (xml: string): boolean =>
  /<!\s*(DOCTYPE|ENTITY)/i.test(xml);

/** Lanza un error si el XML trae `<!DOCTYPE>` o `<!ENTITY>`. */
export const asegurarXmlSinDoctype = (xml: string): void => {
  if (tieneDoctype(xml)) {
    throw new Error(
      'XML rechazado: trae una declaración DOCTYPE o ENTITY, que ningún documento de la DGII usa'
    );
  }
};
