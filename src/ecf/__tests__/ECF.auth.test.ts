import path from 'path';
import AxiosMockAdapter from 'axios-mock-adapter';
import { ENVIRONMENT, restClient } from '../../networking';
import P12Reader from '../../P12Reader';
import ECF, { TrackStatusTimeoutError } from '..';

const SEED = '/TesteCF/Autenticacion/api/Autenticacion/Semilla';
const VALIDATE = '/TesteCF/autenticacion/api/Autenticacion/ValidarSemilla';
const TRACK = '/TesteCF/consultaresultado/api/Consultas/Estado';
const SEED_XML =
  '<?xml version="1.0" encoding="utf-8"?><SemillaModel xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><valor>abc</valor><fecha>2026-12-17T10:00:00</fecha></SemillaModel>';

const cert = new P12Reader('pass123').getKeyFromFile(
  path.resolve(__dirname, '../../__tests__/sample/SAMPLE_CERT.p12')
);
const fast = { retries: 2, baseDelayMs: 1, maxDelayMs: 5 };
const inOneHour = () => new Date(Date.now() + 3600_000).toISOString();

describe('ECF authentication and polling (mocked, no DGII)', () => {
  const mock = new AxiosMockAdapter(restClient, { delayResponse: 5 });
  let tokenCount = 0;

  beforeEach(() => {
    tokenCount = 0;
    mock.onGet(SEED).reply(200, SEED_XML);
    mock.onPost(VALIDATE).reply(() => {
      tokenCount += 1;
      return [
        200,
        { token: `tok-${tokenCount}`, expira: inOneHour(), expedido: '' },
      ];
    });
  });
  afterEach(() => mock.reset());
  afterAll(() => mock.restore());

  it('caches the token and shares one request between concurrent callers', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, { retry: fast });
    const [a, b] = await Promise.all([ecf.authenticate(), ecf.authenticate()]);
    expect(a?.token).toBe('tok-1');
    expect(b?.token).toBe('tok-1');
    await ecf.authenticate();
    expect(tokenCount).toBe(1);
    await ecf.authenticate(undefined, { force: true });
    expect(tokenCount).toBe(2);
  });

  it('sends the signed seed as multipart with Content-Length', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, { retry: fast });
    await ecf.authenticate();
    const post = mock.history.post[0];
    expect(Number(post.headers?.['Content-Length'])).toBeGreaterThan(0);
    expect(post.headers?.['Content-Type']).toMatch(/multipart\/form-data/);
  });

  it('authenticates by itself before the first call that needs a token', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, { retry: fast });
    mock
      .onGet(TRACK)
      .reply((config) => [
        200,
        { codigo: 1, estado: 'Aceptado', auth: config.headers?.Authorization },
      ]);
    const res = (await ecf.statusTrackId('t')) as unknown as { auth: string };
    expect(res.auth).toBe('Bearer tok-1');
  });

  it('renews an expired token once when DGII answers 401', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, { retry: fast });
    await ecf.authenticate();
    mock
      .onGet(TRACK)
      .reply((config) =>
        config.headers?.Authorization === 'Bearer tok-2'
          ? [200, { codigo: 1, estado: 'Aceptado' }]
          : [401, {}]
      );
    await expect(ecf.statusTrackId('t')).resolves.toMatchObject({ codigo: 1 });
    expect(tokenCount).toBe(2);
  });

  it('does not use or renew tokens when autoAuthenticate is false', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, {
      retry: fast,
      autoAuthenticate: false,
      accessToken: 'mine',
    });
    mock.onGet(TRACK).reply(401, {});
    await expect(ecf.statusTrackId('t')).rejects.toMatchObject({ status: 401 });
    expect(tokenCount).toBe(0);
  });

  it('waitForTrackStatus polls until DGII stops processing', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, {
      retry: fast,
      accessToken: 'x',
    });
    mock
      .onGet(TRACK)
      .replyOnce(200, { codigo: 3, estado: 'En Proceso' })
      .onGet(TRACK)
      .replyOnce(200, { codigo: 0, estado: 'No encontrado' })
      .onGet(TRACK)
      .reply(200, { codigo: 1, estado: 'Aceptado' });
    await expect(
      ecf.waitForTrackStatus('t', { intervalMs: 5, timeoutMs: 2000 })
    ).resolves.toMatchObject({ codigo: 1 });
  });

  it('waitForTrackStatus gives up with the last answer', async () => {
    const ecf = new ECF(cert, ENVIRONMENT.DEV, {
      retry: fast,
      accessToken: 'x',
    });
    mock.onGet(TRACK).reply(200, { codigo: 3, estado: 'En Proceso' });
    const err = await ecf
      .waitForTrackStatus('t', { intervalMs: 5, timeoutMs: 30 })
      .catch((e) => e);
    expect(err).toBeInstanceOf(TrackStatusTimeoutError);
    expect(err.lastResponse).toMatchObject({ codigo: 3 });
  });
});
