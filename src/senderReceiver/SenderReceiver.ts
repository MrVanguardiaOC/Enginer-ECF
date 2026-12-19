import { DOMParser } from '@xmldom/xmldom';
import { js2xml } from 'xml-js';
import { getCurrentFormattedDateTime } from '../utils/getCurrentFormattedDateTime';
import busboy from 'busboy';
import { asegurarXmlSinDoctype, tieneDoctype } from '../utils/xmlSeguro';

//https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Formatos%20XML/Formato%20Acuse%20de%20Recibo%20v%201.0.pdf
export enum NoReceivedCode {
  'Error de especificación' = '1',
  'Error de Firma Digital' = '2',
  'Envío duplicado' = '3',
  'RNC Comprador no corresponde' = '4',
}

export enum ReceivedStatus {
  'e-CF Recibido' = '0',
  'e-CF No Recibido' = '1',
}

/**
 * Tipos que no se reciben de otro contribuyente: "Tipo de comprobantes 32,
 * 41, 43, 45, 46 y 47 no aplican para ser enviados a otro contribuyente"
 * (Descripción Técnica de Facturación Electrónica v1.6, Recepción e-CF).
 *
 * El 45 (gubernamental) está en revisión: en octubre de 2023 la DGII
 * respondió en su centro de ayuda que "la secuencia Gubernamental (45), si
 * aplica para ser enviado al contribuyente" y que el documento se estaba
 * revisando. Para recibirlo, pasa `{ recibirGubernamental: true }` a
 * `getECFDataFromXML`.
 */
export const excludedEncfType = ['32', '41', '43', '45', '46', '47'];
export const validEncfType = ['31', '33', '34', '44'];

/** Opciones de `getECFDataFromXML`. */
export interface OpcionesAcuseRecibo {
  /** Recibir también el e-CF gubernamental (45). Por defecto `false`. */
  recibirGubernamental?: boolean;
}

/** XML más grande que acepta `parseMultipart` si no se indica otro límite (10 MB). */
export const MAX_MULTIPART_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Transforma, valida y responde en la comunicación emisor-receptor
 */
export class SenderReceiver {
  /**
   * @deprecated Este método es obsoleto y se quitará en una versión futura.
   * Usa `parseMultipart` y `newParseBody`.
   * @param xmlString Cuerpo recibido
   * @returns El documento XML
   */
  parseBody = (xmlString: string) => {
    try {
      const startIdx = xmlString.indexOf('<?xml');
      const endIdx = xmlString.lastIndexOf('</ECF>') + '</ECF>'.length;

      // Saca el contenido XML
      const result = xmlString.substring(startIdx, endIdx);
      asegurarXmlSinDoctype(result);

      const parser = new DOMParser();

      // Lee el texto XML
      return parser.parseFromString(result, 'text/xml');
    } catch (err) {
      // Antes se hacía JSON.stringify(err), que convierte un Error en "{}" y
      // borraba el motivo real.
      throw err instanceof Error ? err : new Error(String(err));
    }
  };

  /**
   * Lee un cuerpo multipart/form-data y saca el XML
   * Cuando se sube un archivo, su contenido llega como multipart
   * @param body Cuerpo recibido (texto o Buffer)
   * @param contentType Encabezado Content-Type, con su boundary
   * @returns El XML recibido
   */
  parseMultipart = (
    body: string | Buffer,
    contentType: string,
    isBased64Encoded = false,
    options: { maxFileBytes?: number } = {}
  ): Promise<{ filename: string; xmlContent: string }> => {
    const maxFileBytes = options.maxFileBytes ?? MAX_MULTIPART_FILE_BYTES;
    return new Promise((resolve, reject) => {
      if (!body || body.length === 0) {
        reject(new Error('Event body is null'));
        return;
      }

      let bb: busboy.Busboy;
      try {
        bb = busboy({
          headers: { 'content-type': contentType },
          // Un envío de e-CF trae un solo archivo y casi ningún campo: se limita
          // todo lo demás para que un cuerpo malicioso no consuma memoria.
          limits: {
            files: 1,
            fileSize: maxFileBytes,
            fields: 10,
            fieldSize: 64 * 1024,
            parts: 12,
          },
        });
      } catch (error) {
        reject(
          new Error(
            `Invalid multipart content-type: ${(error as Error).message}`
          )
        );
        return;
      }

      const chunks: Buffer[] = [];
      let filename = '';
      let truncated = false;

      bb.on('file', (_fieldname, file, fileInfo) => {
        filename = fileInfo.filename ?? '';
        file.on('data', (data: Buffer) => chunks.push(data));
        file.on('limit', () => {
          truncated = true;
        });
      });

      bb.on('close', () => {
        if (truncated) {
          reject(
            new Error(`Uploaded file is larger than ${maxFileBytes} bytes`)
          );
          return;
        }
        // Se juntan los bytes antes de decodificar, para que los caracteres UTF-8 de
        // varios bytes partidos entre trozos (ñ, á, é...) no se dañen.
        const xmlContent = Buffer.concat(chunks).toString('utf8');
        if (!filename || !xmlContent) {
          reject(new Error('Incomplete form data'));
        } else if (tieneDoctype(xmlContent)) {
          reject(
            new Error(
              'XML rechazado: trae una declaración DOCTYPE o ENTITY, que ningún documento de la DGII usa'
            )
          );
        } else {
          resolve({ filename, xmlContent });
        }
      });

      bb.on('error', (error) => reject(error));

      try {
        const raw = Buffer.isBuffer(body)
          ? body
          : isBased64Encoded
            ? Buffer.from(body, 'base64')
            : Buffer.from(body);
        bb.end(raw);
      } catch {
        reject(new Error('Failed to parse event body'));
      }
    });
  };
  /**
   * Lee la respuesta XML como DOM
   * @param xmlString Texto XML
   * @returns El documento XML
   */
  simpleXMLParseBody = (xmlString: string): Document => {
    asegurarXmlSinDoctype(xmlString);
    try {
      const parser = new DOMParser();

      return parser.parseFromString(xmlString, 'text/xml');
    } catch (err) {
      // Antes se hacía JSON.stringify(err), que convierte un Error en "{}" y
      // borraba el motivo real.
      throw err instanceof Error ? err : new Error(String(err));
    }
  };
  /**
   * Arma la respuesta XML del endpoint del receptor (acuse de recibo ARECF),
   * según el Formato Acuse de Recibo v1.0 de la DGII:
   *
   * - `RNCComprador` es el RNC de quien emite el acuse, o sea, el receptor.
   * - `CodigoMotivoNoRecibido` va solo cuando el estado es 1 (no recibido), y
   *   en ese caso es obligatorio.
   *
   * @param xml e-CF recibido
   * @param receptorRNC RNC del receptor
   * @param status Estado del acuse
   * @param code Código del motivo, si no se recibió
   * @param opciones `recibirGubernamental` para aceptar el tipo 45
   * @returns El acuse en XML, SIN firmar
   * @throws Error si el estado es "no recibido" y no hay código de motivo
   */
  getECFDataFromXML = (
    xml: string | Document,
    receptorRNC: string,
    status: ReceivedStatus,
    code?: NoReceivedCode,
    opciones: OpcionesAcuseRecibo = {}
  ) => {
    if (typeof xml === 'string') asegurarXmlSinDoctype(xml);
    const xmlDoc =
      typeof xml === 'string'
        ? new DOMParser().parseFromString(xml, 'text/xml')
        : xml;

    const valueOf = (tag: string): string | undefined =>
      xmlDoc.getElementsByTagName(tag)[0]?.textContent?.trim() || undefined;

    const eNCF = valueOf('eNCF');
    const TipoeCF = valueOf('TipoeCF');
    const RNCEmisor = valueOf('RNCEmisor');
    const RNCComprador = valueOf('RNCComprador');

    if (!eNCF || !TipoeCF || !RNCEmisor) {
      throw new Error(
        'Invalid e-CF: eNCF, TipoeCF and RNCEmisor are required to build the ARECF'
      );
    }

    if (
      TipoeCF &&
      excludedEncfType.includes(TipoeCF) &&
      !(opciones.recibirGubernamental && TipoeCF === '45')
    ) {
      code = NoReceivedCode['Error de especificación']; // Documento no válido
      status = ReceivedStatus['e-CF No Recibido'];
    }
    if (receptorRNC !== RNCComprador) {
      code = NoReceivedCode['RNC Comprador no corresponde']; // Documento no válido
      status = ReceivedStatus['e-CF No Recibido'];
    }
    if (status === ReceivedStatus['e-CF Recibido']) {
      // El motivo solo aplica cuando no se recibe
      code = undefined;
    } else if (!code) {
      throw new Error(
        'Un acuse "e-CF No Recibido" necesita el código del motivo (1 al 4)'
      );
    }
    const data = {};
    Object.assign(data, {
      _declaration: { _attributes: { version: '1.0', encoding: 'utf-8' } },
    });

    const response = {
      ARECF: {
        DetalleAcusedeRecibo: {
          Version: '1.0',
          RNCEmisor,
          // Quien emite el acuse: el receptor (Formato ARECF, campo 3)
          RNCComprador: receptorRNC,
          eNCF,
          Estado: status,
          CodigoMotivoNoRecibido: code,
          FechaHoraAcuseRecibo: getCurrentFormattedDateTime(),
        },
      },
    };

    if (
      response.ARECF.DetalleAcusedeRecibo.CodigoMotivoNoRecibido === undefined
    ) {
      delete response.ARECF.DetalleAcusedeRecibo.CodigoMotivoNoRecibido;
    }
    Object.assign(data, response);
    const options = { compact: true, ignoreComment: true, spaces: 4 };
    return js2xml(data, options);
  };
}
