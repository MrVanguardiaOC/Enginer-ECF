<div align="center">

# 🧾 Motor DGII e-CF

**Facturación electrónica de la DGII (República Dominicana) para Node.js, sin vueltas.**

Lee tu certificado `.p12`, firma los XML, se autentica con la semilla, envía e-CF y RFCE,
consulta su estado y te avisa de los errores **antes** de gastar un e-NCF.
Trae factura impresa en PDF con QR, cola de envíos que no duplica e-CF y una DGII simulada para probar.

[![CI](https://github.com/MrVanguardiaOC/Enginer-ECF/actions/workflows/ci.yml/badge.svg)](https://github.com/MrVanguardiaOC/Enginer-ECF/actions/workflows/ci.yml)
[![Versión](https://img.shields.io/badge/versi%C3%B3n-2.2.0-0a7cff)](#-novedades)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=node.js&logoColor=white)](#-instalaci%C3%B3n)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Pruebas](https://img.shields.io/badge/pruebas-289%20pasan-brightgreen)](#-pruebas)
[![Auditoría](https://img.shields.io/badge/pnpm%20audit%20--prod-0%20vulnerabilidades-brightgreen)](./SECURITY.md)
[![Seguridad](https://img.shields.io/badge/seguridad-ver%20SECURITY.md-blueviolet)](./SECURITY.md)

</div>

---

## 📚 Índice

- [Qué hace](#-qué-hace)
- [Instalación](#-instalación)
- [Uso rápido](#-uso-rápido)
- [Validar antes de enviar](#-validar-antes-de-enviar)
- [Receptor: acuse y aprobación comercial](#-receptor-acuse-y-aprobación-comercial)
- [Factura impresa en PDF con QR](#️-factura-impresa-en-pdf-con-qr)
- [Cola de envíos sin duplicados](#-cola-de-envíos-sin-duplicados)
- [DGII simulada para tus pruebas](#-dgii-simulada-para-tus-pruebas)
- [Referencia de la API](#-referencia-de-la-api)
- [Errores y reintentos](#-errores-y-reintentos)
- [Ambientes](#-ambientes)
- [Pruebas](#-pruebas)
- [Integración continua (GitHub Actions)](#-integración-continua-github-actions)
- [Novedades](#-novedades)
- [Seguridad](#-seguridad)
- [Créditos y licencia](#-créditos-y-licencia)

---

## ✨ Qué hace

| | |
|---|---|
| 🔐 **Certificado** | Lee `.p12` / `.pfx` y elige siempre el certificado de la llave privada, no el de la entidad certificadora. |
| ✍️ **Firma** | XMLDSig RSA-SHA256 idéntica byte por byte a la versión 1.11.0 que la DGII ya acepta. |
| 🎟️ **Autenticación** | Semilla, firma y token automáticos; token guardado por instancia y por destino, renovado antes de vencer. |
| 📤 **Envíos** | e-CF, resumen RFCE, aprobación comercial y anulación de rangos, con reintentos seguros. |
| 🔎 **Consultas** | TrackId, estado, directorio de receptores, resúmenes y estatus de los servicios. |
| ✅ **Validación previa** | RNC, cédula, e-NCF, montos, fechas, notas de crédito y firma, sin llamar a la DGII. |
| 🤝 **Emisor-receptor** | Semilla propia, verificación de firma, token JWT, acuse de recibo (ARECF) y aprobación comercial (ACECF). |
| 🖨️ **Factura impresa** | PDF en carta, A4 o rollo de 80 mm, con el QR de consulta, código de seguridad y fecha de firma. |
| 📬 **Cola de envíos** | Reintentos con espera creciente, idempotencia por e-NCF y consulta a la DGII antes de reenviar. |
| 🧪 **DGII simulada** | Servidor local que imita autenticación, recepción, consultas, rechazos y caídas. |

---

## 📦 Instalación

Requiere **Node 20 o más nuevo** y **pnpm**.

```bash
corepack enable                 # una vez: activa la versión de pnpm fijada en package.json
pnpm install --frozen-lockfile
pnpm build                      # genera dist/
```

Para usarlo en otro proyecto, instálalo directo desde GitHub (no está en npm):

```bash
pnpm add github:MrVanguardiaOC/Enginer-ECF#v2.2.0
```

Se importa como `dgii-ecf`. El repositorio trae `dist/` ya compilado, así pnpm
lo instala sin correr scripts de compilación. Cambia `#v2.2.0` por la versión
que quieras; cada versión es una etiqueta del repositorio.

> El proyecto usa pnpm con `pnpm-lock.yaml`. Los scripts de instalación de las
> dependencias están apagados (`pnpm-workspace.yaml`); ninguno hace falta.

---

## 🚀 Uso rápido

```ts
import ECF, {
  P12Reader,
  Signature,
  ENVIRONMENT,
  validarECFAntesDeEnviar,
} from 'dgii-ecf';

// 1. Certificado (la contraseña sale de una variable de entorno, nunca del código)
const certs = new P12Reader(process.env.CERT_PASSWORD!).getKeyFromFile('/ruta/segura/cert.p12');

// 2. Cliente
const ecf = new ECF(certs, ENVIRONMENT.DEV, {
  timeoutMs: 30_000,       // opcional
  retry: { retries: 2 },   // opcional, o false para apagar los reintentos
  logger: console,         // opcional: la librería no escribe en consola por su cuenta
});

// 3. Firmar
const firmado = new Signature(certs.key!, certs.cert!).signXml(xml, 'ECF');

// 4. Revisar antes de gastar el e-NCF
const revision = validarECFAntesDeEnviar(firmado, { requiereFirma: true });
if (!revision.valido) {
  throw new Error(revision.errores.map((e) => `${e.campo}: ${e.mensaje}`).join('\n'));
}

// 5. Enviar y esperar el resultado
const { trackId } = await ecf.sendElectronicDocument(firmado, revision.nombreArchivo!);
const resultado = await ecf.waitForTrackStatus(trackId, { timeoutMs: 60_000 });
console.log(resultado.estado); // Aceptado, Rechazado, Aceptado Condicional...
```

No hace falta llamar `authenticate()` antes de cada envío: `ECF` se autentica
solo, guarda el token y lo renueva antes de que venza.

### Factura de consumo menor de RD$250,000 (RFCE)

```ts
import { convertECF32ToRFCE } from 'dgii-ecf';

// revision.destino === 'RFCE'
const { xml: rfce, securityCode } = convertECF32ToRFCE(e32Firmado);
const rfceFirmado = new Signature(certs.key!, certs.cert!).signXml(rfce, 'RFCE');
await ecf.sendSummary(rfceFirmado, revision.nombreArchivo!);
```

### ¿Se envió o no? (antes de reenviar)

```ts
const estado = await ecf.checkDocumentStatus({
  rncEmisor: '101850043',
  encf: 'E310000000001',
  montoTotal: '1180.00',
});
```

Si un envío se cortó por tiempo, **no lo reenvíes a ciegas**: la DGII pudo
haberlo recibido y el reenvío sale rechazado por e-NCF duplicado.

---

## ✅ Validar antes de enviar

Todo esto corre en tu máquina, sin conexión a la DGII:

```ts
import {
  validarRNCoCedula,
  desglosarENCF,
  construirENCF,
  nombreArchivoECF,
  validarECFAntesDeEnviar,
} from 'dgii-ecf';

validarRNCoCedula('101-85004-3');
// { numero: '101850043', tipo: 'RNC', formatoValido: true, digitoValido: true }

construirENCF(31, 1);           // 'E310000000001'
desglosarENCF('E320000000123'); // { tipo: 32, nombreTipo: 'Factura de Consumo Electrónica', secuencia: 123, ... }
nombreArchivoECF('101850043', 'E310000000001'); // '101850043E310000000001.xml'
```

`validarECFAntesDeEnviar(xml, opciones)` devuelve
`{ valido, errores, advertencias, destino, nombreArchivo }`.

| Revisa | Gravedad |
|---|---|
| XML bien formado, raíz `<ECF>`, sin `<!DOCTYPE>` | ❌ error |
| `TipoeCF`, `eNCF`, `RNCEmisor`, `FechaEmision`, `MontoTotal` presentes | ❌ error |
| e-NCF de 13 caracteres y del mismo tipo que `TipoeCF` | ❌ error |
| RNC y cédula de 9 u 11 dígitos | ❌ error |
| Fecha real `DD-MM-AAAA`; monto numérico y no negativo; al menos un ítem | ❌ error |
| Tipo 31 con RNC del comprador | ❌ error |
| Tipo 32 de RD$250,000 o más con identificación del comprador | ❌ error |
| Notas 33 y 34 con comprobante y fecha modificados | ❌ error |
| Nota de crédito 34: `IndicadorNotaCredito` 1 si pasan de 30 días, 0 si no | ❌ error |
| Firma presente (con `requiereFirma: true`) | ❌ error |
| Dígito verificador del RNC o la cédula | ⚠️ advertencia |
| Fecha de emisión en el futuro (hora de RD) | ⚠️ advertencia |
| Tipo 32 de RD$250,000 o más sin razón social | ⚠️ advertencia |
| Nota de crédito de más de 30 días: ya no rebaja el ITBIS | ⚠️ advertencia |

> El dígito verificador es solo advertencia porque hay RNC antiguos válidos que
> no lo cumplen. Estas validaciones **no reemplazan** el XSD ni las reglas de la
> DGII: atrapan antes los errores más comunes.

### Tipos de e-CF

| Tipo | Nombre | Tipo | Nombre |
|:---:|---|:---:|---|
| 31 | Crédito Fiscal | 43 | Gastos Menores |
| 32 | Consumo | 44 | Regímenes Especiales |
| 33 | Nota de Débito | 45 | Gubernamental |
| 34 | Nota de Crédito | 46 | Exportaciones |
| 41 | Compras | 47 | Pagos al Exterior |

---

## 🤝 Receptor: acuse y aprobación comercial

Si recibes e-CF de otros emisores:

```ts
import {
  SenderReceiver,
  ReceivedStatus,
  CustomAuthentication,
  validateXMLCertificate,
  crearAprobacionComercial,
  EstadoAprobacionComercial,
} from 'dgii-ecf';

// Autenticación propia del receptor
const auth = new CustomAuthentication(certs);
const semilla = auth.generateSeed(); // XML que entregas; guarda su <valor> para validarlo después
const token = await auth.verifySignedSeed(semillaFirmada, {
  isSeedIssued: ({ valor }) => semillasPendientes.delete(valor), // una sola vez
  maxSeedAgeMs: 5 * 60_000,
  trustCertificate: (cert) => /* revisa el emisor del certificado */ true,
});

// Acuse de recibo (ARECF): se responde en el momento
const sr = new SenderReceiver();
const { xmlContent } = await sr.parseMultipart(body, contentType);
const firma = validateXMLCertificate(xmlContent, { silent: true });
const arecf = sr.getECFDataFromXML(
  xmlContent,
  MI_RNC,
  firma.isValid ? ReceivedStatus['e-CF Recibido'] : ReceivedStatus['e-CF No Recibido'],
);
const arecfFirmado = new Signature(certs.key!, certs.cert!).signXml(arecf, 'ARECF');

// Aprobación comercial (ACECF): se arma, se firma y se envía a la DGII
const acecf = crearAprobacionComercial({
  rncEmisor: '101850043',
  encf: 'E310000000001',
  fechaEmision: '01-12-2026',
  montoTotal: '1180.00',
  rncComprador: MI_RNC,
  estado: EstadoAprobacionComercial.RECHAZADO,
  motivoRechazo: 'Mercancía no recibida', // obligatorio al rechazar
});
const acecfFirmado = new Signature(certs.key!, certs.cert!).signXml(acecf, 'ACECF');
await ecf.sendCommercialApproval(acecfFirmado, nombreArchivo);
```

---

## 🖨️ Factura impresa en PDF con QR

La representación impresa sale del e-CF **firmado** (el código de seguridad y la
fecha de firma vienen de la firma):

```ts
import { readFile, writeFile } from 'fs/promises';
import { generarRepresentacionImpresa, ENVIRONMENT } from 'dgii-ecf';

const pdf = await generarRepresentacionImpresa(xmlFirmado, {
  ambiente: ENVIRONMENT.PROD, // decide la ruta del QR (TesteCF, CerteCF o eCF)
  formato: 'carta',           // 'carta' | 'a4' | 'rollo80'
  logo: await readFile('logo.png'),
});
await writeFile('E310000000001.pdf', pdf);
```

| Qué lleva | Detalle |
|---|---|
| 🧾 Encabezado | Emisor, RNC, tipo de e-CF, e-NCF, fecha de emisión y vencimiento de la secuencia (no se imprime en 32 y 34). |
| 👤 Comprador | Razón social y RNC o cédula, cuando el e-CF los trae. |
| 📋 Detalle | Cantidad, descripción, unidad, precio, ITBIS (18 %, 16 %, 0 %, exento), descuento, recargo y valor. |
| ➕ Totales | Gravado por tasa, exento, ITBIS, ISC y demás impuestos, total, moneda extranjera si aplica. |
| 🔳 QR | Abajo a la izquierda, 28 mm con su margen blanco, con el código de seguridad y la fecha de firma debajo. |
| 📄 Varias páginas | Encabezado, QR y código en cada página, totales en la última y "Página X de Y". |
| 🧻 Rollo de 80 mm | Por defecto para las facturas de consumo (32) menores de RD$250,000. |

Funciones sueltas: `extraerDatosImpresion(xml)` saca los datos y `urlCodigoQR(datos, ambiente)`
arma el enlace del QR (`ConsultaTimbre`, o `ConsultaTimbreFC` para el consumo menor de RD$250,000).

> [!WARNING]
> **Sin confirmar contra la documentación oficial.** El sitio de la DGII no se pudo abrir
> desde aquí, así que el formato se armó con lo que citan guías de terceros del
> Informe Técnico de la representación impresa. Revísalo con el informe vigente antes de producción:
> - Mayúsculas y orden de los parámetros del QR, y que el monto lleve 2 decimales.
>   Las funciones viejas `generateEcfQRCodeURL` y `generateFcQRCodeURL` se dejaron como estaban.
> - El formato de la fecha de firma en el QR: se usó `dd-MM-yyyy HH:mm:ss`
>   (una guía lo escribe `dd-MMyyyy`, que parece un error).
> - El texto de la leyenda de envío diferido y de contingencia.
> - Municipio y provincia salen como códigos, no como nombres.
> - Cuándo se permite el rollo de 80 mm.

---

## 📬 Cola de envíos sin duplicados

`ColaEnvios` guarda tus e-CF firmados y los envía con reintentos, sin mandar
nunca dos veces el mismo e-NCF:

```ts
import { ColaEnvios, AlmacenArchivo, Signature } from 'dgii-ecf';

const cola = new ColaEnvios(ecf, {
  almacen: new AlmacenArchivo('./datos-privados/cola-ecf.json'),
  firmante: new Signature(key, cert), // firma los resúmenes RFCE
  maxIntentos: 8,
  alCambiarEstado: (item, antes) => console.log(item.encf, antes, '→', item.estado),
});

await cola.encolar(xmlFirmado, { datos: { facturaId: 123 } });
cola.iniciar();          // una pasada cada 2 segundos
// ...
await cola.detener();
```

| Garantía | Cómo |
|---|---|
| 🔑 **Un e-NCF, un envío** | La llave es RNC emisor + e-NCF. El mismo XML devuelve el mismo item; otro XML con ese e-NCF lanza `ENCFDuplicadoError`. |
| 🕵️ **Respuesta perdida** | Si un envío se corta o el proceso se cae a mitad, antes de reenviar se pregunta a la DGII con `checkDocumentStatus`. |
| 🔁 **Reintentos** | Espera que se duplica (5 s, 10 s, 20 s… hasta 10 min). Al pasar `maxIntentos` queda `fallido` y `reintentar()` le da otra tanda. |
| ⛔ **Rechazos** | Un 4xx de la DGII o un rechazo en la validación queda `rechazado` con sus mensajes; no se insiste. |
| 🧾 **RFCE** | Un e-CF 32 menor de RD$250,000 se resume, se firma una sola vez y va a recepción FC. |
| 🗄️ **Almacén** | `AlmacenMemoria` (pruebas), `AlmacenArchivo` (JSON con escritura atómica) o tu base de datos con la interfaz `AlmacenCola`. |

Estados: `pendiente` → `enviando` → `esperandoResultado` → `aceptado` / `aceptadoCondicional` / `rechazado`, o `fallido`.

> [!TIP]
> Con varios procesos o servidores, implementa `AlmacenCola` sobre tu base de
> datos: `id` como llave única y `version` para no pisar cambios de otro proceso.
> `AlmacenArchivo` es para un solo proceso.

---

## 🧪 DGII simulada para tus pruebas

`SimuladorDGII` levanta en tu máquina (`127.0.0.1`) un servidor que responde
como la DGII, para probar tu sistema sin gastar e-NCF ni depender del ambiente de pruebas:

```ts
import axios from 'axios';
import { SimuladorDGII, ECF, ENVIRONMENT } from 'dgii-ecf';

const dgii = new SimuladorDGII({ consultasEnProceso: 1 });
await dgii.iniciar();
const ecf = new ECF(cert, ENVIRONMENT.DEV, {
  urlsBase: dgii.urlsBase,
  httpClient: axios.create(),
});

dgii.programarFalla({ tipo: 'perderRespuesta', ruta: 'recepcion/' });
// ... prueba tu sistema ...
console.log(dgii.documentos, dgii.envios('E310000000001'));
await dgii.detener();
```

| Imita | Detalle |
|---|---|
| 🎟️ Autenticación | Semilla de un solo uso, firma verificada, token que vence. |
| 📤 Recepción | e-CF (con trackId), RFCE, aprobación comercial y anulación. Revisa firma, nombre del archivo y `validarECFAntesDeEnviar`. |
| 🔎 Consultas | Resultado por trackId (primero `En Proceso`), ConsultaTrackIds y ConsultaEstado. |
| ⛔ Rechazos | e-NCF repetido, firma alterada, archivo mal nombrado, consumo chico mandado a recepción, o tu propia regla con `decidir`. |
| 💥 Fallas | `caida` (503), `error500`, `lenta`, `cortarConexion`, `perderRespuesta` y `tokenVencido`. |

> [!NOTE]
> Los textos y códigos de rechazo del simulador son inventados; la forma de las
> respuestas sigue la de la DGII. Es solo para pruebas: no lo expongas a internet.

`urlsBase` también sirve para pasar por un proxy propio. Fuera de `localhost`
exige `https://`.

---

## 📖 Referencia de la API

### `ECF`

| Método | Qué hace |
|---|---|
| `authenticate(buyerHost?)` | Pide semilla, la firma y devuelve el token (se hace solo). |
| `getToken(buyerHost?)` / `clearToken(buyerHost?)` | Lee o borra el token guardado. |
| `sendElectronicDocument(xml, archivo, buyerHost?)` | Envía un e-CF a la DGII o a un comprador. |
| `sendSummary(xml, archivo)` | Envía un resumen RFCE. |
| `statusTrackId(trackId)` | Estado de un envío. |
| `waitForTrackStatus(trackId, { timeoutMs })` | Espera hasta que la DGII termine de procesar. |
| `inquiryStatus(...)` | Consulta de estado (ConsultaEstado). |
| `trackStatuses(rncEmisor, encf)` | Todos los trackId de un e-NCF. |
| `checkDocumentStatus(params)` | Dice si un e-CF o RFCE ya llegó, antes de reenviar. |
| `getCustomerDirectory(rnc)` | Directorio de receptores electrónicos. |
| `getSummaryInvoiceInquiry(...)` | Consulta de un resumen RFCE. |
| `sendCommercialApproval(xml, archivo)` | Envía una aprobación comercial. |
| `voidENCF(xml, archivo)` | Anula rangos de e-NCF sin usar. |

### Utilidades

| Función | Qué hace |
|---|---|
| `P12Reader` | Lee el certificado y la llave (`getKeyFromFile`, `getKeyFromStringBase64`). |
| `Signature` | Firma XML (`signXml(xml, 'ECF' \| 'RFCE' \| 'ARECF' \| 'ACECF' \| 'ANECF' \| 'SemillaModel')`). |
| `validateXMLCertificate` | Verifica la firma de un XML recibido. |
| `convertECF32ToRFCE` | Convierte un e-CF 32 firmado en su resumen RFCE. |
| `generateEcfQRCodeURL` / `generateFcQRCodeURL` | URL del código QR de la representación impresa. |
| `getCodeSixDigitfromSignature` | Código de seguridad de 6 caracteres. |
| `limitEcfFieldLengths` | Recorta los campos de texto que pasan del largo permitido. |
| `tieneDoctype` / `asegurarXmlSinDoctype` | Detecta o rechaza XML con `<!DOCTYPE>`. |
| `validarRNCoCedula`, `desglosarENCF`, `construirENCF`, `nombreArchivoECF` | Identificadores y e-NCF. |
| `validarECFAntesDeEnviar` | Revisión completa antes de enviar. |
| `crearAprobacionComercial` | Arma una aprobación comercial (ACECF). |
| `generarRepresentacionImpresa` | PDF de la factura con su QR. |
| `extraerDatosImpresion` / `urlCodigoQR` | Datos para imprimir y enlace del QR. |
| `ColaEnvios`, `AlmacenMemoria`, `AlmacenArchivo` | Cola de envíos con reintentos. |
| `SimuladorDGII` | DGII falsa para pruebas. |

---

## 🧯 Errores y reintentos

Todo error de la DGII llega como `DgiiApiError`, con el mensaje real de la DGII:

```ts
import { DgiiApiError } from 'dgii-ecf';

try {
  await ecf.sendElectronicDocument(firmado, archivo);
} catch (e) {
  if (e instanceof DgiiApiError) {
    console.error(e.status, e.message, e.mensajes); // JSON.stringify(e) también funciona
  }
}
```

- **Consultas (GET):** se reintentan ante cortes, tiempo agotado, 429, 502, 503 y 504.
- **Envíos:** solo si la petición nunca salió (DNS, conexión rechazada) o con 429.
  Tras un tiempo agotado no se reenvía; usa `checkDocumentStatus`.
- **401:** se renueva el token una vez y se repite la llamada.
- El token **nunca** queda dentro del error, ni en `error.cause`.

---

## 🌐 Ambientes

| Constante | Ambiente | Ruta |
|---|---|---|
| `ENVIRONMENT.DEV` | Pre-certificación | `TesteCF` |
| `ENVIRONMENT.CERT` | Certificación | `CerteCF` |
| `ENVIRONMENT.PROD` | Producción | `eCF` |

---

## 🧪 Pruebas

```bash
pnpm test        # 289 pruebas, sin conexión a la DGII
pnpm typecheck
pnpm lint
pnpm build
```

Las pruebas no pueden abrir conexiones a la DGII (`jest-setup.js` lo bloquea).
Las de integración contra el ambiente de pruebas real solo corren con
certificado (`CERTIFICATE_NAME` y `CERTIFICATE_TEST_PASSWORD` en `.env`, ver
`.env.example`) y `pnpm test:integration`.

---

## 🔄 Integración continua (GitHub Actions)

`.github/workflows/ci.yml` corre en cada push a `main`, en cada pull request y
cada lunes:

- **pruebas:** instala con `pnpm install --frozen-lockfile` y corre typecheck,
  lint, pruebas y build en Node 20, 22 y 24, y revisa que el `dist/` subido
  sea igual al que se compila.
- **seguridad:** `pnpm audit` de las dependencias.
- **Dependabot** (`.github/dependabot.yml`) propone cada semana dependencias y
  acciones al día.

No usa secretos, no publica nada y solo pide permiso de lectura. Las pruebas que
necesitan tu `.p12` real se saltan solas.

> [!TIP]
> La etiqueta de arriba apunta a `MrVanguardiaOC/Enginer-ECF`. Si el
> repositorio cambia de nombre, cambia ese nombre en las dos URLs de la
> etiqueta **CI** al principio de este README, en `package.json` y en el
> comando de instalación.

---

## 🆕 Novedades

### 2.2.0
- **Factura impresa:** `generarRepresentacionImpresa` saca el PDF en carta, A4
  o rollo de 80 mm, con el QR de consulta, código de seguridad, fecha de firma
  y varias páginas.
- **Cola de envíos:** `ColaEnvios` con reintentos, idempotencia por e-NCF,
  consulta antes de reenviar y almacén intercambiable.
- **DGII simulada:** `SimuladorDGII` para probar envíos, rechazos y caídas sin
  la DGII.
- **Red:** opción `urlsBase` para apuntar a otra dirección (exige `https://`
  fuera de `localhost`).
- **CI:** GitHub Actions en Node 20, 22 y 24, auditoría semanal y Dependabot.
- **Instalación desde GitHub:** `pnpm add github:MrVanguardiaOC/Enginer-ECF#v2.2.0`,
  con `dist/` compilado dentro del repositorio y el CI revisando que esté al día.
- Dependencias nuevas: `pdfkit` y `qrcode`.

### 2.1.0
- **Seguridad:** el token de la DGII ya no queda en `error.cause`; la
  verificación de firmas rechaza documentos con varias firmas o con una firma
  que no cubre todo el documento; se rechaza XML con `<!DOCTYPE>`; límites de
  campos en `parseMultipart`; `.gitignore` que bloquea certificados y `.env`.
- **Validaciones:** notas de débito y crédito (comprobante modificado, regla de
  los 30 días del `IndicadorNotaCredito`), `crearAprobacionComercial`.
- **Correcciones:** fecha fija en la aprobación comercial, CSV con BOM, motivo
  de rechazo perdido, códigos de estado 3 y 4, medianoche como `24`,
  `editXmlValue`, avisos en consola, errores confusos en RFCE, mensajes de error
  del receptor que salían como `{}`, token impreso en una prueba.
- Todos los comentarios del código en español.

### 2.0.0
- Reescritura completa sobre la API de la 1.11.0: token por instancia, red con
  tiempo límite y reintentos seguros, `DgiiApiError`, `waitForTrackStatus`,
  `checkDocumentStatus`, verificación real de la semilla firmada, `P12Reader`
  que elige el certificado correcto y dependencias al día.
- Migración: `authenticate()` ya no fija un token global (use `ecf.api` o
  `new RestApi(env, token)`); los envíos no se repiten tras un tiempo agotado;
  `verifySignedSeed` rechaza firmas inválidas y certificados vencidos.

---

## 🛡️ Seguridad

Lee [SECURITY.md](./SECURITY.md): cómo guardar el certificado, qué protege el
motor, qué te toca a ti y cómo reportar un problema.

---

## 🙌 Créditos y licencia

Basado en [dgii-ecf](https://github.com/victors1681/dgii-ecf) 1.11.0 de
**Victor Santos**, con licencia MIT. Reescritura 2.x por **Elvis Manuel
Domínguez (MrVanguardia)**.

Licencia [MIT](./LICENSE).
