import { crearLectorXml } from '../utils/lectorXml';
import { getCodeSixDigitfromSignature } from '../utils/getCodeSixDigitfromSignature';
import { isSummaryInvoice } from '../utils/isSummaryInvoice';
import { TIPOS_ECF } from '../validation/encf';

/** Datos del emisor que se imprimen arriba a la izquierda. */
export interface EmisorImpresion {
  rnc: string;
  razonSocial: string;
  nombreComercial?: string;
  sucursal?: string;
  direccion?: string;
  municipio?: string;
  provincia?: string;
  telefonos: string[];
  correo?: string;
  website?: string;
}

/** Datos del comprador. En una factura de consumo pueden faltar. */
export interface CompradorImpresion {
  rnc?: string;
  identificadorExtranjero?: string;
  razonSocial?: string;
  direccion?: string;
}

/** Una línea del detalle. */
export interface ItemImpresion {
  linea: number;
  /** 1: ITBIS 18 %, 2: ITBIS 16 %, 3: ITBIS 0 %, 4: exento, 0: no facturable. */
  indicadorFacturacion?: number;
  /**
   * Código del ítem (el primero de `TablaCodigosItem`), si el emisor lo usa.
   * Decreto 254-06, art. 8.1, literal d.
   */
  codigo?: string;
  nombre: string;
  descripcion?: string;
  cantidad: number;
  unidadMedida?: string;
  precioUnitario: number;
  descuento?: number;
  recargo?: number;
  monto: number;
  /** Grados de alcohol, para el ISC de alcoholes. */
  gradosAlcohol?: number;
  /** Precio de venta al por menor (`PrecioUnitarioReferencia`). */
  precioReferencia?: number;
}

/** Un descuento o recargo global (sección D). */
export interface AjusteImpresion {
  tipo: 'descuento' | 'recargo';
  descripcion?: string;
  /** Porcentaje, cuando `TipoValor` es `%`. */
  porcentaje?: number;
  monto: number;
}

/** Totales del documento, tal como vienen en `Totales`. */
export interface TotalesImpresion {
  montoGravadoTotal?: number;
  montoExento?: number;
  totalITBIS?: number;
  totalISCEspecifico?: number;
  totalISCAdvalorem?: number;
  /** Propina legal (código 001). */
  propinaLegal?: number;
  /** Contribución al Desarrollo de las Telecomunicaciones (código 002). */
  cdt?: number;
  /** Demás impuestos adicionales que no son ISC (003 a 005). */
  otrosImpuestos?: number;
  montoImpuestoAdicional?: number;
  montoNoFacturable?: number;
  montoTotal: number;
  valorPagar?: number;
  totalITBISRetenido?: number;
  totalISRRetencion?: number;
}

/** Todo lo que lleva la representación impresa de un e-CF. */
export interface DatosImpresion {
  tipo: number;
  nombreTipo: string;
  encf: string;
  fechaEmision: string;
  /** No aplica a los tipos 32 y 34. */
  fechaVencimientoSecuencia?: string;
  /** Fecha y hora de la firma digital (`DD-MM-YYYY HH:mm:ss`). */
  fechaFirma: string;
  /** Primeros 6 caracteres del `SignatureValue`. */
  codigoSeguridad: string;
  /** `true` si se envió con envío diferido (`IndicadorEnvioDiferido` = 1). */
  envioDiferido: boolean;
  /** `true` para un e-CF 32 menor de RD$250,000 (se resume como RFCE). */
  esConsumoMenor250k: boolean;
  emisor: EmisorImpresion;
  comprador?: CompradorImpresion;
  /** Notas de débito y crédito: el e-NCF que modifican. */
  referencia?: {
    ncfModificado: string;
    fechaNCFModificado?: string;
    codigoModificacion?: string;
  };
  moneda?: { tipo: string; tipoCambio?: number };
  items: ItemImpresion[];
  /** Descuentos y recargos globales. */
  ajustes: AjusteImpresion[];
  totales: TotalesImpresion;
}

const numero = (valor: string | undefined): number | undefined => {
  if (valor === undefined) return undefined;
  const n = Number(valor.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Lee de un e-CF firmado los datos que pide la representación impresa.
 *
 * @param xmlFirmado e-CF ya firmado (con `Signature` y `FechaHoraFirma`)
 * @throws Error si el XML no es un `ECF`, no está firmado o le falta un dato obligatorio
 */
export const extraerDatosImpresion = (xmlFirmado: string): DatosImpresion => {
  const xml = crearLectorXml(xmlFirmado);
  if (xml.raiz !== 'ECF') {
    throw new Error(
      `La representación impresa se arma desde el e-CF completo (<ECF>), no desde <${xml.raiz}>`
    );
  }

  const faltan: string[] = [];
  const obligatorio = (ruta: string): string => {
    const valor = xml.texto(ruta);
    if (!valor) faltan.push(ruta);
    return valor ?? '';
  };

  const tipo = Number(obligatorio('Encabezado/IdDoc/TipoeCF'));
  const encf = obligatorio('Encabezado/IdDoc/eNCF');
  const fechaEmision = obligatorio('Encabezado/Emisor/FechaEmision');
  const rncEmisor = obligatorio('Encabezado/Emisor/RNCEmisor');
  const razonSocial = obligatorio('Encabezado/Emisor/RazonSocialEmisor');
  const montoTotal = numero(obligatorio('Encabezado/Totales/MontoTotal'));
  const fechaFirma = obligatorio('FechaHoraFirma');
  if (!xml.texto('Signature/SignatureValue')) {
    faltan.push('Signature/SignatureValue (el e-CF no está firmado)');
  }
  if (faltan.length > 0) {
    throw new Error(
      `No se puede imprimir el e-CF: faltan ${faltan.join(', ')}`
    );
  }

  const codigoSeguridad = getCodeSixDigitfromSignature(xmlFirmado) ?? '';

  const comprador: CompradorImpresion = {
    rnc: xml.texto('Encabezado/Comprador/RNCComprador'),
    identificadorExtranjero: xml.texto(
      'Encabezado/Comprador/IdentificadorExtranjero'
    ),
    razonSocial: xml.texto('Encabezado/Comprador/RazonSocialComprador'),
    direccion: xml.texto('Encabezado/Comprador/DireccionComprador'),
  };
  const hayComprador = Object.values(comprador).some(Boolean);

  const ncfModificado = xml.texto('InformacionReferencia/NCFModificado');
  const tipoMoneda = xml.texto('Encabezado/OtraMoneda/TipoMoneda');

  const items: ItemImpresion[] = xml
    .nodos('DetallesItems/Item')
    .map((nodo, i) => ({
      linea: numero(xml.texto('NumeroLinea', nodo)) ?? i + 1,
      indicadorFacturacion: numero(xml.texto('IndicadorFacturacion', nodo)),
      codigo: xml.texto('TablaCodigosItem/CodigosItem/CodigoItem', nodo),
      nombre: xml.texto('NombreItem', nodo) ?? '',
      descripcion: xml.texto('DescripcionItem', nodo),
      cantidad: numero(xml.texto('CantidadItem', nodo)) ?? 0,
      unidadMedida: xml.texto('UnidadMedida', nodo),
      precioUnitario: numero(xml.texto('PrecioUnitarioItem', nodo)) ?? 0,
      descuento: numero(xml.texto('DescuentoMonto', nodo)),
      recargo: numero(xml.texto('RecargoMonto', nodo)),
      monto: numero(xml.texto('MontoItem', nodo)) ?? 0,
      gradosAlcohol: numero(xml.texto('GradosAlcohol', nodo)),
      precioReferencia: numero(xml.texto('PrecioUnitarioReferencia', nodo)),
    }));

  const ajustes: AjusteImpresion[] = xml
    .nodos('DescuentosORecargos/DescuentoORecargo')
    .map((nodo) => ({
      tipo:
        xml.texto('TipoAjuste', nodo) === 'R'
          ? ('recargo' as const)
          : ('descuento' as const),
      descripcion: xml.texto('DescripcionDescuentooRecargo', nodo),
      porcentaje:
        xml.texto('TipoValor', nodo) === '%'
          ? numero(xml.texto('ValorDescuentooRecargo', nodo))
          : undefined,
      monto: numero(xml.texto('MontoDescuentooRecargo', nodo)) ?? 0,
    }));

  const total = (campo: string) =>
    numero(xml.texto(`Encabezado/Totales/${campo}`));
  /** Suma un campo de todos los impuestos adicionales; `undefined` si no hay ninguno. */
  const sumaImpuesto = (campo: string): number | undefined => {
    const valores = xml
      .nodos('Encabezado/Totales/ImpuestosAdicionales/ImpuestoAdicional')
      .map((nodo) => numero(xml.texto(campo, nodo)))
      .filter((v): v is number => v !== undefined);
    return valores.length
      ? Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100
      : undefined;
  };
  /** Suma `OtrosImpuestosAdicionales` de los códigos indicados. */
  const otrosDe = (codigos: readonly string[]): number | undefined => {
    const valores = xml
      .nodos('Encabezado/Totales/ImpuestosAdicionales/ImpuestoAdicional')
      .filter((nodo) => codigos.includes(xml.texto('TipoImpuesto', nodo) ?? ''))
      .map((nodo) => numero(xml.texto('OtrosImpuestosAdicionales', nodo)))
      .filter((v): v is number => v !== undefined);
    return valores.length
      ? Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100
      : undefined;
  };

  return {
    tipo,
    nombreTipo:
      TIPOS_ECF[tipo as keyof typeof TIPOS_ECF] ?? `Comprobante tipo ${tipo}`,
    encf,
    fechaEmision,
    fechaVencimientoSecuencia:
      tipo === 32 || tipo === 34
        ? undefined
        : xml.texto('Encabezado/IdDoc/FechaVencimientoSecuencia'),
    fechaFirma,
    codigoSeguridad,
    envioDiferido: xml.texto('Encabezado/IdDoc/IndicadorEnvioDiferido') === '1',
    esConsumoMenor250k: isSummaryInvoice(encf, montoTotal),
    emisor: {
      rnc: rncEmisor,
      razonSocial,
      nombreComercial: xml.texto('Encabezado/Emisor/NombreComercial'),
      sucursal: xml.texto('Encabezado/Emisor/Sucursal'),
      direccion: xml.texto('Encabezado/Emisor/DireccionEmisor'),
      municipio: xml.texto('Encabezado/Emisor/Municipio'),
      provincia: xml.texto('Encabezado/Emisor/Provincia'),
      telefonos: xml
        .nodos('Encabezado/Emisor/TablaTelefonoEmisor/TelefonoEmisor')
        .map((n) => n.textContent?.trim() ?? '')
        .filter(Boolean),
      correo: xml.texto('Encabezado/Emisor/CorreoEmisor'),
      website: xml.texto('Encabezado/Emisor/WebSite'),
    },
    comprador: hayComprador ? comprador : undefined,
    referencia: ncfModificado
      ? {
          ncfModificado,
          fechaNCFModificado: xml.texto(
            'InformacionReferencia/FechaNCFModificado'
          ),
          codigoModificacion: xml.texto(
            'InformacionReferencia/CodigoModificacion'
          ),
        }
      : undefined,
    moneda: tipoMoneda
      ? {
          tipo: tipoMoneda,
          tipoCambio: numero(xml.texto('Encabezado/OtraMoneda/TipoCambio')),
        }
      : undefined,
    items,
    ajustes,
    totales: {
      montoGravadoTotal: total('MontoGravadoTotal'),
      montoExento: total('MontoExento'),
      totalITBIS: total('TotalITBIS'),
      totalISCEspecifico: sumaImpuesto(
        'MontoImpuestoSelectivoConsumoEspecifico'
      ),
      totalISCAdvalorem: sumaImpuesto('MontoImpuestoSelectivoConsumoAdvalorem'),
      propinaLegal: otrosDe(['001']),
      cdt: otrosDe(['002']),
      otrosImpuestos: otrosDe(['003', '004', '005']),
      montoImpuestoAdicional: total('MontoImpuestoAdicional'),
      montoNoFacturable: total('MontoNoFacturable'),
      montoTotal: montoTotal ?? 0,
      valorPagar: total('ValorPagar'),
      totalITBISRetenido: total('TotalITBISRetenido'),
      totalISRRetencion: total('TotalISRRetencion'),
    },
  };
};
