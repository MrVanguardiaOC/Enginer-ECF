import AxiosMockAdapter from 'axios-mock-adapter';
import FormData from 'form-data';
import { ENVIRONMENT, restClient, setAuthToken } from '../restClient';
import RestApi, { buildXmlMultipart } from '../RestApi';
import { StatusOperation } from '../types';

const fast = { retries: 2, baseDelayMs: 1, maxDelayMs: 5 };
const SEND = '/TesteCF/recepcion/api/FacturasElectronicas';
const TRACK = '/TesteCF/consultaresultado/api/Consultas/Estado';
const BUYER = 'https://comprador.example.com';

describe('RestApi (rewrite)', () => {
  const mock = new AxiosMockAdapter(restClient);

  afterEach(() => {
    mock.reset();
    setAuthToken('');
  });
  afterAll(() => mock.restore());

  it('keeps the DGII token and each buyer token apart', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, { retry: fast });
    api.setAccessToken('dgii-token');
    api.setAccessToken('buyer-token', `${BUYER}/`);

    const seen: string[] = [];
    mock.onPost(/.*/).reply((config) => {
      seen.push(`${config.url} ${config.headers?.Authorization}`);
      return [200, { trackId: 't-1' }];
    });

    await api.sendElectronicDocumentApi('<ECF/>', '1E31.xml');
    await api.sendElectronicDocumentApi('<ECF/>', '1E31.xml', BUYER);

    expect(seen).toEqual([
      `${SEND} Bearer dgii-token`,
      '/fe/recepcion/api/ecf Bearer buyer-token',
    ]);
  });

  it('never sends the DGII token to a buyer that has no token yet', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, { accessToken: 'dgii-token' });
    let header: unknown = 'not called';
    mock.onPost(/.*/).reply((config) => {
      header = config.headers?.Authorization;
      return [200, {}];
    });
    await api.sendElectronicDocumentApi('<ECF/>', '1E31.xml', BUYER);
    expect(header).toBeUndefined();
  });

  it('does not resend a document after a timeout (DGII may have it)', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, { retry: fast });
    mock.onPost(SEND).timeout();
    await expect(
      api.sendElectronicDocumentApi('<ECF/>', '1E31.xml')
    ).rejects.toMatchObject({ code: 'ECONNABORTED' });
    expect(mock.history.post).toHaveLength(1);
  });

  it('retries a status query on 503', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, { retry: fast });
    mock
      .onGet(TRACK)
      .replyOnce(503)
      .onGet(TRACK)
      .reply(200, { codigo: 1, estado: 'Aceptado' });
    await expect(api.statusTrackIdApi('abc')).resolves.toMatchObject({
      codigo: 1,
    });
    expect(mock.history.get).toHaveLength(2);
  });

  it('re-authenticates once on 401 and repeats the request', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, {
      accessToken: 'old',
      retry: fast,
    });
    const handler = jest.fn(async () => {
      api.setAccessToken('new');
      return true;
    });
    api.onUnauthorized(handler);
    mock
      .onGet(TRACK)
      .reply((config) =>
        config.headers?.Authorization === 'Bearer new'
          ? [200, { codigo: 1 }]
          : [401, {}]
      );
    await expect(api.statusTrackIdApi('abc')).resolves.toEqual({ codigo: 1 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives up after one re-authentication when DGII keeps answering 401', async () => {
    const api = new RestApi(ENVIRONMENT.DEV, { accessToken: 'x', retry: fast });
    const handler = jest.fn(async () => true);
    api.onUnauthorized(handler);
    mock.onGet(TRACK).reply(401, {});
    await expect(api.statusTrackIdApi('abc')).rejects.toMatchObject({
      status: 401,
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('calls the status service without environment segment and with Apikey', async () => {
    const api = new RestApi(ENVIRONMENT.CERT, { retry: fast });
    mock.onGet('/api/estatusservicios/verificarestado').reply((config) => [
      200,
      {
        params: config.params,
        auth: config.headers?.Authorization,
        base: config.baseURL,
      },
    ]);
    const res = (await api.dgiiCloudServicesStatusApi(
      StatusOperation.SERVICE_VERIFICATION,
      'secret'
    )) as unknown as { params: unknown; auth: string; base: string };
    expect(res.params).toEqual({ ambiente: 3 });
    expect(res.auth).toBe('Apikey secret');
    expect(res.base).toBe('https://statusecf.dgii.gov.do');
  });

  it('builds a multipart body with an exact Content-Length', () => {
    const xml = '<?xml version="1.0"?><ECF><Nombre>Peña Ñoño</Nombre></ECF>';
    const { data, headers } = buildXmlMultipart(xml, '1E31.xml');
    expect(data).toBeInstanceOf(FormData);
    const body = data.getBuffer();
    expect(headers['Content-Length']).toBe(body.length);
    expect(body.toString('utf8')).toContain('name="xml"; filename="1E31.xml"');
    expect(body.toString('utf8')).toContain('Peña Ñoño');
  });
});
