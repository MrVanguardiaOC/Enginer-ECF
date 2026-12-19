<div align="center">

# 🛡️ Política de seguridad

[![Auditoría](https://img.shields.io/badge/pnpm%20audit%20--prod-0%20vulnerabilidades-brightgreen)](#-dependencias)
[![TLS](https://img.shields.io/badge/TLS-1.2%20%7C%201.3-0a7cff)](#-lo-que-el-motor-protege)
[![XXE](https://img.shields.io/badge/XXE-bloqueado-brightgreen)](#-lo-que-el-motor-protege)
[![Firmas](https://img.shields.io/badge/firmas-anti%20wrapping-brightgreen)](#-lo-que-el-motor-protege)

</div>

Este motor maneja tu certificado digital, la llave que firma comprobantes a
nombre de tu empresa y los datos fiscales de tus clientes. Aquí está lo que el
motor protege solo, lo que te toca a ti y cómo reportar un problema.

## 📚 Índice

- [Versiones con soporte](#-versiones-con-soporte)
- [Cómo reportar un problema](#-cómo-reportar-un-problema)
- [Lo que el motor protege](#-lo-que-el-motor-protege)
- [Lo que te toca a ti](#-lo-que-te-toca-a-ti)
- [Privacidad de los datos](#-privacidad-de-los-datos)
- [Obligaciones legales](#️-obligaciones-legales)
- [Límites conocidos](#-límites-conocidos)
- [Dependencias](#-dependencias)

---

## 📌 Versiones con soporte

| Versión | Soporte |
|---|:---:|
| 2.7.x | ✅ |
| 2.6.x | ✅ correcciones de seguridad |
| 2.5.x | ⚠️ actualiza a 2.7 |
| 2.4.x | ⚠️ actualiza a 2.7 |
| 2.3.x | ⚠️ actualiza a 2.7 |
| 2.2.x | ⚠️ actualiza a 2.7 |
| 2.1.x | ⚠️ actualiza a 2.7 |
| 2.0.x | ⚠️ actualiza a 2.7 (correcciones de seguridad) |
| 1.x (dgii-ecf original) | ❌ |

---

## 📣 Cómo reportar un problema

- **No** abras un issue público con detalles de una falla de seguridad.
- Escríbele en privado a quien mantiene tu copia del motor, con: versión,
  pasos para reproducirlo y qué impacto tiene.
- **Nunca** mandes tu `.p12`, su contraseña, un token ni comprobantes reales
  con datos de clientes. Usa el certificado de prueba de `src/__tests__/sample`.
- Si tu certificado o su contraseña se filtraron, revócalo de inmediato con tu
  entidad certificadora y pide uno nuevo: con él cualquiera puede firmar
  comprobantes a tu nombre.

---

## 🔒 Lo que el motor protege

| Riesgo | Protección |
|---|---|
| **Token filtrado en registros** | La librería no escribe en consola. El `logger` que pases nunca recibe el token. `DgiiApiError` tapa `Authorization`, `Proxy-Authorization` y `Cookie` y quita el objeto de la petición de `error.cause`, así registrar el error completo no filtra el token. |
| **Token enviado a quien no es** | El token se guarda por instancia y por destino: el de la DGII nunca viaja al servidor de un comprador ni se mezcla entre empresas. |
| **XXE y "billion laughs"** | Los lectores XML no buscan entidades externas ni expanden entidades. Además, todo XML de afuera con `<!DOCTYPE>` o `<!ENTITY>` se rechaza de entrada. |
| **Firma envuelta (signature wrapping)** | `validateXMLCertificate` exige una sola firma, hija directa de la raíz, con una sola referencia que cubre todo el documento (`URI=""`), y lee el certificado de esa misma firma. |
| **Semilla falsa o reutilizada** | `verifySignedSeed` verifica la firma de verdad, rechaza certificados vencidos y acepta `isSeedIssued`, `maxSeedAgeMs` y `trustCertificate`. |
| **Tokens JWT del receptor** | Firmados y verificados solo con `RS256`, con vencimiento. |
| **Cuerpos enormes en el receptor** | `parseMultipart` acepta un archivo de 10 MB como máximo, 10 campos de 64 KB y 12 partes. |
| **Conexión** | HTTPS con TLS 1.2 o 1.3 y cifrados modernos. La verificación del certificado del servidor nunca se apaga. |
| **Envíos duplicados** | Un envío no se repite tras un tiempo agotado; `checkDocumentStatus` dice si ya llegó. |
| **Aleatoriedad** | Semillas y códigos con `crypto`, no con `Math.random`. |
| **Otra dirección para la DGII** | `urlsBase` solo acepta `https://`; `http://` se permite únicamente en `localhost`, para la DGII simulada. |
| **e-CF enviado dos veces** | `ColaEnvios` usa RNC emisor + e-NCF como llave, rechaza otro XML con el mismo e-NCF y consulta a la DGII antes de reenviar algo que pudo haber llegado. |
| **Archivo de la cola a medias** | `AlmacenArchivo` escribe a un temporal y lo renombra, y crea el archivo con permisos `600`. |
| **CI con más permisos de la cuenta** | El flujo de GitHub Actions solo pide lectura, no usa secretos, no deja credenciales en el checkout y no publica nada. |
| **Secretos en el repositorio** | `.gitignore` bloquea `.env`, `.p12`, `.pfx`, `.pem` y `.key` (salvo el certificado público de prueba). |

---

## ✅ Lo que te toca a ti

- [ ] Guarda el `.p12` fuera del repositorio y con permisos de solo lectura
      para el usuario del servicio (`chmod 600`).
- [ ] Pasa la contraseña por una variable de entorno o un gestor de secretos,
      nunca escrita en el código.
- [ ] Usa `ENVIRONMENT.DEV` o `CERT` para probar; `PROD` solo en producción.
- [ ] Como receptor, pasa **siempre** `isSeedIssued` (semilla de un solo uso) y
      `maxSeedAgeMs` a `verifySignedSeed`.
- [ ] Como receptor, usa `trustCertificate` para revisar quién emitió el
      certificado: la firma solo prueba que el XML no cambió, no quién es el
      firmante.
- [ ] Antes de reenviar un documento que falló, llama `checkDocumentStatus`.
- [ ] Si mandas los errores a un servicio externo de registros, recuerda que
      `DgiiApiError.data` trae la respuesta de la DGII (RNC, e-NCF).
- [ ] Actualiza las dependencias y corre `pnpm audit --prod` con frecuencia
      (Dependabot y el CI semanal te avisan).
- [ ] El archivo de `AlmacenArchivo` guarda los e-CF firmados con datos de tus
      clientes: ponlo en una carpeta privada, fuera del repositorio y de la
      carpeta pública de tu servidor, y respáldalo.
- [ ] Usa `SimuladorDGII` solo en pruebas y nunca lo expongas a internet:
      acepta cualquier certificado que firme bien.
- [ ] El PDF impreso lleva datos del cliente: compártelo solo con el comprador.
- [ ] Revisa a diario `revisarPlazosDGII` sobre la cola: un Aceptado
      Condicional tiene 15 días para subsanarse, y un e-CF firmado sin
      conexión tiene 72 horas para llegar a la DGII.
- [ ] Si un proveedor de servicios guarda tu certificado, confirma por
      escrito cómo lo almacena y que puedes firmar con él cuando lo necesites.

---

## 🙈 Privacidad de los datos

- Un e-CF trae datos personales y fiscales: cédulas, nombres, direcciones y
  montos. El motor no los guarda ni los manda a ningún lado fuera de la DGII o
  del comprador que indiques.
- Las pruebas bloquean toda conexión a la DGII (`jest-setup.js`), así nunca se
  envía nada real por accidente.
- Lo que va a tus registros lo decides tú con el `logger`: el motor solo le
  pasa la ruta, el número de intento y el mensaje de error.
- Importar la librería no lee tu `.env`.
- `ColaEnvios` guarda el XML firmado en el almacén que elijas, y en `datos`
  lo que tú le pases: no pongas secretos ahí.
- `SimuladorDGII` corre solo en `127.0.0.1` y su `historial` no guarda tokens
  ni cuerpos.
- `generarRepresentacionImpresa` arma el PDF en memoria; no escribe a disco ni
  llama a internet. El QR solo apunta al sitio de consulta de la DGII.

---

## ⚖️ Obligaciones legales

| Obligación | Norma | Qué hace el motor |
|---|---|---|
| El certificado va en un dispositivo seguro bajo control exclusivo del titular | Ley 32-23, art. 6, párrafo II; art. 26, numeral 6 | Lee el `.p12` solo en memoria; no lo copia ni lo envía. Guardarlo bien te toca a ti. |
| La DGII no almacena certificados digitales | Ley 32-23, art. 6, párrafo III | Ninguna llamada a la DGII lleva el certificado ni la llave, solo XML firmados. |
| Un e-CF firmado y enviado no se modifica | Ley 32-23, art. 7; art. 26, numeral 7 | La cola rechaza otro XML con el mismo e-NCF (`ENCFDuplicadoError`). Una corrección va con nota de crédito o débito. |
| Conservar los comprobantes y sus representaciones impresas por 10 años | Ley 11-92, art. 50, literal h; Ley 32-23, art. 26, numeral 11 | No borra nada por su cuenta. Respalda el almacén de la cola y tus XML firmados. |
| Subsanar un Aceptado Condicional en 15 días | Norma General 01-2020, art. 3, literal b, iii | `revisarPlazosDGII` avisa cuánto queda. |
| Enviar en no más de 72 horas los e-CF generados sin conexión | Guía Básica para ser Emisor Electrónico, enero 2025 (informativa); Ley 32-23, art. 21 | `revisarPlazosDGII` avisa desde las 48 horas y al vencer. |
| Un proveedor que custodia certificados debe guardarlos de forma segura, mantener la confidencialidad y responder por el uso indebido | Guía Básica para ser Proveedor de Servicios de Facturación Electrónica, julio 2025 (informativa); Ley 32-23 | El motor no custodia certificados de terceros: cada titular firma con el suyo. |

---

## ⚠️ Límites conocidos

- **Confianza en el certificado.** La firma XML incluye su propio certificado.
  El motor comprueba que la firma cuadra y que el certificado está vigente,
  pero no que lo haya emitido una entidad autorizada por la DGII: eso va en tu
  `trustCertificate`.
- **La contraseña del `.p12`** queda en memoria dentro de `P12Reader` mientras
  exista la instancia. No la registres ni la serialices.
- **Semillas sin vencimiento por defecto.** Si no pasas `maxSeedAgeMs`, una
  semilla firmada no vence; por eso `isSeedIssued` es tan importante.
- **Validaciones previas.** No reemplazan el XSD ni las reglas de la DGII.
- **Cola con varios procesos.** `AlmacenArchivo` es para un solo proceso. Con
  varios, implementa `AlmacenCola` en tu base de datos con llave única y
  control de versión.
- **Representación impresa.** El contenido sigue el Decreto 254-06 y la Norma
  01-2020; el formato del QR y las leyendas dependen del Informe Técnico de la
  DGII (ver "Pendiente de validar" en el README).
- **Códigos 3 y 4 de ConsultaEstado** (En proceso, Aceptado Condicional): su
  significado está en la Norma 01-2020, art. 3, literal b; la numeración se
  trata igual que en ConsultaResultado y depende de la documentación técnica
  de ese servicio.

---

## 📦 Dependencias

- `pnpm audit --prod`: **0 vulnerabilidades** en lo que se instala con el motor,
  incluidas las nuevas `pdfkit` (fijada en 0.20, que funciona con CommonJS) y `qrcode`.
- `pnpm audit` completo reporta 5 avisos moderados en `glob` y `minimatch`,
  usados solo por Jest al correr las pruebas. No forman parte del motor que se
  instala en tu proyecto y se arreglan cuando Jest los actualice.
- Los scripts de instalación de dependencias están apagados en
  `pnpm-workspace.yaml`.
