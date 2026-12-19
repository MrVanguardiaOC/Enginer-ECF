<div align="center">

# 🧾 Motor DGII e-CF

**Facturación electrónica de la DGII (República Dominicana) para Node.js, sin vueltas.**

Lee tu certificado `.p12`, firma los XML, se autentica con la semilla, envía e-CF y RFCE,
consulta su estado y te avisa de los errores **antes** de gastar un e-NCF.
Trae factura impresa en PDF con QR, cola de envíos que no duplica e-CF y una DGII simulada para probar.

[![CI](https://github.com/MrVanguardiaOC/Enginer-ECF/actions/workflows/ci.yml/badge.svg)](https://github.com/MrVanguardiaOC/Enginer-ECF/actions/workflows/ci.yml)
[![Versión](https://img.shields.io/badge/versi%C3%B3n-2.9.0-0a7cff)](#-novedades)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=node.js&logoColor=white)](#-instalaci%C3%B3n)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Pruebas](https://img.shields.io/badge/pruebas-404%20pasan-brightgreen)](#-pruebas)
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
- [Formatos 606, 607 y 608](#-formatos-606-607-y-608)
- [Referencia de la API](#-referencia-de-la-api)
- [Errores y reintentos](#-errores-y-reintentos)
- [Ambientes](#-ambientes)
- [Pruebas](#-pruebas)
- [Integración continua (GitHub Actions)](#-integración-continua-github-actions)
- [Base normativa](#-base-normativa)
- [Antes de producción](#️-antes-de-producción-tres-cosas-que-el-motor-no-puede-resolver-solo)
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
| ✅ **Validación previa** | RNC, cédula, e-NCF, fechas, notas de crédito, firma, estructura de cada tipo y cuadre de ítems con totales e impuestos (ITBIS, ISC y otros), sin llamar a la DGII. |
| 🤝 **Emisor-receptor** | Semilla propia, verificación de firma, token JWT, acuse de recibo (ARECF) y aprobación comercial (ACECF). |
| 🖨️ **Factura impresa** | PDF en carta, A4 o rollo de 80 mm, con el QR de consulta, código de seguridad y fecha de firma. |
| 📬 **Cola de envíos** | Reintentos con espera creciente, idempotencia por e-NCF y consulta a la DGII antes de reenviar. |
| 🧪 **DGII simulada** | Servidor local que imita autenticación, recepción, consultas, rechazos y caídas. |
| 🧾 **Formatos 606, 607 y 608** | Compras, ventas y comprobantes anulados del mes, revisados con la Norma General 07-2018 y con su TXT listo para la Oficina Virtual. |
| 🚫 **Anulación de e-NCF** | Arma el ANECF de las secuencias sin usar, agrupado por tipo y con las cantidades calculadas. |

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
pnpm add github:MrVanguardiaOC/Enginer-ECF#v2.9.0
```

Se importa como `dgii-ecf`. El repositorio trae `dist/` ya compilado, así pnpm
lo instala sin correr scripts de compilación. Cambia `#v2.9.0` por la versión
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

### Anular secuencias sin usar (ANECF)

```ts
import { crearAnulacionENCF } from 'dgii-ecf';

const anecf = crearAnulacionENCF({
  rncEmisor: '101850043',
  rangos: [
    { desde: 'E310000000005', hasta: 'E310000000050' },
    { desde: 'E440000000010' }, // uno solo
  ],
});
const anecfFirmado = new Signature(certs.key!, certs.cert!).signXml(anecf, 'ANECF');
await ecf.voidENCF(anecfFirmado, nombreArchivo);
```

Agrupa por tipo, numera las líneas, calcula las cantidades y rechaza rangos al
revés, de tipos distintos o que se cruzan. Según el formato de la DGII, el
ANECF es para secuencias sin usar o facturas que no se enviaron ni a la DGII ni
al receptor. Una factura ya enviada se anula con una nota de crédito.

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

#### Cómo leer la tabla

Las tablas de abajo son la lista de lo que el motor revisa en tu e-CF
**antes** de mandarlo a la DGII. No son errores del motor ni cosas que tengas
que configurar: son los fallos más comunes que la DGII rechazaría, revisados
en tu máquina para que los corrijas antes de enviar.

| Gravedad | Qué significa | Qué pasa |
|---|---|---|
| ❌ **error** | La DGII rechazaría el e-CF o lo dejaría Aceptado Condicional. | `valido` es `false`. `ColaEnvios` no lo encola y el `SimuladorDGII` lo rechaza. Corrige el XML y vuelve a validar. |
| ⚠️ **advertencia** | El e-CF se puede enviar, pero algo merece revisión: un RNC antiguo con dígito verificador raro, una fecha en el futuro, un redondeo dentro de la tolerancia de la DGII… | `valido` sigue en `true` y el e-CF se envía. Revisa la advertencia; si el dato está bien, no hay que hacer nada. |

Cada error y cada advertencia trae el campo (`campo`, por ejemplo
`Encabezado/Totales/MontoTotal`) y un mensaje en español que dice qué está
mal y, cuando aplica, qué norma lo pide. Ejemplo:

```ts
const r = validarECFAntesDeEnviar(xml);
if (!r.valido) {
  for (const e of r.errores) console.error(`${e.campo}: ${e.mensaje}`);
}
for (const a of r.advertencias) console.warn(`${a.campo}: ${a.mensaje}`);
```

> [!NOTE]
> Pasar esta validación **no garantiza** que la DGII acepte el e-CF: ella
> también revisa la firma, el certificado, las secuencias autorizadas y si el
> e-NCF ya se usó. El motor atrapa antes los errores de contenido. Si de
> verdad necesitas encolar sin validar, `ColaEnvios` acepta `sinValidar: true`.

Cada fila describe un **problema** en tu e-CF. Si tu e-CF tiene ese problema,
el motor responde con lo que dice la última columna. Si no lo tiene, no pasa
nada y esa fila no aparece.

**❌ Errores: hay que corregirlos antes de enviar**

| Si tu e-CF… | Ejemplo | Resultado |
|---|---|---|
| no es un XML bien formado, su raíz no es `<ECF>` o trae `<!DOCTYPE>` | falta cerrar una etiqueta | ❌ error |
| no trae `TipoeCF`, `eNCF`, `RNCEmisor`, `FechaEmision` o `MontoTotal` | sin `<MontoTotal>` | ❌ error |
| tiene un e-NCF que no mide 13 caracteres o es de otro tipo que `TipoeCF` | `TipoeCF` 31 con e-NCF `E320000000001` | ❌ error |
| tiene un RNC o cédula que no mide 9 u 11 dígitos | RNC `12345` | ❌ error |
| tiene una fecha que no existe o no es DD-MM-AAAA, un monto negativo o que no es número, o ningún ítem | `31-02-2026` | ❌ error |
| no trae `FechaVencimientoSecuencia` (salvo 32 y 34) o la trae ya vencida | secuencia vencida el 31-12-2025 en un e-CF de 2026 | ❌ error |
| es tipo 31 y **no** trae el RNC del comprador | factura de crédito fiscal sin `RNCComprador` | ❌ error |
| es tipo 32 de RD$250,000 o más y **no** identifica al comprador | consumo de RD$300,000 sin RNC ni cédula | ❌ error |
| es nota 33 o 34 y **no** dice qué comprobante modifica ni su fecha | nota de crédito sin `NCFModificado` | ❌ error |
| es nota de crédito 34 con `IndicadorNotaCredito` equivocado (1 si pasaron más de 30 días, 0 si no) | 45 días después con indicador 0 | ❌ error |
| tiene ítems que no cuadran con los totales y la diferencia **pasa** la tolerancia de la DGII (la DGII lo dejaría Aceptado Condicional) | ítems que suman 1,000 y `MontoTotal` de 1,050 | ❌ error |
| tiene un descuento de la Norma 10-07 y `IndicadorMontoGravado` no es 1 | | ❌ error |
| reemplaza un comprobante de contingencia (`CodigoModificacion` 4) con un NCF de papel de otro tipo, sin fecha o con fecha posterior al e-CF | un B02 reemplazado con un e-CF 31 | ❌ error |
| es venta a crédito (`TipoPago` 2) sin `FechaLimitePago`, o esa fecha es anterior a la emisión; o la trae un 43 | crédito sin fecha límite | ❌ error |
| usa la forma de pago 5 (bonos o certificados de regalo) en un tipo que no es 32, o trae `TablaFormasPago` en un 34 o un 43 | | ❌ error |
| trae `RNCComprador` e `IdentificadorExtranjero` a la vez, `IndicadorEnvioDiferido` en un 41, 43 o 47, o descuentos globales en un 43 o 47 | | ❌ error |
| tiene un `IndicadorFacturacion` que no va con su tipo (43, 44 y 47 solo exento; 46 solo tasa 0 %), o un 47 que no es servicio | ítem gravado al 18 % en un 44 | ❌ error |
| tiene una unidad de medida fuera de la Tabla IV (1 a 62) o una provincia o municipio fuera de la Tabla III | `UnidadMedida` 99 | ❌ error |
| no está firmado, cuando pides `requiereFirma: true` | | ❌ error |
| trae un bloque o campo que el XSD de su tipo no permite | `Comprador` en un 43 | ❌ error |
| tiene un valor fuera de las listas del XSD | `TipoPago` 7 | ❌ error |
| tiene un `MontoTotal` con más de 2 decimales, un teléfono con otro formato que 809-555-0100 o más ítems de los permitidos (1,000; 10,000 en 33 y 34) | `MontoTotal` 100.123 | ❌ error |
| es nota 33 o 34 con un `NCFModificado` que no mide 11, 13 ni 19 caracteres | | ❌ error |
| ya está firmado y tiene un texto más largo de lo que permite el XSD | `NombreItem` de 120 caracteres | ❌ error |

**⚠️ Advertencias: se puede enviar, pero revísalo**

| Si tu e-CF… | Ejemplo | Resultado |
|---|---|---|
| tiene ítems que no cuadran con los totales, pero la diferencia está **dentro** de la tolerancia de la DGII (± 1 por línea; en el encabezado, 1 por cada línea) | diferencia de 0.40 por redondeo | ⚠️ advertencia |
| tiene un municipio de otra provincia, o un código de municipio en `Provincia` | | ⚠️ advertencia |
| tiene un RNC o cédula con dígito verificador que no da (hay RNC antiguos válidos así) | | ⚠️ advertencia |
| tiene fecha de emisión en el futuro (hora de RD) | | ⚠️ advertencia |
| es tipo 32 de RD$250,000 o más sin razón social del comprador | | ⚠️ advertencia |
| trae vencimiento en un 32 o 34, o uno posterior al 31 de diciembre del año siguiente | | ⚠️ advertencia |
| es nota de crédito de más de 30 días (ya no rebaja el ITBIS) | | ⚠️ advertencia |
| no está firmado y tiene un texto más largo que el XSD (`signXml` lo recorta al firmar) | | ⚠️ advertencia |

#### 🧮 Cuadre de ítems con totales

`validarECFAntesDeEnviar` revisa que el detalle cuadre con los totales, con las
reglas del **Formato e-CF v1.0 (octubre 2025)**; `validarCuadreTotales(xml)` lo
hace solo:

| Campo | Debe dar |
|---|---|
| `MontoItem` (39) | precio unitario × cantidad − descuento + recargo (0 en una nota de crédito que corrige texto) |
| `DescuentoMonto`, `RecargoMonto` | suma de sus subdescuentos o subrecargos; en porcentaje, precio × % × cantidad |
| `MontoGravadoI1/I2/I3`, `MontoExento` (93 a 96) | suma de `MontoItem` con indicador 1, 2, 3 o 4, menos descuentos y más recargos globales; con `IndicadorMontoGravado` 1, sin el ITBIS incluido |
| `ITBIS1/2/3` (97 a 99) | 18, 16 y 0 |
| `TotalITBIS1/2/3` (101 a 103) | monto gravado × tasa; en el 1, con el ISC (006 a 039) en la base |
| `MontoGravadoTotal`, `TotalITBIS` (92 y 100) | suma de los tres |
| ISC específico y ad valorem (105 a 108) | fórmulas del Informe Técnico §14: alcoholes = tasa × grados × cantidad de referencia × subcantidad × cantidad; cigarrillos = cantidad × cantidad de referencia × tasa; ad valorem con el PVP sin ITBIS (o precio × 1.30 a granel) |
| Otros impuestos (109: propina, CDT, telecomunicaciones…) | Informe Técnico §15: monto × tasa (÷ 1.18 con ITBIS incluido), con los descuentos y recargos globales repartidos por peso; con Norma 10-07, ÷ (1 + 18 % + tasa 002 + tasa 004) |
| `MontoImpuestoAdicional` (104) | ISC específico + ISC ad valorem + otros, con cada código en la Tabla I y en algún ítem |
| `MontoTotal` (110) | gravado + exento + ITBIS + impuesto adicional; con paginación, suma de `MontoSubtotalPagina`; en una nota de crédito, no más que el comprobante modificado (`montoTotalModificado`, `montoYaAcreditado`) |
| `MontoNoFacturable`, `MontoPeriodo`, `ValorPagar` (111 a 115) | ítems con indicador 0; total + no facturable; total − avance ± saldo anterior − descuentos de la Norma 10-07 |
| `TotalITBISRetenido`, `TotalISRRetencion` (116 y 117) | suma de las retenciones de los ítems |
| Otra moneda (120 a 138) | los mismos cuadres en la otra moneda; aviso si `MontoTotalOtraMoneda × TipoCambio` no da el total en pesos |

```ts
validarECFAntesDeEnviar(xml, {
  cuadre: { toleranciaRedondeo: 0.01, montoTotalModificado: 5000 },
});
validarECFAntesDeEnviar(xml, { cuadre: false }); // sin cuadre
```

**Tolerancia oficial (Informe Técnico de e-CF, §12):** la DGII acepta ± 1 en
cada línea del detalle (precio × cantidad contra `MontoItem`) y, en el
encabezado, tantas unidades como líneas tenga el e-CF. Si la diferencia pasa
esa tolerancia, el e-CF queda **Aceptado Condicional**. El motor da:

- sin aviso, hasta un centavo (`toleranciaRedondeo`);
- ⚠️ advertencia, si está dentro de la tolerancia de la DGII;
- ❌ error, si la pasa (sería Aceptado Condicional).

`redondearDGII(valor)` redondea como el §13: a 2 decimales mirando el tercero
(750.5276 → 750.53; 750.5212 → 750.52). Precio unitario, precio en otra moneda
y tipo de cambio admiten 4 decimales, y la subcantidad, 3.

> El dígito verificador es solo advertencia porque hay RNC antiguos válidos que
> no lo cumplen. Las reglas de estructura salen de los XSD oficiales v1.0 de
> cada tipo, pero estas validaciones **no reemplazan** la validación de la DGII:
> atrapan antes los errores más comunes.

### Tipos de e-CF

| Tipo | Nombre | Tipo | Nombre |
|:---:|---|:---:|---|
| 31 | Crédito Fiscal | 43 | Gastos Menores |
| 32 | Consumo | 44 | Regímenes Especiales |
| 33 | Nota de Débito | 45 | Gubernamental |
| 34 | Nota de Crédito | 46 | Exportación |
| 41 | Compras | 47 | Pagos al Exterior |

El e-NCF tiene 13 caracteres: `E`, dos dígitos del tipo y diez de secuencia
(Aviso 24-2019; Guía 5 de Comprobantes Fiscales). La secuencia vence el 31 de
diciembre del año siguiente a su autorización, salvo en consumo (32) y notas de
crédito (34), que no vencen (Guía 5; Guía Informativa sobre NCF, §6).

---

## 🤝 Receptor: acuse y aprobación comercial

Si recibes e-CF de otros emisores:

```ts
import {
  SenderReceiver,
  ReceivedStatus,
  NoReceivedCode,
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
const arecf = firma.isValid
  ? sr.getECFDataFromXML(xmlContent, MI_RNC, ReceivedStatus['e-CF Recibido'])
  : sr.getECFDataFromXML(
      xmlContent,
      MI_RNC,
      ReceivedStatus['e-CF No Recibido'],
      NoReceivedCode['Error de Firma Digital'], // obligatorio si no se recibe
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

Lo que el motor cuida de los formatos ARECF y ACECF v1.0 de la DGII:

- El acuse lleva en `RNCComprador` tu RNC, el de quien lo emite.
- `CodigoMotivoNoRecibido` va solo cuando no se recibe, y ahí es obligatorio
  (1 especificación, 2 firma digital, 3 envío duplicado, 4 RNC comprador no
  corresponde).
- La aprobación comercial escribe el monto con dos decimales exactos, como pide
  su XSD, revisa que la fecha de emisión exista y limita el motivo del rechazo
  a 250 caracteres.
- El formato ACECF dice que la DGII recibe la aprobación o el rechazo comercial
  de e-CF que ya aceptó. La aprobación es opcional para el comprador, no tiene
  plazo fijo y no se arma para los tipos 32, 41, 43, 46 y 47
  (`TIPOS_SIN_APROBACION_COMERCIAL`).
- El acuse responde "no recibido" (error de especificación) a los tipos que no
  se envían a otro contribuyente: 32, 41, 43, 45, 46 y 47. Para recibir el
  gubernamental (45), pasa `{ recibirGubernamental: true }` como quinto
  argumento de `getECFDataFromXML` (ver
  [Pendiente de validar](#pendiente-de-validar)).

Servicios que debe publicar el receptor, según la Descripción Técnica de
Facturación Electrónica v1.6 de la DGII (pág. 52 a 60): HTTPS, REST, puertos
tradicionales, rutas sin distinguir mayúsculas, disponible siempre y con
certificado de persona física.

| Servicio | Ruta | Respuesta |
|---|---|---|
| Semilla (opcional) | `GET /fe/autenticacion/api/semilla` | XML de semilla; conviene que varíe y verificar luego que sea la misma |
| Validación del certificado | `POST /fe/autenticacion/api/validacioncertificado` (multipart, campo `xml`) | `token`, `expira`, `expedido` (`yyyy-MM-ddTHH:mm:ssZ`), en JSON o XML según `Accept` |
| Recepción de e-CF | `POST /fe/recepcion/api/ecf` (con `Bearer` si declaró autenticación) | ARECF firmado |
| Aprobación comercial | `POST /fe/aprobacioncomercial/api/ecf` | HTTP 200 o 400 |

Los XML no llevan etiquetas vacías y se nombran `RNCEmisor + e-NCF.xml` (e-CF,
RFCE) o `RNCComprador + e-NCF.xml` (ACECF, ARECF).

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
  copia: 'adquirente',        // 'adquirente' | 'emisor' | false (31, 33, 34, 44 y 45)
  contingencia: false,        // true imprime la leyenda de contingencia (72 horas)
});
await writeFile('E310000000001.pdf', pdf);
```

| Qué lleva | Detalle |
|---|---|
| 🧾 Encabezado | Emisor, RNC, tipo de e-CF, e-NCF, fecha de emisión y vencimiento de la secuencia (no se imprime en 32 y 34). En las notas, el e-NCF modificado con su fecha y el código de modificación en palabras ("Corrige montos del NCF modificado"). |
| 📑 Original o copia | "Original para el adquirente o usuario" o "Copia para el emisor o vendedor" en 31, 33, 34, 44 y 45. |
| 👤 Comprador | Razón social y RNC o cédula, cuando el e-CF los trae. |
| 📋 Detalle | Cantidad, descripción, unidad, precio, ITBIS (18 %, 16 %, 0 %, exento), descuento, recargo y valor. El ítem exento lleva una "E" a la izquierda y el código del ítem va delante del nombre cuando el e-CF lo trae. |
| ➕ Totales | Descuentos y recargos globales con su descripción y porcentaje, gravado, exento, total ISC, ITBIS, CDT, propina legal, otros impuestos, total y moneda extranjera si aplica. En la línea, grados de alcohol y PVP cuando el ítem los trae. |
| 🔳 QR | Abajo a la izquierda, a 2 cm del borde, 28 mm con su margen blanco (22 mm de código + 3 mm por lado), con el código de seguridad y la fecha de firma debajo. En el rollo, abajo al centro. |
| 📄 Varias páginas | Encabezado, QR y código en cada página, totales en la última y "Página X de Y". |
| 🧻 Rollo de 80 mm | Por defecto para las facturas de consumo (32) menores de RD$250,000. Se puede pedir `carta` o `a4` en cualquier caso. |

Funciones sueltas: `extraerDatosImpresion(xml)` saca los datos y `urlCodigoQR(datos, ambiente)`
arma el enlace del QR (`consultatimbre`, o `consultatimbrefc` para el consumo menor de RD$250,000).

> [!IMPORTANT]
> El contenido sigue el Decreto 254-06 (arts. 7 a 9), la Norma General 01-2020
> (art. 3, literales f y j) y la Ley 32-23 (arts. 8 y 18). La URL del QR y la
> codificación del código de seguridad siguen la Descripción Técnica de
> Facturación Electrónica v1.6 (pág. 36 a 39 y 58), y las leyendas de envío
> diferido y contingencia, los modelos ilustrativos de la DGII. El QR cumple
> el Informe Técnico de e-CF, §18.2.3: abajo a la izquierda, a 2 cm o más del
> borde, de 22 × 22 mm como mínimo con 3 mm de margen; en el rollo va al centro,
> como en los modelos del Informe para dispositivos de mano. El código de
> modificación sale en palabras y se imprimen los grados de alcohol, el PVP,
> el total ISC, la CDT, la propina legal y los descuentos o recargos globales
> con su descripción y porcentaje (§18.2.1 y §18.2.2). Las funciones
> `generateEcfQRCodeURL` y `generateFcQRCodeURL` de la 1.x usan las mismas
> reglas (`rnccomprador` en minúsculas desde la 2.8.0).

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

#### ⏱️ Plazos de la DGII

La cola anota los plazos de la Norma General 01-2020, art. 3, literal b, y el
de envío en contingencia:

| Estado | Plazo | Campos |
|---|---|---|
| Firmado, sin llegar a la DGII | En contingencia por falta de conectividad, envío en no más de 72 horas. Avisa cuando faltan menos de 24 horas y cuando ya pasaron. | `firmadoEn` |
| En proceso | La DGII debe comunicar el resultado en 24 horas (numeral iv). | `enProcesoDesde` |
| Aceptado Condicional | 15 días hábiles para subsanar, desde el día siguiente a la notificación, con opción de pedir ampliación (numeral iii; Ley 107-13, art. 20). | `aceptadoCondicionalEn`, `subsanarAntesDe` |

```ts
import { revisarPlazosDGII } from 'dgii-ecf';

for (const item of await cola.listar(['pendiente', 'fallido', 'esperandoResultado', 'aceptadoCondicional'])) {
  for (const alerta of revisarPlazosDGII(item)) console.warn(alerta.mensaje);
}
```

La NG 01-2020 da "un plazo de quince (15) días" sin decir de qué clase; la Ley
107-13, art. 20, párrafo I, suple: se cuenta desde el día siguiente y en días
hábiles, sin sábados, domingos ni feriados. El calendario de feriados cambia
cada año, así que se pasa en la cola: `new ColaEnvios(ecf, { feriados:
feriadosRD(2027) })`. `feriadosRD(anio)` los calcula con la Ley 139-97;
compáralos con el calendario que publica el Ministerio de Trabajo.
`sumarDiasHabiles(desde, dias, feriados)` hace la cuenta suelta. La
subsanación se hace con una nota de crédito o débito (Norma 01-2020, art. 12).

Las 72 horas se cuentan desde `FechaHoraFirma`, leída como hora de República
Dominicana (UTC-4), según el Instructivo de Contingencia de Facturación
Electrónica de la DGII (febrero 2026) y el Reglamento 587-24, art. 40. Cuando
no se puede emitir e-CF se factura en serie B hasta 15 días calendario y, al
terminar, hay 30 días calendario para enviar a la DGII los e-CF que los
sustituyen: `plazosContingencia(inicio, fin)` da las dos fechas. Esos
comprobantes de papel no pasan por la cola. Cada e-CF sustituto lleva en
`InformacionReferencia` el NCF de papel, su fecha y `CodigoModificacion` 4, es
del tipo equivalente (B01 → 31, B02 → 32…) y va solo a la DGII, no al
receptor (Informe Técnico de e-CF, §19). `validarECFAntesDeEnviar` lo revisa y
`esReemplazoContingencia(xml)` lo reconoce.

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

## 🧾 Formatos 606, 607 y 608

Los formatos de envío de datos de la Norma General 07-2018: 606 (compras y
gastos), 607 (ventas) y 608 (comprobantes anulados). Cada generador revisa los
registros con los anexos de la norma y, si no hay errores, te da el TXT con los
campos separados por pipe (`|`), listo para "Formatos de Envíos > Enviar
Archivos" de la Oficina Virtual.

```ts
import { generarFormato606, generarFormato607, generarFormato608 } from 'dgii-ecf';

const f606 = generarFormato606('101850043', '202612', [
  {
    rncOCedula: '131246796',
    tipoBienesServicios: 2,          // Tabla de Costos y Gastos, 1 al 11
    ncf: 'E310000000005',
    fechaComprobante: '03-12-2026',
    fechaPago: '10-12-2026',
    montoServicios: 1000,
    montoBienes: 500.5,
    itbisFacturado: 270.09,
    itbisRetenido: 54.02,
    tipoRetencionISR: 2,             // Tabla de tipo de retención, 1 al 8
    montoRetencionRenta: 100,
    formaPago: 2,                    // Tabla de formas de pago, 1 al 7
  },
]);

const f607 = generarFormato607('101850043', '202612', [
  {
    identificacion: '131246796',     // RNC, cédula o pasaporte (tipo 3)
    ncf: 'E310000000009',
    tipoIngreso: 1,                  // Tabla de tipos de ingresos, 1 al 6
    fechaComprobante: '05-12-2026',
    montoFacturado: 10000,
    itbisFacturado: 1800,
    formasCobro: { tarjeta: 11800 }, // con impuestos incluidos
  },
]);

const f608 = generarFormato608('101850043', '202612', [
  { ncf: 'B0100000005', fecha: '03-12-2026', tipoAnulacion: 3 },
]);

for (const f of [f606, f607, f608]) {
  if (f.errores.length) console.table(f.errores); // { linea, campo, mensaje }
  else fs.writeFileSync(f.nombreArchivo, f.txt);  // DGII_F_606_101850043_202612.TXT
}
console.table(f607.avisos); // cosas para revisar que no impiden el archivo
```

Así queda el TXT del 608:

```text
608|101850043|202612|1
B0100000005|20261203|03
```

| Regla | Qué revisa el motor |
|---|---|
| 📅 Período | `AAAAMM` desde mayo 2018 (art. 14 de la norma); los meses anteriores van con los formatos viejos. |
| 🪪 Remitente y terceros | RNC (9 dígitos) o cédula (11) con su dígito verificador; en el 607 también pasaporte (tipo 3). El tipo de id sale del largo. |
| 🔢 Comprobantes | En el 606 y el 607, NCF serie B, e-NCF o NCF anterior a 2019. En el 608, solo NCF de papel (11 o 19 posiciones; series A, B, P o Q): un e-NCF sin usar se anula con la ANECF. Sin repetidos en el mismo envío. |
| 🗓️ Fechas | `AAAAMMDD`; acepta también `DD-MM-AAAA`, `AAAA-MM-DD` o `Date`, y rechaza fechas que no existen. |
| 💵 Montos | Con punto decimal y dos decimales, sin separador de miles, no negativos y hasta 12 posiciones con el punto. |
| 🧮 Cálculos del 606 | Total facturado = servicios + bienes (campo 10); ITBIS por adelantar = ITBIS facturado − ITBIS llevado al costo (campo 15). |
| 🏷️ Tablas | Costos y gastos 1 al 11, retención ISR 1 al 8, forma de pago 1 al 7, tipos de ingreso 1 al 6, tipos de anulación 1 al 10. |
| 🧾 Retenciones | En el 606, una retención de renta necesita su tipo; en el 607, una retención de un tercero necesita la fecha de retención. |
| 🚫 Percibidos | El ITBIS y el ISR percibidos dan error: la norma dice que esos campos no están habilitados. |
| 🛒 Consumo en el 607 | Avisa cuando una factura de consumo (B02 o E32) queda por debajo de RD$50,000 (mayo y junio 2018) o RD$250,000 (desde julio 2018): esas van resumidas en el módulo de la Oficina Virtual. |
| 💳 Cobros del 607 | Avisa si las formas de cobro no suman el total con impuestos. |
| 📦 Sin operaciones | Sin registros no hay archivo: el formato se presenta como informativo en cero (art. 8, párrafo II). |
| ⏰ Plazo | A más tardar el día 15 del mes siguiente al período (art. 8). |

> [!NOTE]
> La DGII hace la validación final al recibir el archivo y lo rechaza si los
> datos no son exactos (art. 10). Antes de subirlo puedes pasarlo por su
> herramienta de pre-validación. El TXT sale como el de esa herramienta (sus
> macros se revisaron): líneas en CR+LF sin salto final, campos sin espacios,
> códigos de tabla del 606 y del 608 con dos posiciones (`02`), tipo de ingreso
> del 607 con una (`1`) y campos que no aplican vacíos entre pipes.

**Fuentes.** Norma General 07-2018 de la DGII (9 de marzo de 2018), artículos 3,
4, 5, 8, 10 y 14, y sus Anexos A (606), B (607) y C (608); Guía informativa
sobre los Formatos de Envío de Datos (DGII), para el umbral de RD$250,000 de la
Norma General 10-18; Instructivo del Formato 608 (DGII, febrero 2019), para el
máximo de 4,999 registros.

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
| `validarCuadreTotales` / `revisarCuadreTotales`, `redondearDGII` | Cuadre de ítems con totales e impuestos, y redondeo de la DGII. |
| `esReemplazoContingencia`, `TIPO_ECF_POR_TIPO_NCF` | Reconoce el e-CF que reemplaza un comprobante de papel de contingencia (va solo a la DGII). |
| `IMPUESTOS_ADICIONALES`, `MONEDAS`, `UNIDADES_MEDIDA`, `PROVINCIAS_MUNICIPIOS`, `nombreUbicacion`, `abreviaturaUnidadMedida` | Tablas I a IV del Formato e-CF. |
| `crearAprobacionComercial` / `TIPOS_SIN_APROBACION_COMERCIAL` | Arma una aprobación comercial (ACECF) y los tipos que no la llevan. |
| `crearAnulacionENCF` | Arma la anulación de secuencias de e-NCF (ANECF). |
| `generarRepresentacionImpresa` | PDF de la factura con su QR. |
| `extraerDatosImpresion` / `urlCodigoQR` | Datos para imprimir y enlace del QR. |
| `leyendaDestino` / `textoLineaDetalle` | Leyenda de original o copia y texto de cada línea del detalle impreso. |
| `LEYENDA_ENVIO_DIFERIDO`, `LEYENDA_CONTINGENCIA`, `leyendaDocumentoSinECF`, `CODIGOS_MODIFICACION` | Leyendas oficiales y códigos de modificación en palabras. |
| `ColaEnvios`, `AlmacenMemoria`, `AlmacenArchivo` | Cola de envíos con reintentos. |
| `revisarPlazosDGII` | Alertas de los plazos de 24 horas y 15 días hábiles de la Norma 01-2020 y de las 72 horas de envío en contingencia. |
| `sumarDiasHabiles`, `sumarDiasCalendario`, `feriadosRD`, `plazosContingencia` | Cuenta de días hábiles, feriados de la Ley 139-97 y plazos de contingencia. |
| `leerFechaHoraFirma` | Convierte `FechaHoraFirma` (hora de RD) a epoch ms. |
| `SimuladorDGII` | DGII falsa para pruebas. |
| `generarFormato606` / `TIPOS_COSTOS_GASTOS_606`, `TIPOS_RETENCION_ISR_606`, `FORMAS_PAGO_606` | Formato 606 de compras, con su TXT. |
| `generarFormato607` / `TIPOS_INGRESO_607` | Formato 607 de ventas, con su TXT. |
| `generarFormato608` / `TIPOS_ANULACION_608`, `esNCFFormato608` | Formato 608 de comprobantes anulados, con su TXT. |
| `revisarPeriodo`, `revisarPeriodoNG0718`, `fechaFormato`, `fechaLimiteEnvioFormato`, `nombreArchivoFormato`, `montoFormato`, `armarTxtFormato`, `umbralConsumo607` | Piezas comunes de los formatos de envío. |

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
pnpm test        # 404 pruebas, sin conexión a la DGII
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

## 📜 Base normativa

Lo que el motor hace y la norma que lo respalda. Revisado contra los textos
oficiales de la DGII en diciembre de 2026.

Las guías y brochures de la DGII se publican como "publicación informativa sin
validez legal". Cuando una guía es la única fuente de un comportamiento, la
tabla lo dice y la norma de fondo queda en
[Pendiente de validar](#pendiente-de-validar).

| Comportamiento | Norma |
|---|---|
| Tipos 31, 32, 33, 34, 41, 43, 44, 45, 46 y 47, y sus nombres | Aviso 24-2019; Guía de Comprobantes Fiscales Especiales (NG 05-2019); Guía Informativa sobre NCF; Guía del Contribuyente núm. 6, Facturación Electrónica (enero 2025) |
| e-NCF de 13 caracteres: `E` + tipo + 10 dígitos | Aviso 24-2019; Guía 5; Guía núm. 6 |
| Vencimiento de la secuencia al 31 de diciembre del año siguiente; no aplica a 32 ni 34 | Guía 5; Guía Informativa sobre NCF, §6 |
| Estados Aceptado, Rechazado, Aceptado Condicional y En proceso | Norma General 01-2020, art. 3, literal b; Ley 32-23, art. 20; Guía núm. 6 |
| Estado Anulado para los e-NCF remitidos en el formato de anulación (`voidENCF`) | Guía núm. 6 (fuente informativa) |
| 15 días **hábiles** para subsanar un Aceptado Condicional, desde el día siguiente a la notificación (`sumarDiasHabiles`, opción `feriados`) | Norma General 01-2020, art. 3, literal b, iii; Ley 107-13, art. 20, párrafo I |
| Códigos de estado 0 No encontrado, 1 Aceptado, 2 Rechazado, 3 En Proceso, 4 Aceptado Condicional; `secuenciaUtilizada` dice si el e-NCF quedó consumido | Descripción Técnica de Facturación Electrónica v1.6 (junio 2023), Consulta Resultado, pág. 19 y 20 |
| Resultado de un En proceso en 24 horas | Norma General 01-2020, art. 3, literal b, iv |
| TrackId para consultar el estado | Ley 32-23, art. 19 |
| Acuse de recibo y aprobación o rechazo comercial del receptor | Norma General 01-2020, art. 3, literales d y e, y art. 8, párrafo I; Ley 32-23, art. 20, párrafo III |
| Correcciones con notas de crédito o débito, con los datos del comprobante modificado | Norma General 01-2020, art. 12; Ley 32-23, art. 18, párrafo I |
| Un e-NCF firmado y enviado no se modifica (la cola rechaza otro XML con el mismo e-NCF) | Ley 32-23, art. 7 y art. 26, numeral 7 |
| Factura de consumo con identificación del comprador desde el monto que fija la NG 07-2018 (modificada por la NG 10-18) | Norma General 01-2020, art. 14, párrafo |
| Representación impresa con los campos obligatorios del Decreto 254-06 | Norma General 01-2020, art. 3, literal f; Ley 32-23, art. 8 |
| Bloques de la representación impresa: emisor y sucursal, tipo, e-NCF, fechas de vencimiento y de emisión, cliente, detalle con unidad de medida e ITBIS, subtotales, código de seguridad y fecha de firma digital | Guía núm. 6, ejemplo de representación impresa (fuente informativa); el formato oficial es la NG 06-2018 |
| Representación impresa para el receptor no electrónico | Guía núm. 6; Guía Básica para ser Emisor Electrónico (enero 2025) |
| Consulta pública de un e-NCF con RNC del emisor, e-NCF, RNC del comprador y código de seguridad | Paso a paso para consultar NCF y e-NCF (julio 2023); Guía núm. 6 |
| Datos del emisor: RNC, razón social, nombre comercial y sucursal | Decreto 254-06, art. 7 |
| Detalle con cantidad, unidad, código del ítem si se usa, precio, descuentos e impuestos | Decreto 254-06, art. 8 |
| Letra "E" a la izquierda de la descripción del ítem exento | Decreto 254-06, art. 8.1, literal e |
| Leyenda de original para el adquirente o copia para el emisor; nombre y RNC del comprador | Decreto 254-06, art. 9 |
| Timbre impreso como código de barras de dos dimensiones (QR) | Norma General 01-2020, art. 3, literal j |
| URL del QR: `https://ecf.dgii.gov.do/{ambiente}/consultatimbre?rncemisor&rnccomprador&encf&fechaemision&montototal&fechafirma&codigoseguridad`; para el consumo menor de RD$250,000, `https://fc.dgii.gov.do/{ambiente}/consultatimbrefc?rncemisor&encf&montototal&codigoseguridad`, **sin** RNC del comprador | Descripción Técnica v1.6, Consulta timbre y Consulta timbre FC, pág. 36 a 39; respuesta de la DGII a una consulta del emisor (diciembre 2026) |
| Caracteres reservados del código de seguridad en hexadecimal (`%2B`, `%2F`, `%2D`, `%2E`, `%5F`…); QR versión 8 | Descripción Técnica v1.6, pág. 37, 39 y 58 |
| Leyendas de envío diferido (24 horas) y de contingencia (72 horas), y del documento sin e-CF (`LEYENDA_ENVIO_DIFERIDO`, `LEYENDA_CONTINGENCIA`, `leyendaDocumentoSinECF`) | Representación Impresa (Modelos ilustrativos) de la DGII, modelos 3.1, 3.2 y 4.1 |
| Unidad de medida impresa como abreviatura (CAJ, PZA, UND) y municipio y provincia por su nombre | Representación Impresa (Modelos ilustrativos); Formato e-CF v1.0, Tablas III y IV |
| Cuadre de ítems con totales (`validarCuadreTotales`), tasas 18, 16 y 0 %, ISC en la base del ITBIS, Norma 10-07, otra moneda y nota de crédito que no pasa del comprobante modificado | Formato e-CF v1.0 (octubre 2025), campos 1 a 39 del detalle, 92 a 138 de totales y otra moneda, secciones D y E, y notas al pie |
| Tablas de impuestos adicionales (I), monedas (II), provincias y municipios (III, 582 códigos) y unidades de medida (IV, 62) (`IMPUESTOS_ADICIONALES`, `MONEDAS`, `PROVINCIAS_MUNICIPIOS`, `UNIDADES_MEDIDA`) | Formato e-CF v1.0, tablas; la Tabla III coincide con `ProvinciaMunicipioType` de los XSD |
| Campos condicionales: `FechaLimitePago` a crédito, forma de pago 5 solo en el 32, `RNCComprador` o `IdentificadorExtranjero`, indicador de facturación por tipo | Formato e-CF v1.0, campos 10 y 12, área Comprador y notas 50, 51 y 54 |
| `IndicadorNotaCredito` 1 si pasan más de 30 días calendario desde el e-CF afectado (la nota ya no rebaja el ITBIS) | Formato e-CF v1.0, campo 5 |
| Hasta 10,000 líneas en las notas 33 y 34; 1,000 en los demás | XSD v1.0, `NumeroLineaType` de cada tipo |
| Tolerancia de ± 1 por línea y de tantas unidades como líneas en el encabezado; si se pasa, Aceptado Condicional | Informe Técnico de e-CF v1.0 (DGII, actualizado al 23-03-2026), §12 |
| Redondeo a 2 decimales por el tercero (`redondearDGII`); 4 decimales en precio unitario, precio en otra moneda y tipo de cambio; 3 en subcantidad | Informe Técnico de e-CF, §13 y nota 19 |
| Cálculo del ISC específico y ad valorem de alcoholes y cigarrillos, a granel o no | Informe Técnico de e-CF, §14 |
| Otros impuestos (001 a 005) fuera de la base del ITBIS, con ITBIS incluido, Norma 10-07 y descuentos o recargos globales repartidos; con Norma 10-07, `IndicadorMontoGravado` 1 | Informe Técnico de e-CF, §15 y notas 34 y 38 |
| e-CF de reemplazo de contingencia: `CodigoModificacion` 4, NCF de papel del tipo equivalente y su fecha (`esReemplazoContingencia`, `TIPO_ECF_POR_TIPO_NCF`); se envía solo a la DGII | Informe Técnico de e-CF, §19, numeral 2.3 |
| Nota de crédito de más de 30 días desde el nacimiento de la obligación: solo restituye el precio, sin ITBIS | Informe Técnico de e-CF, §10; Reglamento 293-11, arts. 8 y 28 |
| QR de 22 × 22 mm como mínimo con 3 mm de margen, a 2 cm del borde; código de modificación en palabras; total ISC, CDT, propina y descuentos globales en la representación impresa | Informe Técnico de e-CF, §18 |
| La aprobación comercial no tiene plazo y es opcional; sin ella, el e-CF cuenta como aceptado si el comprador lo reporta en el 606 | Centro de ayuda de la DGII (respuestas de 2023 y 2024); Informe Técnico de e-CF, §8 y nota 10 |
| Feriados calculados con la Ley 139-97 (`feriadosRD`) | Ley 139-97; comparar con el calendario anual del Ministerio de Trabajo |
| Servicios del receptor (semilla, validación de certificado, recepción y aprobación comercial), nombres de archivo y XML sin etiquetas vacías | Descripción Técnica v1.6, pág. 52 a 60 |
| Sin aprobación comercial para los tipos 32, 41, 43, 46 y 47 (`TIPOS_SIN_APROBACION_COMERCIAL`) | Descripción Técnica v1.6, pág. 44 |
| Fecha y hora de la firma digital en el comprobante | Ley 32-23, art. 18 |
| Impresión en el medio que elija el emisor, rollo incluido, sin impresora fiscal | Ley 32-23, art. 8, párrafo III, y art. 16, párrafo II |
| Envío diferido y contingencia | Ley 32-23, art. 21 |
| Envío en contingencia por falta de conectividad en no más de 72 horas (`envioPorVencer`, `envioFueraDePlazo`) | Instructivo de Contingencia de Facturación Electrónica (DGII, febrero 2026); Reglamento 587-24, art. 40 |
| Imposibilidad de emitir e-CF: serie B hasta 15 días calendario y 30 días calendario, al terminar, para enviar los e-CF sustitutos (`plazosContingencia`) | Instructivo de Contingencia de Facturación Electrónica; Reglamento 587-24, arts. 40 a 43 |
| Si la DGII no está disponible, se guardan los e-CF y se envían al volver la comunicación (la cola reintenta) | Guía Básica para ser Emisor Electrónico (enero 2025) |
| Certificado bajo control exclusivo del titular; la DGII no lo guarda | Ley 32-23, art. 6, párrafos II y III |
| Conservación de comprobantes por 10 años | Ley 11-92, art. 50, literal h; Norma General 01-2020, considerandos |
| Formatos 606, 607 y 608: encabezado, campos de detalle, tablas y TXT separado por pipe (`generarFormato606`, `generarFormato607`, `generarFormato608`) | Norma General 07-2018, arts. 3, 4 y 5, y Anexos A, B y C |
| Envío hasta el día 15 del mes siguiente; sin operaciones, como informativo en cero | Norma General 07-2018, art. 8 y párrafo II |
| Formatos desde el período de mayo 2018 | Norma General 07-2018, art. 14 |
| Facturas de consumo en el 607 desde RD$50,000 (mayo y junio 2018) y RD$250,000 (desde julio 2018), con la identificación del comprador | Norma General 07-2018, art. 4; Norma General 10-18, según la Guía informativa sobre los Formatos de Envío de Datos |
| Hasta 4,999 registros en el 608 | Instructivo del Formato 608 (DGII, febrero 2019) |
| 608 solo con NCF de 11 o 19 posiciones, series A, B, P o Q y tipos 01 a 04 y 11 a 17, con fecha desde el período; los e-NCF se anulan con la ANECF (`esNCFFormato608`) | Herramienta de pre-validación del 608 (NG 07-2018), macro de validación |
| TXT con líneas en CR+LF y sin salto final, campos sin espacios, encabezado sin ceros a la izquierda, tipo de ingreso del 607 en una posición (`1`) y códigos de 606 y 608 en dos (`01`) | Herramientas de pre-validación del 606, 607 y 608 (NG 07-2018), macros de generación del TXT |
| Acuse de recibo: `RNCComprador` de quien emite el acuse y `CodigoMotivoNoRecibido` del 1 al 4 solo cuando no se recibe | Formato Acuse de Recibo (ARECF) v1.0 y su XSD |
| Aprobación comercial con monto de dos decimales y motivo de rechazo de hasta 250 caracteres; la DGII la recibe de e-CF ya aceptados | Formato Aprobación Comercial (ACECF) v1.0 (enero 2020) y su XSD |
| Anulación de secuencias: hasta 10 tipos y 10,000 rangos por tipo, con cantidades por tipo y total; una factura ya enviada se anula con nota de crédito (`crearAnulacionENCF`) | Formato Anulación de e-NCF (ANECF) v1.0 (actualizado al 24-05-2022) y su XSD |
| Resumen RFCE solo para facturas de consumo menores de RD$250,000 (`convertECF32ToRFCE`), siempre con el bloque `Comprador` aunque vaya vacío | Formato RFCE v1.0 (enero 2020) y su XSD |
| Qué bloques y campos lleva cada tipo de e-CF, listas cerradas, largos y formatos de montos y teléfonos (`REGLAS_XSD_POR_TIPO`, `VALORES_XSD`) | XSD oficiales v1.0 de los e-CF 31, 32, 33, 34, 41, 43, 44, 45, 46 y 47 |
| Los ejemplos de cada tipo, la aprobación comercial, el acuse, la anulación y el RFCE pasan sus XSD oficiales (revisado con `xmllint`) | XSD de e-CF, RFCE, ACECF, ARECF, ANECF y Semilla v1.0 |
| NCF de 11 caracteres (`B` + tipo + 8 dígitos) junto al e-NCF de 13 en los formatos | Aviso 13-18 |
| Comprobantes especiales: un e-CF por tipo; las exportaciones van en el 607 | Norma General 05-2019 |
| Custodia del certificado por un proveedor de servicios: almacenamiento seguro, confidencialidad y acceso del contribuyente para firmar | Guía Básica para ser Proveedor de Servicios de Facturación Electrónica (julio 2025) |

**Fuera del alcance.** El Instructivo para Validar y Remitir Libros de Ventas de
Soluciones Fiscales y el Brochure de Soluciones Fiscales (abril 2026) tratan las
impresoras fiscales (Decreto 451-08; Normas Generales 04-2014 y 07-2018) y la
remisión mensual del Libro de Ventas, a más tardar el día 15. No aplican al
e-CF: la Ley 32-23, art. 16, párrafo II, libera al emisor electrónico de usar
impresora fiscal. El motor no genera Libros de Ventas.

### Pendiente de validar

En diciembre de 2026 se revisó toda la carpeta de documentos de la DGII
(Formato e-CF v1.0 de octubre 2025, Descripción Técnica de Facturación
Electrónica v1.6, modelos de la representación impresa, Instructivo de
Contingencia, XSD y herramientas de pre-validación de la NG 07-2018). Con eso
se cerraron los códigos de estado, la URL y codificación del QR, las leyendas,
el cuadre de totales, las tablas de códigos, los campos condicionales, la regla
de 30 días de las notas de crédito, los días hábiles para subsanar, los plazos
de contingencia, los e-NCF en el 608 y el detalle del TXT.

Después se descargó de dgii.gov.do el **Informe Técnico de e-CF v1.0**
(actualizado al 23-03-2026; el archivo de la carpeta con ese nombre es la
Descripción Técnica). Con él se cerraron la tolerancia y el redondeo (§12 y
§13), las fórmulas del ISC (§14) y de los otros impuestos (§15), el reemplazo
de contingencia (§19) y las medidas del QR (§18). Siguen abiertos:

- **Descuentos globales con ITBIS incluido** (`IndicadorMontoGravado` 1) y
  **ISC en la base del ITBIS cuando hay ítems a varias tasas:** ni el Formato
  ni el Informe dicen si el ajuste global se divide entre 1 + tasa ni a qué
  tasa va el ISC. El motor acepta las dos lecturas o lo deja como advertencia.
- **QR versión 8:** la DGII pide la versión 8, pero una URL de e-CF completo
  pasa de 192 bytes y no cabe (tampoco el ejemplo de la propia Descripción
  Técnica). El motor usa la versión 8 cuando cabe (siempre en el RFCE) y, si
  no, la menor que la contenga.
- **Plazo de la aprobación comercial:** ningún documento técnico lo fija. El
  centro de ayuda de la DGII responde que "no se tiene un tiempo establecido";
  en la práctica, el límite es el 606 del comprador (día 15 del mes
  siguiente). No es un texto normativo.
- **Ancho del rollo:** el Informe fija el QR (22 mm o más) pero no el ancho
  del papel; los 80 mm son una decisión del motor. La Ley 32-23 permite el
  medio de impresión que elija el emisor.
- **Feriados:** `feriadosRD(anio)` los calcula con la Ley 139-97, pero el
  Ministerio de Trabajo publica cada año el calendario y a veces decide otra
  cosa. La cola no los usa por defecto: se pasan en la opción `feriados`.
- **Tipo 45 en la recepción:** la Descripción Técnica v1.6 dice que el 45 no se
  envía a otro contribuyente; en 2023 el centro de ayuda de la DGII dijo que sí
  y que el documento estaba en revisión. El motor sigue el documento técnico y
  ofrece `{ recibirGubernamental: true }` en `getECFDataFromXML`.
- **Texto del Decreto 293-11 (Reglamento del ITBIS):** no está en la carpeta.
  La regla de 30 días sale del Formato e-CF, campo 5, y del Informe Técnico,
  §10, que cita sus arts. 8 y 28.

### ⚠️ Antes de producción: tres cosas que el motor no puede resolver solo

1. **La certificación con la DGII.** Todas las pruebas del motor corren
   contra la DGII simulada, no contra la real. Para emitir de verdad, el
   contribuyente debe:
   - solicitar ser emisor electrónico en la Oficina Virtual;
   - pasar el set de pruebas en el ambiente de certificación (`CerteCF`) con
     su propio certificado;
   - firmar la declaración jurada.

   Hasta que la DGII apruebe ese set, no se puede decir que el motor
   funciona en producción.
2. **Los puntos que la DGII no aclara.** Son los de la lista de arriba:
   - descuentos globales con ITBIS incluido e ISC con ítems a varias tasas;
   - QR versión 8, que no alcanza para la URL completa;
   - plazo de la aprobación comercial;
   - ancho del rollo;
   - tipo 45 en la recepción;
   - texto del Decreto 293-11.

   El motor toma la lectura más prudente y la documenta, pero solo la DGII
   puede cerrarlos. Si recibes un rechazo o un Aceptado Condicional en esos
   casos, revisa primero este punto.
3. **Los feriados de cada año.** `feriadosRD(anio)` aplica la Ley 139-97, pero
   el Ministerio de Trabajo publica cada año el calendario oficial y a veces
   mueve un feriado por decreto. Compara la lista con el calendario de
   [mt.gob.do](https://mt.gob.do) antes de pasarla a la opción `feriados`. Si
   no la pasas, la cola solo salta sábados y domingos, y el plazo para
   subsanar sale más corto, nunca más largo.

---

## 🆕 Novedades

### 2.9.0
- **Informe Técnico de e-CF v1.0 (23-03-2026):** el cuadre usa ahora la
  tolerancia oficial (± 1 por línea; en el encabezado, tantas unidades como
  líneas). Lo que la pasa es error porque el e-CF quedaría Aceptado
  Condicional. **Cambio visible:** diferencias pequeñas que antes eran error
  ahora son advertencia.
- `redondearDGII`: redondeo del §13.
- **ISC y otros impuestos:** se calculan con las fórmulas del §14 (alcoholes y
  cigarrillos, específico y ad valorem) y del §15 (propina, CDT y
  telecomunicaciones, con ITBIS incluido, Norma 10-07 y descuentos globales
  repartidos). Con Norma 10-07 se exige `IndicadorMontoGravado` 1.
- **Reemplazo de contingencia (§19):** con `CodigoModificacion` 4 se revisa el
  NCF de papel, el tipo equivalente y la fecha. `esReemplazoContingencia(xml)`
  dice si el e-CF va solo a la DGII.
- **Representación impresa (§18):**
  - código de modificación en palabras (`CODIGOS_MODIFICACION`);
  - grados de alcohol y PVP en la línea;
  - total ISC, CDT, propina legal y otros impuestos;
  - descuentos y recargos globales con descripción y porcentaje.
- **Receptor:** `getECFDataFromXML(..., { recibirGubernamental: true })`
  acepta el tipo 45.
- `feriadosRD(anio)`: feriados de la Ley 139-97.

### 2.8.0
- **Cuadre de ítems con totales:** `validarECFAntesDeEnviar` revisa ahora que
  el detalle cuadre con los totales según el Formato e-CF v1.0 (monto de cada
  ítem, descuentos, montos gravados y exentos, ITBIS 18/16/0 %, ISC, total,
  no facturable, valor a pagar, retenciones y otra moneda). También va suelto
  como `validarCuadreTotales`. Se apaga con `cuadre: false`.
- **Tablas del Formato e-CF:** impuestos adicionales con sus tasas, monedas,
  las 582 provincias y municipios y las 62 unidades de medida (`dgii-ecf`
  exporta `IMPUESTOS_ADICIONALES`, `UNIDADES_MEDIDA`, `PROVINCIAS_MUNICIPIOS`,
  `nombreUbicacion`, `abreviaturaUnidadMedida`…).
- **Campos condicionales:** fecha límite de pago, forma de pago 5, comprador
  o identificador extranjero, indicador de facturación por tipo, unidad de
  medida y ubicación. Las notas 33 y 34 aceptan hasta 10,000 líneas.
- **QR según la Descripción Técnica v1.6:** parámetros en minúsculas
  (`consultatimbre`, `rnccomprador`…), fecha de firma con `%20` y dos puntos
  sin codificar, código de seguridad con la tabla de caracteres reservados y QR
  versión 8 cuando cabe. **Cambio visible:** cambia el texto de la URL; la
  consulta de la DGII no distingue mayúsculas.
- **Leyendas oficiales** de envío diferido y de contingencia (`contingencia:
  true`), unidad de medida por su abreviatura y municipio y provincia por su
  nombre en el PDF.
- **15 días hábiles para subsanar** (Ley 107-13, art. 20), con `feriados` en la
  cola, y plazos de contingencia del Instructivo de la DGII
  (`plazosContingencia`). **Cambio visible:** `subsanarAntesDe` ahora termina
  más tarde.
- **Formatos 606, 607 y 608 como la herramienta de la DGII:** líneas en CR+LF,
  tipo de ingreso del 607 en una posición y el 608 sin e-NCF (se anulan con la
  ANECF). **Cambio visible** en el TXT.
- **Aprobación comercial:** no se arma para los tipos 32, 41, 43, 46 y 47.

### 2.7.1
- **QR confirmado por la DGII:** la DGII respondió que el QR debe contener
  `RncEmisor`, `ENCF` y `RncComprador`. El motor ya los ponía con esos nombres;
  ahora hay pruebas para cada tipo con RNC del comprador y para el consumo de
  RD$250,000 o más. El pendiente del QR se reduce a la URL base y los demás
  parámetros.

### 2.7.0
- **Firma con etiquetas vacías:** un documento con un elemento vacío
  (`<Comprador/>`) salía con un resumen distinto al de la forma canónica, así
  que la firma no verificaba. Ahora el resumen usa `<Comprador></Comprador>`,
  como la C14N que calcula la DGII. Los documentos sin etiquetas vacías firman
  igual que antes, byte por byte.
- **RFCE sin comprador:** el XSD del RFCE pide siempre el bloque `Comprador`.
  `convertECF32ToRFCE` lo agrega vacío cuando la factura de consumo no trae
  datos del comprador; antes ese RFCE no pasaba el XSD.
- **Reglas de cada tipo sacadas de los XSD oficiales:** `REGLAS_XSD_POR_TIPO`
  dice qué lleva cada tipo (por ejemplo, el 43 no lleva comprador, el 41 y el
  47 llevan retención por ítem, el 47 no lleva `RNCComprador` y el 46 solo
  usa la tasa 0 %). `validarECFAntesDeEnviar` las revisa, junto con las listas
  cerradas, los largos de texto, el formato de los montos y del teléfono, el
  máximo de 1000 ítems y el largo de `NCFModificado`.
- **Ejemplos por tipo corregidos:** `ecfDeEjemplo` arma cada tipo como pide su
  XSD. Los diez tipos, el RFCE, la aprobación comercial, el acuse y la anulación
  pasan sus XSD oficiales con `xmllint`. Los XSD de la DGII usan expresiones de
  .NET, así que para revisarlos con libxml2 se cambió `(?:` por `(`, se quitó un
  espacio de más en un nombre de tipo y se dejó pasar la firma en `xs:any`.
- **Pendiente cerrado:** el NCF de 11 caracteres en los formatos (Aviso 13-18).

### 2.6.0
- **Formatos 606 y 607:** `generarFormato606` y `generarFormato607` con los 23
  campos de los Anexos A y B de la NG 07-2018, sus tablas, cálculos, errores y
  avisos por línea.
- **TXT de los tres formatos:** el 606, el 607 y ahora el 608 devuelven el TXT
  con encabezado y campos separados por pipe, como dicen los anexos.
- **Formatos de e-CF contrastados** con los documentos de la DGII:
  - Aprobación comercial: monto con dos decimales exactos (antes `1500` salía
    sin decimales y no pasaba el XSD), fecha real y motivo de hasta 250
    caracteres.
  - Acuse de recibo: `CodigoMotivoNoRecibido` en los tipos, obligatorio cuando
    no se recibe y fuera cuando se recibe; `RNCComprador` es el del receptor.
  - Anulación: nuevo `crearAnulacionENCF` que arma el ANECF.
  - RFCE: rechaza facturas de consumo de RD$250,000 o más.
- **Pendientes cerrados:** el TXT de los formatos, el monto de RD$250,000 y los
  formatos 606 y 607 vigentes.

### 2.5.0
- **Formato 608:** `generarFormato608` arma el envío de comprobantes anulados
  de un período, con los 10 tipos de anulación, el límite de 4,999 registros,
  la fecha límite del día 15 y errores por línea. Sigue el instructivo de la
  DGII de febrero 2019.
- Piezas comunes para los formatos de envío: período, fechas, remitente y
  nombre de archivo.
- **Pendientes:** el TXT de los formatos, los e-NCF en el 608 y los formatos
  606 y 607 vigentes.

### 2.4.0
- **Cola de envíos:** `firmadoEn` y dos alertas nuevas en `revisarPlazosDGII`,
  `envioPorVencer` y `envioFueraDePlazo`, para el plazo de 72 horas de envío
  en contingencia por falta de conectividad.
- `leerFechaHoraFirma` convierte la fecha de firma (hora de RD) a epoch ms.
- **Base normativa:** revisada contra la Guía del Contribuyente núm. 6, las
  guías básicas de Emisor Electrónico y de Proveedor de Servicios, y el paso a
  paso de consulta de NCF y e-NCF. Se agregan el estado Anulado, la
  representación impresa de ejemplo, la consulta pública y la custodia por
  proveedores, y se actualiza la lista de pendientes.

### 2.3.0
- **Base normativa:** sección nueva con cada comportamiento y su norma, y la
  lista de lo que queda pendiente de validar.
- **Factura impresa:** "E" a la izquierda del ítem exento, código del ítem,
  leyenda de original o copia (opción `copia`) y fecha del e-NCF modificado en
  las notas (Decreto 254-06, arts. 8 y 9).
- **Validación previa:** `FechaVencimientoSecuencia` obligatoria salvo en 32 y
  34, secuencia vencida como error y vencimiento fuera de rango como advertencia.
- **Cola de envíos:** `enProcesoDesde`, `aceptadoCondicionalEn`,
  `subsanarAntesDe` y `revisarPlazosDGII` para los plazos de 24 horas y 15 días.
- El tipo 46 se llama "Exportación Electrónico", como en las guías de la DGII.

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
