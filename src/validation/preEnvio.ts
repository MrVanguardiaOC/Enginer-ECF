import Transformer from '../transformers';
import {
  isSummaryInvoice,
  parseMontoTotal,
  SUMMARY_INVOICE_LIMIT,
} from '../utils/isSummaryInvoice';
import { desglosarENCF } from './encf';
import { validarRNCoCedula } from './identificadores';
import { tieneDoctype } from '../utils/xmlSeguro';
import { ECF_FIELD_MAX_LENGTHS } from '../utils/limitEcfFieldLengths';
import { Nodo, comoLista, hijo, leerFecha, texto } from './nodosXml';
import { OpcionesCuadreTotales, revisarCuadreTotales } from './cuadreTotales';
import {
  esCodigoUbicacion,
  esUnidadMedida,
  tipoUbicacion,
} from '../tablas/codificacion';
import {
  LARGOS_NCF_MODIFICADO,
  maximoItemsPorTipo,
  PATRON_MONTO_XSD,
  PATRON_TELEFONO_XSD,
  REGLAS_XSD_POR_TIPO,
  VALORES_XSD,
} from './estructuraXSD';

/**
 * Validaciones de un e-CF antes de enviarlo a la DGII o al receptor.
 *
 * No reemplazan la validación de la DGII (el XSD y sus reglas de negocio):
 * atrapan antes los errores comunes que hacen que un envío se rechace y
 * gaste un e-NCF, sin llamar a ningún servicio.
 */

/** Gravedad de un hallazgo. Un error impide enviar; una advertencia no. */
export type GravedadProblema = 'error' | 'advertencia';

/** Un hallazgo de `validarECFAntesDeEnviar`. */
export interface ProblemaValidacion {
  gravedad: GravedadProblema;
  /** Campo del XML, por ejemplo `Encabezado/IdDoc/eNCF`. */
  campo: string;
  mensaje: string;
}

/** Cómo se envía el documento según su tipo y monto. */
export type DestinoEnvio =
  /** e-CF completo con `sendElectronicDocument`. */
  | 'ECF'
  /** Factura de consumo menor de RD$250,000: resumen RFCE con `sendSummary`. */
  | 'RFCE';

/** Resultado de `validarECFAntesDeEnviar`. */
export interface ResultadoValidacionECF {
  /** `true` cuando no hay ningún error (puede haber advertencias). */
  valido: boolean;
  errores: ProblemaValidacion[];
  advertencias: ProblemaValidacion[];
  /** Cómo enviarlo, cuando el tipo y el monto se pudieron leer. */
  destino?: DestinoEnvio;
  /** Nombre del archivo que pide la DGII (RNC + e-NCF + `.xml`), si se pudo armar. */
  nombreArchivo?: string;
}

/** Opciones de `validarECFAntesDeEnviar`. */
export interface OpcionesValidacionECF {
  /** Exigir que el XML ya venga firmado. Por defecto `false`. */
  requiereFirma?: boolean;
  /** Fecha de referencia para revisar fechas futuras. Por defecto, ahora. */
  ahora?: Date;
  /**
   * Cuadre de ítems y totales (`revisarCuadreTotales`). Por defecto se
   * revisa con sus opciones por defecto; `false` lo apaga.
   */
  cuadre?: OpcionesCuadreTotales | false;
}

/**
 * Recorre el e-CF y marca los textos más largos de lo que acepta el XSD
 * (`ECF_FIELD_MAX_LENGTHS`). `limitEcfFieldLengths` los recorta antes de
 * firmar.
 */
const revisarLargos = (
  nodo: unknown,
  ruta: string,
  error: (campo: string, mensaje: string) => void,
  firmado: boolean
): void => {
  if (Array.isArray(nodo)) {
    nodo.forEach((n, i) =>
      revisarLargos(n, `${ruta}[${i + 1}]`, error, firmado)
    );
    return;
  }
  if (!nodo || typeof nodo !== 'object') return;
  for (const [clave, valor] of Object.entries(
    nodo as Record<string, unknown>
  )) {
    if (clave.startsWith('_') || clave === 'Signature') continue;
    const campo = ruta ? `${ruta}/${clave}` : clave;
    const maximo = ECF_FIELD_MAX_LENGTHS[clave];
    if (maximo !== undefined) {
      for (const v of comoLista(valor)) {
        const t = texto(v);
        if (t !== undefined && Array.from(t).length > maximo) {
          error(
            campo,
            firmado
              ? `${clave} tiene ${Array.from(t).length} caracteres y el XSD acepta hasta ${maximo}; ya está firmado, así que hay que recortarlo y firmar de nuevo`
              : `${clave} tiene ${Array.from(t).length} caracteres y el XSD acepta hasta ${maximo}; Signature.signXml lo recorta al firmar (o usa limitEcfFieldLengths)`
          );
        }
      }
      continue;
    }
    revisarLargos(valor, campo, error, firmado);
  }
};

/** Tipos cuyo XSD no tiene `Retencion` en los ítems. */
const TIPOS_SIN_RETENCION_EN_ITEM: readonly number[] = [32, 43, 44, 45, 46];

/** Tipos cuya secuencia no vence (Guía 5 de la DGII). */
const TIPOS_SIN_VENCIMIENTO: readonly number[] = [32, 34];

/** Medianoche de hoy en República Dominicana (UTC-4, sin horario de verano). */
const hoyEnRD = (ahora: Date): Date => {
  const rd = new Date(ahora.getTime() - 4 * 60 * 60 * 1000);
  return new Date(
    Date.UTC(rd.getUTCFullYear(), rd.getUTCMonth(), rd.getUTCDate())
  );
};

/**
 * Revisa un e-CF (XML) antes de enviarlo.
 *
 * Errores:
 * - El XML no se puede leer o su raíz no es `<ECF>`.
 * - Falta `TipoeCF`, `eNCF`, `RNCEmisor`, `FechaEmision` o `MontoTotal`.
 * - El e-NCF no tiene la forma `E` + tipo + 10 dígitos, o su tipo no
 *   coincide con `TipoeCF`.
 * - `RNCEmisor` o `RNCComprador` no tienen 9 u 11 dígitos.
 * - `FechaEmision` no es una fecha real en formato `DD-MM-YYYY`.
 * - `MontoTotal` no es un número o es negativo.
 * - No hay ningún `<Item>` en `DetallesItems`.
 * - Una factura de crédito fiscal (31) sin `RNCComprador`.
 * - Una factura de consumo (32) de RD$250,000 o más sin identificación del
 *   comprador.
 * - Falta `FechaVencimientoSecuencia` en un tipo que no sea 32 ni 34, no es
 *   una fecha real o ya venció a la fecha de emisión.
 * - Falta la firma, cuando se pide `requiereFirma`.
 * - El XML trae `<!DOCTYPE>` o `<!ENTITY>`.
 * - Una nota de débito (33) o crédito (34) sin `NCFModificado` o
 *   `FechaNCFModificado`, o con una fecha modificada posterior a la nota.
 * - Una nota de crédito (34) sin `IndicadorNotaCredito`, o con un valor que
 *   no cuadra con los días pasados (1 si pasan de 30 días calendario).
 *
 * Advertencias:
 * - El RNC o la cédula no pasan el dígito verificador (hay números viejos
 *   válidos que no lo pasan).
 * - `FechaEmision` es una fecha futura.
 * - Un tipo 32 o 34 trae `FechaVencimientoSecuencia`, o la fecha pasa del
 *   31 de diciembre del año siguiente a la emisión.
 * - Una factura de consumo de RD$250,000 o más sin nombre del comprador.
 * - Una nota de crédito de más de 30 días, que ya no rebaja el ITBIS.
 *
 * Además revisa los campos condicionales del Formato e-CF v1.0 (fecha límite
 * de pago, otra moneda, códigos de provincia, municipio y unidad de medida) y
 * el cuadre de los ítems con los totales (`revisarCuadreTotales`).
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesValidacionECF`
 */
export const validarECFAntesDeEnviar = (
  xml: string,
  opciones: OpcionesValidacionECF = {}
): ResultadoValidacionECF => {
  const errores: ProblemaValidacion[] = [];
  const advertencias: ProblemaValidacion[] = [];
  const error = (campo: string, mensaje: string) =>
    errores.push({ gravedad: 'error', campo, mensaje });
  const advertencia = (campo: string, mensaje: string) =>
    advertencias.push({ gravedad: 'advertencia', campo, mensaje });
  const resultado = (
    extra: Partial<ResultadoValidacionECF> = {}
  ): ResultadoValidacionECF => ({
    valido: errores.length === 0,
    errores,
    advertencias,
    ...extra,
  });

  if (tieneDoctype(xml)) {
    error(
      'ECF',
      'El XML trae una declaración DOCTYPE o ENTITY, que la DGII no acepta'
    );
    return resultado();
  }

  let json: Record<string, unknown>;
  try {
    json = new Transformer().xml2Json<Record<string, unknown>>(xml);
  } catch {
    error('ECF', 'El XML no se puede leer: revisa que esté bien formado');
    return resultado();
  }

  const ecf = json?.ECF as Nodo;
  if (!ecf) {
    error('ECF', 'La raíz del documento debe ser <ECF>');
    return resultado();
  }

  const encabezado = hijo(ecf, 'Encabezado');
  const idDoc = hijo(encabezado, 'IdDoc');
  const emisor = hijo(encabezado, 'Emisor');
  const comprador = hijo(encabezado, 'Comprador');
  const totales = hijo(encabezado, 'Totales');

  // Tipo y e-NCF
  const tipoTexto = texto(idDoc?.TipoeCF);
  const encfTexto = texto(idDoc?.eNCF);
  if (!tipoTexto) error('Encabezado/IdDoc/TipoeCF', 'Falta el tipo de e-CF');
  if (!encfTexto) error('Encabezado/IdDoc/eNCF', 'Falta el e-NCF');

  const encf = encfTexto ? desglosarENCF(encfTexto) : undefined;
  if (encfTexto && !encf) {
    error(
      'Encabezado/IdDoc/eNCF',
      `El e-NCF ${encfTexto} no es válido: debe ser E + tipo de 2 dígitos + secuencia de 10 dígitos`
    );
  }
  if (encf && tipoTexto && Number(tipoTexto) !== encf.tipo) {
    error(
      'Encabezado/IdDoc/TipoeCF',
      `TipoeCF es ${tipoTexto} pero el e-NCF ${encf.encf} es de tipo ${encf.tipo}`
    );
  }
  const tipo = encf?.tipo ?? (tipoTexto ? Number(tipoTexto) : undefined);

  // Emisor
  const rncEmisorTexto = texto(emisor?.RNCEmisor);
  let rncEmisor: string | undefined;
  if (!rncEmisorTexto) {
    error('Encabezado/Emisor/RNCEmisor', 'Falta el RNC del emisor');
  } else {
    const id = validarRNCoCedula(rncEmisorTexto);
    if (!id.formatoValido) {
      error(
        'Encabezado/Emisor/RNCEmisor',
        `El RNC del emisor ${rncEmisorTexto} debe tener 9 u 11 dígitos`
      );
    } else {
      rncEmisor = id.numero;
      if (!id.digitoValido) {
        advertencia(
          'Encabezado/Emisor/RNCEmisor',
          `El RNC del emisor ${id.numero} no pasa el dígito verificador`
        );
      }
    }
  }

  const fechaTexto = texto(emisor?.FechaEmision);
  let fechaEmision: Date | undefined;
  if (!fechaTexto) {
    error('Encabezado/Emisor/FechaEmision', 'Falta la fecha de emisión');
  } else {
    const fecha = leerFecha(fechaTexto);
    fechaEmision = fecha;
    if (!fecha) {
      error(
        'Encabezado/Emisor/FechaEmision',
        `La fecha de emisión ${fechaTexto} debe ser una fecha real en formato DD-MM-YYYY`
      );
    } else if (
      fecha.getTime() > hoyEnRD(opciones.ahora ?? new Date()).getTime()
    ) {
      advertencia(
        'Encabezado/Emisor/FechaEmision',
        `La fecha de emisión ${fechaTexto} es futura`
      );
    }
  }

  // Vencimiento de la secuencia. Vale hasta el 31 de diciembre del año
  // siguiente a la autorización y no aplica a facturas de consumo (32) ni a
  // notas de crédito (34). Guía 5 de la DGII y Guía Informativa sobre NCF, §6.
  const vencimientoTexto = texto(idDoc?.FechaVencimientoSecuencia);
  const campoVencimiento = 'Encabezado/IdDoc/FechaVencimientoSecuencia';
  if (tipo !== undefined && TIPOS_SIN_VENCIMIENTO.includes(tipo)) {
    if (vencimientoTexto) {
      advertencia(
        campoVencimiento,
        `El tipo ${tipo} no lleva fecha de vencimiento de la secuencia; la DGII la ignora o la rechaza`
      );
    }
  } else if (tipo !== undefined && !vencimientoTexto) {
    error(
      campoVencimiento,
      `Falta la fecha de vencimiento de la secuencia, obligatoria en el tipo ${tipo}`
    );
  } else if (vencimientoTexto) {
    const vencimiento = leerFecha(vencimientoTexto);
    if (!vencimiento) {
      error(
        campoVencimiento,
        `La fecha de vencimiento ${vencimientoTexto} debe ser una fecha real en formato DD-MM-YYYY`
      );
    } else if (fechaEmision) {
      if (fechaEmision.getTime() > vencimiento.getTime()) {
        error(
          campoVencimiento,
          `La secuencia venció el ${vencimientoTexto} y la fecha de emisión es ${fechaTexto}: pide una secuencia nueva`
        );
      }
      const limite = Date.UTC(fechaEmision.getUTCFullYear() + 1, 11, 31);
      if (vencimiento.getTime() > limite) {
        advertencia(
          campoVencimiento,
          `La fecha de vencimiento ${vencimientoTexto} pasa del 31 de diciembre del año siguiente a la emisión; revisa que sea la que dio la DGII`
        );
      }
    }
  }

  // Comprador
  const rncCompradorTexto = texto(comprador?.RNCComprador);
  const idExtranjero = texto(comprador?.IdentificadorExtranjero);
  if (rncCompradorTexto) {
    const id = validarRNCoCedula(rncCompradorTexto);
    if (!id.formatoValido) {
      error(
        'Encabezado/Comprador/RNCComprador',
        `El RNC o cédula del comprador ${rncCompradorTexto} debe tener 9 u 11 dígitos`
      );
    } else if (!id.digitoValido) {
      advertencia(
        'Encabezado/Comprador/RNCComprador',
        `El RNC o cédula del comprador ${id.numero} no pasa el dígito verificador`
      );
    }
  }
  if (tipo === 31 && !rncCompradorTexto) {
    error(
      'Encabezado/Comprador/RNCComprador',
      'Una factura de crédito fiscal (31) necesita el RNC del comprador'
    );
  }

  // Estructura del tipo según su XSD oficial (v1.0)
  const reglas = tipo !== undefined ? REGLAS_XSD_POR_TIPO[tipo] : undefined;
  if (reglas) {
    const presencia = (
      campo: string,
      regla: string,
      existe: boolean,
      nombre: string
    ) => {
      if (regla === 'obligatorio' && !existe) {
        error(campo, `El tipo ${tipo} necesita ${nombre} (XSD e-CF ${tipo})`);
      } else if (regla === 'no-aplica' && existe) {
        error(
          campo,
          `El tipo ${tipo} no lleva ${nombre}: su XSD no lo tiene y la DGII lo rechaza`
        );
      }
    };
    presencia(
      'Encabezado/Comprador',
      reglas.comprador,
      comprador !== undefined,
      'el bloque Comprador'
    );
    if (tipo !== 31) {
      presencia(
        'Encabezado/Comprador/RNCComprador',
        reglas.rncComprador,
        rncCompradorTexto !== undefined,
        'RNCComprador'
      );
    }
    presencia(
      'Encabezado/Comprador/RazonSocialComprador',
      reglas.razonSocialComprador,
      texto(comprador?.RazonSocialComprador) !== undefined,
      'RazonSocialComprador'
    );
    presencia(
      'Encabezado/IdDoc/TipoIngresos',
      reglas.tipoIngresos,
      texto(idDoc?.TipoIngresos) !== undefined,
      'TipoIngresos'
    );
    presencia(
      'Encabezado/IdDoc/TipoPago',
      reglas.tipoPago,
      texto(idDoc?.TipoPago) !== undefined,
      'TipoPago'
    );
    presencia(
      'Encabezado/IdDoc/IndicadorMontoGravado',
      reglas.indicadorMontoGravado,
      texto(idDoc?.IndicadorMontoGravado) !== undefined,
      'IndicadorMontoGravado'
    );
    for (const campo of reglas.totalesNoPermitidos) {
      if (totales?.[campo] !== undefined) {
        error(
          `Encabezado/Totales/${campo}`,
          `El tipo ${tipo} no lleva ${campo} en los totales (XSD e-CF ${tipo})`
        );
      }
    }
  }

  // Valores de lista según los XSD
  const revisarLista = (
    campo: string,
    valor: string | undefined,
    lista: readonly string[]
  ) => {
    if (valor !== undefined && !lista.includes(valor)) {
      error(
        campo,
        `${valor} no es un valor válido; el XSD acepta ${lista.join(', ')}`
      );
    }
  };
  revisarLista(
    'Encabezado/IdDoc/TipoIngresos',
    texto(idDoc?.TipoIngresos),
    VALORES_XSD.TipoIngresos
  );
  revisarLista(
    'Encabezado/IdDoc/TipoPago',
    texto(idDoc?.TipoPago),
    VALORES_XSD.TipoPago
  );
  revisarLista(
    'Encabezado/IdDoc/IndicadorMontoGravado',
    texto(idDoc?.IndicadorMontoGravado),
    VALORES_XSD.IndicadorMontoGravado
  );
  revisarLista(
    'Encabezado/IdDoc/IndicadorEnvioDiferido',
    texto(idDoc?.IndicadorEnvioDiferido),
    VALORES_XSD.IndicadorEnvioDiferido
  );
  for (const forma of comoLista(hijo(idDoc, 'TablaFormasPago')?.FormaDePago)) {
    revisarLista(
      'Encabezado/IdDoc/TablaFormasPago/FormaDePago/FormaPago',
      texto((forma as Nodo)?.FormaPago),
      VALORES_XSD.FormaPago
    );
  }
  revisarLista(
    'Encabezado/OtraMoneda/TipoMoneda',
    texto(hijo(encabezado, 'OtraMoneda')?.TipoMoneda),
    VALORES_XSD.TipoMoneda
  );

  // Teléfonos y textos con largo máximo del XSD
  for (const tel of comoLista(
    hijo(emisor, 'TablaTelefonoEmisor')?.TelefonoEmisor
  )) {
    const t = texto(tel);
    if (t !== undefined && !PATRON_TELEFONO_XSD.test(t)) {
      error(
        'Encabezado/Emisor/TablaTelefonoEmisor/TelefonoEmisor',
        `El teléfono ${t} debe tener la forma 809-555-0100`
      );
    }
  }
  // Firmado, un texto largo ya no se puede recortar sin romper la firma: es
  // un error. Sin firmar, Signature.signXml lo recorta solo: es un aviso.
  revisarLargos(
    ecf,
    '',
    ecf.Signature ? error : advertencia,
    Boolean(ecf.Signature)
  );

  // Totales
  const montoTexto = texto(totales?.MontoTotal);
  const monto = parseMontoTotal(montoTexto);
  if (montoTexto === undefined) {
    error('Encabezado/Totales/MontoTotal', 'Falta el monto total');
  } else if (monto === undefined) {
    error(
      'Encabezado/Totales/MontoTotal',
      `El monto total ${montoTexto} no es un número`
    );
  } else if (monto < 0) {
    error(
      'Encabezado/Totales/MontoTotal',
      'El monto total no puede ser negativo'
    );
  }
  if (
    montoTexto !== undefined &&
    monto !== undefined &&
    monto >= 0 &&
    !PATRON_MONTO_XSD.test(montoTexto)
  ) {
    error(
      'Encabezado/Totales/MontoTotal',
      `El monto total ${montoTexto} debe tener hasta 16 enteros y hasta 2 decimales, sin comas ni signos`
    );
  }

  let destino: DestinoEnvio | undefined;
  if (tipo !== undefined && monto !== undefined) {
    const encfParaRuta = encf?.encf ?? `E${tipo}`;
    destino = isSummaryInvoice(encfParaRuta, monto) ? 'RFCE' : 'ECF';
    if (tipo === 32 && monto >= SUMMARY_INVOICE_LIMIT) {
      if (!rncCompradorTexto && !idExtranjero) {
        error(
          'Encabezado/Comprador',
          'Una factura de consumo de RD$250,000 o más necesita el RNC, la cédula o el identificador extranjero del comprador'
        );
      }
      if (!texto(comprador?.RazonSocialComprador)) {
        advertencia(
          'Encabezado/Comprador/RazonSocialComprador',
          'Una factura de consumo de RD$250,000 o más debe llevar el nombre del comprador'
        );
      }
    }
  }

  // Notas de débito (33) y de crédito (34)
  if (tipo === 33 || tipo === 34) {
    const referencia = hijo(ecf, 'InformacionReferencia');
    const ncfModificado = texto(referencia?.NCFModificado);
    const fechaModTexto = texto(referencia?.FechaNCFModificado);
    const nombre = tipo === 33 ? 'nota de débito (33)' : 'nota de crédito (34)';
    if (!ncfModificado) {
      error(
        'InformacionReferencia/NCFModificado',
        `Una ${nombre} debe indicar el comprobante que modifica`
      );
    } else if (/^E/i.test(ncfModificado) && !desglosarENCF(ncfModificado)) {
      error(
        'InformacionReferencia/NCFModificado',
        `El comprobante modificado ${ncfModificado} no es un e-NCF válido`
      );
    }
    if (
      ncfModificado &&
      !LARGOS_NCF_MODIFICADO.includes(ncfModificado.length)
    ) {
      error(
        'InformacionReferencia/NCFModificado',
        `El comprobante modificado ${ncfModificado} tiene ${ncfModificado.length} caracteres: debe ser un e-NCF de 13, un NCF de 11 o un NCF viejo de 19`
      );
    }
    revisarLista(
      'InformacionReferencia/CodigoModificacion',
      texto(referencia?.CodigoModificacion),
      VALORES_XSD.CodigoModificacion
    );
    let fechaMod: Date | undefined;
    if (!fechaModTexto) {
      error(
        'InformacionReferencia/FechaNCFModificado',
        `Una ${nombre} debe indicar la fecha del comprobante que modifica`
      );
    } else {
      fechaMod = leerFecha(fechaModTexto);
      if (!fechaMod) {
        error(
          'InformacionReferencia/FechaNCFModificado',
          `La fecha ${fechaModTexto} debe ser una fecha real en formato DD-MM-YYYY`
        );
      } else if (fechaEmision && fechaMod.getTime() > fechaEmision.getTime()) {
        error(
          'InformacionReferencia/FechaNCFModificado',
          'El comprobante modificado no puede tener fecha posterior a la nota'
        );
      }
    }

    // Nota de crédito: el indicador dice si pasaron más de 30 días calendario
    // desde la emisión del comprobante afectado. Formato e-CF v1.0, campo 5
    // (IndicadorNotaCredito): 0 si son 30 días calendario o menos, 1 si son
    // más; con 1 la nota no tiene derecho a rebajar el ITBIS. El Informe
    // Técnico de e-CF, §10, lo apoya en los arts. 8 y 28 del Reglamento
    // 293-11: pasados 30 días se restituye el precio sin el ITBIS.
    if (tipo === 34) {
      const indicador = texto(idDoc?.IndicadorNotaCredito);
      if (indicador === undefined) {
        error(
          'Encabezado/IdDoc/IndicadorNotaCredito',
          'Una nota de crédito debe llevar IndicadorNotaCredito (0 hasta 30 días, 1 si pasan de 30)'
        );
      } else if (indicador !== '0' && indicador !== '1') {
        error(
          'Encabezado/IdDoc/IndicadorNotaCredito',
          `IndicadorNotaCredito debe ser 0 o 1, no ${indicador}`
        );
      } else if (fechaMod && fechaEmision) {
        const dias = Math.round(
          (fechaEmision.getTime() - fechaMod.getTime()) / 86_400_000
        );
        const esperado = dias > 30 ? '1' : '0';
        if (indicador !== esperado) {
          error(
            'Encabezado/IdDoc/IndicadorNotaCredito',
            `Pasaron ${dias} días desde el comprobante modificado, así que IndicadorNotaCredito debe ser ${esperado}`
          );
        } else if (esperado === '1') {
          advertencia(
            'Encabezado/IdDoc/IndicadorNotaCredito',
            `Pasaron ${dias} días desde el comprobante modificado: esta nota de crédito no rebaja el ITBIS`
          );
        }
      }
    }
  }

  // Detalle
  const items = hijo(ecf, 'DetallesItems')?.Item;
  const cantidadItems = Array.isArray(items) ? items.length : items ? 1 : 0;
  if (cantidadItems === 0) {
    error('DetallesItems/Item', 'El e-CF debe tener al menos un ítem');
  }
  const maximoItems = maximoItemsPorTipo(tipo);
  if (cantidadItems > maximoItems) {
    error(
      'DetallesItems/Item',
      `El e-CF tiene ${cantidadItems} ítems; el XSD del tipo ${tipo ?? '?'} acepta hasta ${maximoItems}`
    );
  }
  comoLista(items).forEach((item, i) => {
    const nodo = item as Nodo;
    const campo = `DetallesItems/Item[${i + 1}]`;
    for (const unidad of ['UnidadMedida', 'UnidadReferencia'] as const) {
      const codigo = texto(nodo?.[unidad]);
      if (codigo !== undefined && !esUnidadMedida(codigo)) {
        error(
          `${campo}/${unidad}`,
          `${codigo} no está en la Tabla IV de unidades de medida del Formato e-CF (códigos 1 a 62)`
        );
      }
    }
    revisarLista(
      `${campo}/IndicadorFacturacion`,
      texto(nodo?.IndicadorFacturacion),
      VALORES_XSD.IndicadorFacturacion
    );
    revisarLista(
      `${campo}/IndicadorBienoServicio`,
      texto(nodo?.IndicadorBienoServicio),
      VALORES_XSD.IndicadorBienoServicio
    );
    if (reglas?.retencionPorItem) {
      const indicador = texto(
        hijo(nodo, 'Retencion')?.IndicadorAgenteRetencionoPercepcion
      );
      if (indicador === undefined) {
        error(
          `${campo}/Retencion`,
          `En el tipo ${tipo} cada ítem lleva Retencion con IndicadorAgenteRetencionoPercepcion (XSD e-CF ${tipo})`
        );
      } else {
        revisarLista(
          `${campo}/Retencion/IndicadorAgenteRetencionoPercepcion`,
          indicador,
          VALORES_XSD.IndicadorAgenteRetencionoPercepcion
        );
        if (
          tipo === 47 &&
          texto(hijo(nodo, 'Retencion')?.MontoISRRetenido) === undefined
        ) {
          error(
            `${campo}/Retencion/MontoISRRetenido`,
            'En un pago al exterior (47) cada ítem lleva MontoISRRetenido (XSD e-CF 47)'
          );
        }
      }
    } else if (
      nodo?.Retencion !== undefined &&
      tipo !== undefined &&
      TIPOS_SIN_RETENCION_EN_ITEM.includes(tipo)
    ) {
      error(
        `${campo}/Retencion`,
        `El tipo ${tipo} no lleva Retencion en los ítems (XSD e-CF ${tipo})`
      );
    }
  });

  // Reemplazo de un comprobante de papel emitido en contingencia
  revisarReemplazoContingencia(ecf, tipo, fechaEmision, error);

  // Campos condicionales del Formato e-CF v1.0
  revisarCamposCondicionales(ecf, tipo, fechaEmision, error, advertencia);

  // Cuadre de ítems y totales (Formato e-CF v1.0, campos 92 a 138)
  // Sin ítems no hay nada que cuadrar: ese error ya está arriba
  if (opciones.cuadre !== false && cantidadItems > 0) {
    for (const p of revisarCuadreTotales(ecf, opciones.cuadre ?? {})) {
      (p.gravedad === 'error' ? errores : advertencias).push(p);
    }
  }

  // Firma
  if (opciones.requiereFirma && !ecf.Signature) {
    error('Signature', 'El e-CF no está firmado');
  }

  const nombreArchivo =
    rncEmisor && encf ? `${rncEmisor}${encf.encf}.xml` : undefined;
  return resultado({ destino, nombreArchivo });
};

/**
 * Campos que el Formato e-CF v1.0 marca como condicionales (código 2) o que
 * no corresponden a un tipo (código 0) y que la DGII revisa además del XSD.
 */
const revisarCamposCondicionales = (
  ecf: Nodo,
  tipo: number | undefined,
  fechaEmision: Date | undefined,
  error: (campo: string, mensaje: string) => void,
  advertencia: (campo: string, mensaje: string) => void
): void => {
  const encabezado = hijo(ecf, 'Encabezado');
  const idDoc = hijo(encabezado, 'IdDoc');
  const emisor = hijo(encabezado, 'Emisor');
  const comprador = hijo(encabezado, 'Comprador');

  // Fecha límite de pago (campo 10): solo y siempre en ventas a crédito
  const tipoPago = texto(idDoc?.TipoPago);
  const fechaLimiteTexto = texto(idDoc?.FechaLimitePago);
  const campoFechaLimite = 'Encabezado/IdDoc/FechaLimitePago';
  if (tipo === 43 && fechaLimiteTexto) {
    error(campoFechaLimite, 'Un gasto menor (43) no lleva FechaLimitePago');
  } else if (tipoPago === '2' && !fechaLimiteTexto && tipo !== 47) {
    error(
      campoFechaLimite,
      'Una venta a crédito (TipoPago 2) lleva FechaLimitePago (Formato e-CF campo 10)'
    );
  } else if (fechaLimiteTexto) {
    const fechaLimite = leerFecha(fechaLimiteTexto);
    if (!fechaLimite) {
      error(
        campoFechaLimite,
        `La fecha límite de pago ${fechaLimiteTexto} debe ser una fecha real en formato DD-MM-YYYY`
      );
    } else if (fechaEmision && fechaLimite.getTime() < fechaEmision.getTime()) {
      error(
        campoFechaLimite,
        'La fecha límite de pago no puede ser anterior a la fecha de emisión (Formato e-CF campo 10)'
      );
    }
    if (tipoPago !== undefined && tipoPago !== '2') {
      advertencia(
        campoFechaLimite,
        'FechaLimitePago es solo para facturas a crédito (TipoPago 2)'
      );
    }
  }

  // Formas de pago (campo 12)
  const formas = comoLista(hijo(idDoc, 'TablaFormasPago')?.FormaDePago);
  if (formas.length > 0 && (tipo === 34 || tipo === 43)) {
    error(
      'Encabezado/IdDoc/TablaFormasPago',
      `El tipo ${tipo} no lleva TablaFormasPago (Formato e-CF campo 12)`
    );
  }
  formas.forEach((f, i) => {
    if (texto((f as Nodo)?.FormaPago) === '5' && tipo !== 32) {
      error(
        `Encabezado/IdDoc/TablaFormasPago/FormaDePago[${i + 1}]/FormaPago`,
        'El pago con bonos o certificados de regalo (5) solo va en facturas de consumo (32), Formato e-CF campo 12'
      );
    }
  });

  // Envío diferido (campo 6): no corresponde a 41, 43 ni 47
  if (
    texto(idDoc?.IndicadorEnvioDiferido) !== undefined &&
    (tipo === 41 || tipo === 43 || tipo === 47)
  ) {
    error(
      'Encabezado/IdDoc/IndicadorEnvioDiferido',
      `El tipo ${tipo} no lleva IndicadorEnvioDiferido (Formato e-CF campo 6)`
    );
  }

  // RNC del comprador o identificador extranjero, nunca los dos
  if (
    texto(comprador?.RNCComprador) !== undefined &&
    texto(comprador?.IdentificadorExtranjero) !== undefined
  ) {
    error(
      'Encabezado/Comprador/IdentificadorExtranjero',
      'Si va IdentificadorExtranjero, RNCComprador va en blanco (Formato e-CF, área Comprador)'
    );
  }

  // Descuentos o recargos globales: no corresponden a 43 ni 47
  if (hijo(ecf, 'DescuentosORecargos') && (tipo === 43 || tipo === 47)) {
    error(
      'DescuentosORecargos',
      `El tipo ${tipo} no lleva descuentos ni recargos globales (Formato e-CF, sección D)`
    );
  }

  // Provincia y municipio (Tabla III)
  const revisarUbicacion = (
    bloque: Nodo,
    ruta: string,
    provinciaCampo: string,
    municipioCampo: string
  ) => {
    const provincia = texto(bloque?.[provinciaCampo]);
    const municipio = texto(bloque?.[municipioCampo]);
    if (provincia !== undefined) {
      if (!esCodigoUbicacion(provincia)) {
        error(
          `${ruta}/${provinciaCampo}`,
          `${provincia} no está en la Tabla III de provincias y municipios del Formato e-CF`
        );
      } else if (tipoUbicacion(provincia) !== 'provincia') {
        advertencia(
          `${ruta}/${provinciaCampo}`,
          `${provincia} es un código de municipio; la provincia termina en 0000`
        );
      }
    }
    if (municipio !== undefined) {
      if (!esCodigoUbicacion(municipio)) {
        error(
          `${ruta}/${municipioCampo}`,
          `${municipio} no está en la Tabla III de provincias y municipios del Formato e-CF`
        );
      } else if (
        provincia !== undefined &&
        esCodigoUbicacion(provincia) &&
        municipio.slice(0, 2) !== provincia.slice(0, 2)
      ) {
        advertencia(
          `${ruta}/${municipioCampo}`,
          `El municipio ${municipio} no es de la provincia ${provincia}`
        );
      }
    }
  };
  revisarUbicacion(emisor, 'Encabezado/Emisor', 'Provincia', 'Municipio');
  revisarUbicacion(
    comprador,
    'Encabezado/Comprador',
    'ProvinciaComprador',
    'MunicipioComprador'
  );
};

/**
 * Tipo de e-CF equivalente a cada tipo de NCF de papel (serie B), para el
 * reemplazo de contingencia: B01 → 31, B02 → 32, B03 → 33, B04 → 34,
 * B11 → 41, B13 → 43, B14 → 44, B15 → 45, B16 → 46, B17 → 47.
 */
export const TIPO_ECF_POR_TIPO_NCF: Readonly<Record<string, number>> = {
  '01': 31,
  '02': 32,
  '03': 33,
  '04': 34,
  '11': 41,
  '13': 43,
  '14': 44,
  '15': 45,
  '16': 46,
  '17': 47,
};

/**
 * `true` si el e-CF reemplaza un comprobante no electrónico emitido en
 * contingencia (`CodigoModificacion` 4). Ese e-CF se envía solo a la DGII,
 * nunca al receptor (Informe Técnico de e-CF, §19, numeral 2.3).
 */
export const esReemplazoContingencia = (xml: string): boolean =>
  /<CodigoModificacion>\s*4\s*<\/CodigoModificacion>/.test(xml);

/**
 * Informe Técnico de e-CF, §19, numeral 2.3: cada e-CF de reemplazo indica en
 * Información de Referencia el NCF de papel (`NCFModificado`), su fecha
 * (`FechaNCFModificado`) y el código 4, y su tipo corresponde al del
 * comprobante que reemplaza.
 */
const revisarReemplazoContingencia = (
  ecf: Nodo,
  tipo: number | undefined,
  fechaEmision: Date | undefined,
  error: (campo: string, mensaje: string) => void
): void => {
  const referencia = hijo(ecf, 'InformacionReferencia');
  if (texto(referencia?.CodigoModificacion) !== '4') return;
  const ncf = texto(referencia?.NCFModificado)?.toUpperCase();
  const campo = 'InformacionReferencia/NCFModificado';
  if (!ncf) {
    error(
      campo,
      'Un e-CF de reemplazo de contingencia (código 4) indica el NCF de papel que reemplaza (Informe Técnico de e-CF, §19)'
    );
  } else if (/^E/.test(ncf)) {
    error(
      campo,
      `El código 4 reemplaza un comprobante no electrónico emitido en contingencia; ${ncf} es un e-NCF`
    );
  } else {
    const m = /^B(\d{2})\d{8}$/.exec(ncf);
    const equivalente = m ? TIPO_ECF_POR_TIPO_NCF[m[1]] : undefined;
    if (
      m &&
      equivalente !== undefined &&
      tipo !== undefined &&
      equivalente !== tipo
    ) {
      error(
        campo,
        `${ncf} es un comprobante B${m[1]}: se reemplaza con un e-CF tipo ${equivalente}, no ${tipo} (Informe Técnico de e-CF, §19, numeral 2.3)`
      );
    }
  }
  const fechaTexto = texto(referencia?.FechaNCFModificado);
  const fecha = fechaTexto ? leerFecha(fechaTexto) : undefined;
  if (!fecha) {
    error(
      'InformacionReferencia/FechaNCFModificado',
      'Un e-CF de reemplazo de contingencia lleva la fecha del comprobante de papel en DD-MM-AAAA'
    );
  } else if (fechaEmision && fecha.getTime() > fechaEmision.getTime()) {
    error(
      'InformacionReferencia/FechaNCFModificado',
      'El comprobante de papel que se reemplaza no puede tener fecha posterior al e-CF de reemplazo'
    );
  }
};
