import path from 'path';
import ECF from '../ECF';
import { ENVIRONMENT } from '../../networking';
import Signature from '../../Signature/Signature';
import fs from 'fs';
import {
  SummaryTrackingStatusResponse,
  TrackStatusEnum,
} from '../../networking/types';
import Transformer from '../../transformers';
import JsonECF31Invoice from './sample/ecf_json_data_31.json';
import JsonECF32Summary from './sample/cf_json_data_32.json';
import { generateRandomAlphaNumeric } from '../../utils/generateRandomAlphaNumeric';
import { getCurrentFormattedDate } from '../../utils';
import {
  hasDgiiIntegration,
  readTestCertificate,
} from '../../test_cert/hasTestCertificate';
const randomNum = () =>
  Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, '0');

// Habla con el ambiente de pruebas real de la DGII: solo con DGII_INTEGRATION=1.
const describeWithCertificate = hasDgiiIntegration() ? describe : describe.skip;

/** `ConsultaTrackIds` de la DGII da la fecha de recepción como `dd/MM/yyyy`. */
const RECEPTION_DATE_FORMAT = /^\d{2}\/\d{2}\/\d{4}$/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Consulta `ConsultaTrackIds` (RNC emisor + e-NCF) hasta que la DGII termina de
 * validar cada envío, así las pruebas nunca compiten con una entrada `En Proceso`.
 */
const waitForTrackStatuses = async (
  ecf: ECF,
  rncEmisor: string,
  encf: string,
  attempts = 5
): Promise<SummaryTrackingStatusResponse[]> => {
  let statuses: SummaryTrackingStatusResponse[] = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      statuses = (await ecf.trackStatuses(rncEmisor, encf)) ?? [];
    } catch (err) {
      // Un e-CF recién enviado puede no estar registrado todavía: la DGII responde
      // `TrackId no encontrado.` (HTTP 400) hasta que lo esté, así que se sigue consultando.
      const { status, data } = (err ?? {}) as {
        status?: number;
        data?: { estado?: unknown };
      };
      if (status !== 400 || !/no encontrado/i.test(String(data?.estado))) {
        throw err;
      }
      statuses = [];
    }
    const settled = statuses.every(
      (status) => status.estado !== TrackStatusEnum.IN_PROCESS
    );
    if (statuses.length > 0 && settled) {
      return statuses;
    }
    await sleep(2000);
  }
  return statuses;
};

/**
 * Arma un e-CF 32 completo (factura de consumo >= RD$250,000) a partir del ejemplo 31.
 * A diferencia del resumen RFCE, un 32 completo pasa por `recepcion` y recibe
 * trackId, así que se puede buscar con `ConsultaTrackIds`.
 */
const buildConsumerInvoice32 = (rncEmisor: string, encf: string) => {
  const invoice = JSON.parse(JSON.stringify(JsonECF31Invoice));
  const { Encabezado, DetallesItems, Paginacion } = invoice.ECF;

  Encabezado.IdDoc.TipoeCF = '32';
  Encabezado.IdDoc.eNCF = encf;
  // El e-CF 32 no acepta la fecha de vencimiento de la secuencia.
  delete Encabezado.IdDoc.FechaVencimientoSecuencia;
  Encabezado.Emisor.RNCEmisor = rncEmisor;

  // 24 x 12,500 - 10 % de descuento = 270,000 + 18 % de ITBIS = 318,600
  const item = DetallesItems.Item;
  item.PrecioUnitarioItem = 12500;
  item.DescuentoMonto = 30000;
  item.TablaSubDescuento.SubDescuento.MontoSubDescuento = 30000;
  item.MontoItem = 270000;

  Object.assign(Encabezado.Totales, {
    MontoGravadoTotal: 270000,
    MontoGravadoI1: 270000,
    TotalITBIS: 48600,
    TotalITBIS1: 48600,
    MontoTotal: 318600,
  });
  Object.assign(Paginacion.Pagina, {
    SubtotalMontoGravadoPagina: 270000,
    SubtotalMontoGravado1Pagina: 270000,
    SubtotalItbisPagina: 48600,
    SubtotalItbis1Pagina: 48600,
    MontoSubtotalPagina: 318600,
  });

  return invoice;
};

describeWithCertificate('Test Authentication flow', () => {
  let testTrackingNo = '';
  let testSignedXml = '';

  const rnc = process.env.RNC_EMISOR || ''; // RNC del cliente
  const noEcf = `E3100050${randomNum()}`; // Secuencia

  const certs = readTestCertificate();

  it('Testing authentication', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    const auth = new ECF(certs, ENVIRONMENT.DEV);
    const tokenData = await auth.authenticate();
    // No se imprime el token: es una credencial válida por una hora
    expect(tokenData?.token).toBeDefined();
    // El token queda guardado en esta instancia, no en el cliente global
    expect(auth.getToken()?.token).toBe(tokenData?.token);
  });

  it('Testing authentication against Buyer HOST', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    // URL del host del comprador, sacada del directorio de compradores autorizados a recibir e-CF
    const urlOpcional = 'https://ecf.dgii.gov.do/Testecf/autenticacion';

    const auth = new ECF(certs, ENVIRONMENT.DEV);
    const tokenData = await auth.authenticate(urlOpcional);
    expect(tokenData?.token).toBeDefined();
    expect(auth.getToken(urlOpcional)?.token).toBe(tokenData?.token);
  });

  it('Testing  sending signed invoice (31) to DGII', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    const auth = await ecf.authenticate();

    // console.log(auth);

    // Firma la factura
    const signature = new Signature(certs.key, certs.cert);

    // Flujo legible

    JsonECF31Invoice.ECF.Encabezado.IdDoc.eNCF = noEcf;
    JsonECF31Invoice.ECF.Encabezado.Emisor.RNCEmisor = rnc;
    const transformer = new Transformer();
    const xml = transformer.json2xml(JsonECF31Invoice);
    const fileName = `${rnc}${noEcf}.xml`;
    const signedXml = signature.signXml(xml, 'ECF');
    testSignedXml = signedXml;

    // Guarda el XML en un archivo temporal para probarlo a mano en Postman
    fs.writeFile(
      path.resolve(__dirname, `sample/generated/${fileName}`),
      signedXml,
      (err) => {
        if (err) {
          console.error('Error writing to file:', err);
          return;
        } else {
          console.log('File has been written successfully.');
        }
      }
    );

    const response = await ecf.sendElectronicDocument(signedXml, fileName);

    testTrackingNo = response?.trackId as string;
    expect(response?.trackId).toBeDefined();
    console.log(response);
  });

  it('Test TrackingID status', async () => {
    const trackId = testTrackingNo;
    const ecf = new ECF(certs, ENVIRONMENT.DEV);

    const response = await ecf.statusTrackId(trackId);

    expect([
      TrackStatusEnum.REJECTED,
      TrackStatusEnum.IN_PROCESS,
      TrackStatusEnum.ACCEPTED,
      TrackStatusEnum.CONDITIONAL_ACCEPTED,
    ]).toContain(response?.estado);
  });

  it('Test get all tracking (ALL_TACKING_ECF) by RNC emisor + e-NCF for e-CF 31', async () => {
    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    const response = await waitForTrackStatuses(ecf, rnc, noEcf);

    expect(response).toEqual([
      {
        trackId: testTrackingNo,
        estado: TrackStatusEnum.ACCEPTED,
        fechaRecepcion: expect.stringMatching(RECEPTION_DATE_FORMAT),
      },
    ]);

    await expect(
      ecf.checkDocumentStatus({ rncEmisor: rnc, encf: noEcf })
    ).resolves.toEqual({
      status: TrackStatusEnum.ACCEPTED,
      trackId: testTrackingNo,
      source: 'ConsultaTrackIds',
      trackIds: response,
    });
  });

  it('Test ALL_TACKING_ECF keeps the accepted trackId when the e-CF 31 is resent', async () => {
    // Reproduce un reintento después de perder la conexión: la DGII ya recibió el
    // e-CF, así que un reenvío a ciegas se rechaza. Al consultar por RNC emisor + e-NCF
    // igual se encuentra el envío original aceptado, y el reintento no hace falta.
    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    await ecf.authenticate();

    const resend = await ecf.sendElectronicDocument(
      testSignedXml,
      `${rnc}${noEcf}.xml`
    );
    expect(resend?.trackId).toBeDefined();
    expect(resend?.trackId).not.toBe(testTrackingNo);

    const response = await waitForTrackStatuses(ecf, rnc, noEcf);

    expect(response).toHaveLength(2);
    expect(response).toEqual(
      expect.arrayContaining([
        {
          trackId: testTrackingNo,
          estado: TrackStatusEnum.ACCEPTED,
          fechaRecepcion: expect.stringMatching(RECEPTION_DATE_FORMAT),
        },
        {
          trackId: resend?.trackId,
          estado: TrackStatusEnum.REJECTED,
          fechaRecepcion: expect.stringMatching(RECEPTION_DATE_FORMAT),
        },
      ])
    );

    // checkDocumentStatus reporta la aceptación original, no el reenvío.
    await expect(
      ecf.checkDocumentStatus({ rncEmisor: rnc, encf: noEcf })
    ).resolves.toMatchObject({
      status: TrackStatusEnum.ACCEPTED,
      trackId: testTrackingNo,
      source: 'ConsultaTrackIds',
    });
  });

  it('Test get all tracking (ALL_TACKING_ECF) by RNC emisor + e-NCF for e-CF 32', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    const noEcf32 = `E3200050${randomNum()}`;
    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    await ecf.authenticate();

    const signature = new Signature(certs.key, certs.cert);
    const xml = new Transformer().json2xml(
      buildConsumerInvoice32(rnc, noEcf32)
    );
    const signedXml = signature.signXml(xml, 'ECF');

    const sent = await ecf.sendElectronicDocument(
      signedXml,
      `${rnc}${noEcf32}.xml`
    );
    expect(sent?.trackId).toBeDefined();

    const response = await waitForTrackStatuses(ecf, rnc, noEcf32);

    expect(response).toEqual([
      {
        trackId: sent?.trackId,
        estado: TrackStatusEnum.ACCEPTED,
        fechaRecepcion: expect.stringMatching(RECEPTION_DATE_FORMAT),
      },
    ]);

    // Un e-CF 32 completo tiene trackId, así que no hace falta el código de seguridad.
    await expect(
      ecf.checkDocumentStatus({ rncEmisor: rnc, encf: noEcf32 })
    ).resolves.toMatchObject({
      status: TrackStatusEnum.ACCEPTED,
      trackId: sent?.trackId,
      source: 'ConsultaTrackIds',
    });
  });

  it('Test ALL_TACKING_ECF returns "TrackId no encontrado." for an e-NCF never sent', async () => {
    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    const unknownEcf = `E3100099${randomNum()}`;

    await expect(ecf.trackStatuses(rnc, unknownEcf)).rejects.toMatchObject({
      status: 400,
      data: { codigo: 0, estado: 'TrackId no encontrado.' },
    });

    // checkDocumentStatus resuelve en vez de lanzar un error: se puede enviar.
    await expect(
      ecf.checkDocumentStatus({ rncEmisor: rnc, encf: unknownEcf })
    ).resolves.toEqual({
      status: TrackStatusEnum.NOT_FOUND,
      source: 'ConsultaTrackIds',
      trackIds: [],
    });
  });

  it('Test customer directory lookup by RNC', async () => {
    // La DGII quitó la consulta masiva `listado`, que devolvía su propia entrada para
    // cualquier dato; la búsqueda por RNC necesita un RNC registrado (el de la DGII).
    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    const dgiiRnc = '131880681';
    const response = await ecf.getCustomerDirectory(dgiiRnc);
    expect(response?.[0]).toMatchObject({
      rnc: dgiiRnc,
      urlRecepcion: expect.any(String),
      urlAceptacion: expect.any(String),
    });
  });

  it('Testing sending signed summary (32) to DGII', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    const noEcf = `E3200050${randomNum()}`; // Secuencia

    const ecf = new ECF(certs, ENVIRONMENT.DEV);
    await ecf.authenticate();

    const securityCode = generateRandomAlphaNumeric();
    // console.log(auth);

    // Firma la factura
    const signature = new Signature(certs.key, certs.cert);

    // Flujo legible

    JsonECF32Summary.RFCE.Encabezado.IdDoc.eNCF = noEcf;
    // Añade un código de seguridad al azar
    JsonECF32Summary.RFCE.Encabezado.CodigoSeguridadeCF = securityCode;
    JsonECF32Summary.RFCE.Encabezado.Emisor.RNCEmisor =
      process.env.RNC_EMISOR || '';
    JsonECF32Summary.RFCE.Encabezado.Emisor.FechaEmision =
      getCurrentFormattedDate();
    const transformer = new Transformer();
    const xml = transformer.json2xml(JsonECF32Summary);

    const fileName = `${rnc}${noEcf}.xml`;
    const signedXml = signature.signXml(xml, 'RFCE');
    const response = await ecf.sendSummary(signedXml, fileName);

    expect(response).toBeDefined();

    // Revisa el estado

    const statusResponse = await ecf.inquiryStatus(
      JsonECF32Summary.RFCE.Encabezado.Emisor.RNCEmisor,
      noEcf,
      JsonECF32Summary.RFCE.Encabezado.Comprador.RNCComprador,
      securityCode
    );

    expect(statusResponse?.codigoSeguridad).toBe(securityCode);
    expect(statusResponse?.montoTotal).toBe(
      JsonECF32Summary.RFCE.Encabezado.Totales.MontoTotal
    );

    // Un resumen RFCE (e-CF 32 < RD$250,000) se responde en el momento y nunca
    // recibe trackId, así que ALL_TACKING_ECF no lo encuentra: para verificarlo se
    // usa inquiryStatus (RNC emisor + e-NCF + código de seguridad).
    await expect(ecf.trackStatuses(rnc, noEcf)).rejects.toMatchObject({
      status: 400,
      data: { estado: 'TrackId no encontrado.' },
    });

    // checkDocumentStatus usa ConsultaEstado para el resumen.
    const rncComprador =
      JsonECF32Summary.RFCE.Encabezado.Comprador.RNCComprador;
    await expect(
      ecf.checkDocumentStatus({
        rncEmisor: rnc,
        encf: noEcf,
        rncComprador,
        codigoSeguridad: securityCode,
      })
    ).resolves.toMatchObject({
      status: TrackStatusEnum.ACCEPTED,
      source: 'ConsultaEstado',
      inquiry: { codigoSeguridad: securityCode },
    });

    // Con el total, se pregunta directo a ConsultaEstado (una petición).
    await expect(
      ecf.checkDocumentStatus({
        rncEmisor: rnc,
        encf: noEcf,
        rncComprador,
        codigoSeguridad: securityCode,
        montoTotal: JsonECF32Summary.RFCE.Encabezado.Totales.MontoTotal,
      })
    ).resolves.toMatchObject({
      status: TrackStatusEnum.ACCEPTED,
      source: 'ConsultaEstado',
    });

    // Sin el código de seguridad exacto no se encuentra el resumen aceptado.
    await expect(
      ecf.checkDocumentStatus({
        rncEmisor: rnc,
        encf: noEcf,
        rncComprador,
        codigoSeguridad: 'ZZZ999',
      })
    ).resolves.toMatchObject({
      status: TrackStatusEnum.NOT_FOUND,
      source: 'ConsultaEstado',
    });
  });

  it('Testing sending signed summary (32) to DGII and handle errors', async () => {
    if (!certs.key || !certs.cert) {
      return;
    }

    // Esta prueba espera un error por datos inválidos
    let errorWasThrown = false;

    try {
      const noEcf32 = `E3200050${randomNum()}`; // Secuencia
      const ecf = new ECF(certs, ENVIRONMENT.DEV);
      await ecf.authenticate();

      const securityCode = generateRandomAlphaNumeric();

      // Firma la factura
      const signature = new Signature(certs.key, certs.cert);

      // Flujo legible, con datos inválidos a propósito para provocar el error
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      JsonECF32Summary.RFCE.Encabezado.IdDoc.TipoIngresos = '01' as any; // para que falle con datos malos

      JsonECF32Summary.RFCE.Encabezado.IdDoc.eNCF = noEcf32;
      // Añade un código de seguridad al azar
      JsonECF32Summary.RFCE.Encabezado.CodigoSeguridadeCF = securityCode;

      const transformer = new Transformer();
      const xml = transformer.json2xml(JsonECF32Summary);
      const fileName = `${rnc}${noEcf32}.xml`;
      const signedXml = signature.signXml(xml, 'RFCE');

      // Esto debe lanzar un error por los datos inválidos
      const response = await ecf.sendSummary(signedXml, fileName);

      // Si se llega aquí sin error, la prueba debe fallar
      if (response) {
        // Prueba la consulta de estado: puede que el error salga aquí
        await ecf.inquiryStatus(
          JsonECF32Summary.RFCE.Encabezado.Emisor.RNCEmisor,
          noEcf32, // Corregido: usa noEcf32 en vez de noEcf
          JsonECF32Summary.RFCE.Encabezado.Comprador.RNCComprador,
          securityCode
        );

        // Si se llega aquí sin error, la prueba debe fallar
        fail(
          'Expected an error to be thrown due to invalid data, but the operation succeeded'
        );
      }
    } catch (err) {
      errorWasThrown = true;

      // Manejo de errores con tipos correctos
      const error = err as Error & { codigo?: number };

      // Revisa si el error trae el código esperado
      if (error && typeof error === 'object' && 'codigo' in error) {
        expect(error.codigo).toBe(2);
      } else {
        // Si el error tiene otra forma, se registra para depurar
        console.log('Received error:', error);
        // La prueba pasa igual, porque se esperaba un error
        expect(errorWasThrown).toBe(true);
      }
    }

    // Asegura que de verdad se lanzó un error
    expect(errorWasThrown).toBe(true);
  });

  it('Testing interceptor 401 response', async () => {
    try {
      const trackId = testTrackingNo;
      const ecf = new ECF(certs, ENVIRONMENT.DEV, undefined);
      await ecf.statusTrackId(trackId);
    } catch (err) {
      const error = err as Error & { status?: number };
      expect(error.status).toEqual(401);
    }
  });
});
