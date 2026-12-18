// Las pruebas leen CERTIFICATE_NAME / CERTIFICATE_TEST_PASSWORD de un .env local.
require('dotenv').config({ quiet: true });
process.env.CURRENT_ENV = 'test';

// Red de seguridad: salvo con DGII_INTEGRATION=1, ninguna prueba puede abrir una
// conexión a un host de la DGII. Las pruebas unitarias deben simular la red (axios-mock-adapter).
if (process.env.DGII_INTEGRATION !== '1') {
  const https = require('https');
  const http = require('http');
  const guard = (original) =>
    function guarded(...args) {
      const first = args[0];
      const host =
        typeof first === 'string' || first instanceof URL
          ? new URL(String(first)).hostname
          : first && (first.hostname || first.host);
      if (host && /(^|\.)dgii\.gov\.do$/i.test(String(host))) {
        throw new Error(
          `Blocked call to ${host} in tests. Set DGII_INTEGRATION=1 to run integration tests.`
        );
      }
      return original.apply(this, args);
    };
  https.request = guard(https.request);
  http.request = guard(http.request);
}
