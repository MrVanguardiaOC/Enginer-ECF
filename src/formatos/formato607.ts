import { validarRNCoCedula } from '../validation/identificadores';
import {
  ProblemaFormato,
  armarTxtFormato,
  esNumeroComprobante,
  fechaFormato,
  fechaLimiteEnvioFormato,
  leerMonto,
  montoFormato,
  nombreArchivoFormato,
  revisarMonto,
  revisarPeriodoNG0718,
  revisarRemitente,
  umbralConsumo607,
} from './comun';

/**
 * Formato de Envío de Ventas de Bienes y Servicios (607).
 *
 * Fuente: Norma General 07-2018 de la DGII, artículo 4 y Anexo B
 * (encabezado, 23 campos de detalle y la tabla de tipos de ingresos), vigente
 * desde el período de mayo 2018. El TXT lleva los campos separados por pipe.
 */

/** Tabla de tipos de ingresos (campo 5), del Anexo B. */
export const TIPOS_INGRESO_607 = {
  1: 'Ingresos por operaciones (no financieros)',
  2: 'Ingresos financieros',
  3: 'Ingresos extraordinarios',
  4: 'Ingresos por arrendamientos',
  5: 'Ingresos por venta de activo depreciable',
  6: 'Otros ingresos',
} as const;

/** Tipo de identificación del comprador (campo 2). */
export const TIPOS_IDENTIFICACION_607 = {
  1: 'RNC',
  2: 'Cédula',
  3: 'Pasaporte',
} as const;

export type TipoIngreso607 = keyof typeof TIPOS_INGRESO_607;

type Monto = number | string;

/** Montos cobrados por forma de pago (campos 17 a 23). Incluyen impuestos. */
export interface FormasCobro607 {
  efectivo?: Monto;
  chequeTransferenciaDeposito?: Monto;
  tarjeta?: Monto;
  credito?: Monto;
  bonosCertificadosRegalo?: Monto;
  permuta?: Monto;
  otras?: Monto;
}

/** Una venta, tal como la pasas. */
export interface Venta607 {
  /** 1. RNC, cédula o pasaporte del comprador. */
  identificacion: string;
  /**
   * 2. 1 RNC, 2 cédula, 3 pasaporte. Si no lo pasas, el motor lo saca del
   * largo (9 RNC, 11 cédula); un pasaporte siempre hay que indicarlo.
   */
  tipoIdentificacion?: 1 | 2 | 3;
  /** 3. NCF o e-NCF de la venta. */
  ncf: string;
  /** 4. NCF afectado, cuando la venta es una nota de débito o crédito. */
  ncfModificado?: string;
  /** 5. Tipo de ingreso, del 1 al 6. */
  tipoIngreso: number;
  /** 6. Fecha del comprobante. */
  fechaComprobante: string | Date;
  /** 7. Fecha en que un tercero te retuvo ITBIS o ISR. */
  fechaRetencion?: string | Date;
  /** 8. Monto facturado sin ITBIS ni otros impuestos. */
  montoFacturado: Monto;
  /** 9. ITBIS facturado. */
  itbisFacturado?: Monto;
  /** 10. ITBIS que te retuvo un tercero. */
  itbisRetenidoTerceros?: Monto;
  /** 11. ITBIS percibido. La norma dice que aún no está habilitado. */
  itbisPercibido?: Monto;
  /** 12. Retención de renta que te hizo un tercero. */
  retencionRentaTerceros?: Monto;
  /** 13. ISR percibido. La norma dice que aún no está habilitado. */
  isrPercibido?: Monto;
  /** 14. Impuesto selectivo al consumo. */
  impuestoSelectivo?: Monto;
  /** 15. Otros impuestos o tasas. */
  otrosImpuestos?: Monto;
  /** 16. Propina legal. */
  propinaLegal?: Monto;
  /** 17 a 23. Cobro por forma de pago, impuestos incluidos. */
  formasCobro?: FormasCobro607;
}

/** Un registro del 607 ya revisado, con los 23 campos en el orden del Anexo B. */
export interface Registro607 {
  identificacion: string;
  tipoIdentificacion: number;
  ncf: string;
  ncfModificado: string;
  tipoIngreso: number;
  fechaComprobante: string;
  fechaRetencion: string;
  montoFacturado: number;
  itbisFacturado: number;
  itbisRetenidoTerceros?: number;
  itbisPercibido?: number;
  retencionRentaTerceros?: number;
  isrPercibido?: number;
  impuestoSelectivo?: number;
  otrosImpuestos?: number;
  propinaLegal?: number;
  efectivo?: number;
  chequeTransferenciaDeposito?: number;
  tarjeta?: number;
  credito?: number;
  bonosCertificadosRegalo?: number;
  permuta?: number;
  otras?: number;
}

/** Resultado de `generarFormato607`. */
export interface Formato607 {
  encabezado: {
    rncOCedula: string;
    periodo: string;
    cantidadRegistros: number;
  };
  registros: Registro607[];
  /** Si hay errores, no se debe enviar. */
  errores: ProblemaFormato[];
  /** Cosas para revisar que no impiden armar el archivo. */
  avisos: ProblemaFormato[];
  /** Nombre del archivo, `DGII_F_607_<RNC>_<AAAAMM>.TXT`. */
  nombreArchivo: string;
  /** Día 15 del mes siguiente al período, `AAAA-MM-DD`. */
  fechaLimite?: string;
  /** El TXT con campos separados por pipe. Vacío si hay errores. */
  txt: string;
}

const opcional = (valor: number | undefined): string =>
  valor === undefined ? '' : montoFormato(valor);

const centavos = (n: number) => Math.round(n * 100);

/**
 * `true` si el comprobante es de consumo: NCF serie B tipo 02 o e-NCF tipo 32.
 */
const esConsumo = (ncf: string): boolean =>
  /^B02\d{8}$/.test(ncf) || /^E32\d{10}$/.test(ncf);

/**
 * Arma el Formato 607 de un período con el encabezado y los 23 campos del
 * Anexo B de la NG 07-2018, y revisa cada venta:
 *
 * - RNC (9 dígitos), cédula (11) o pasaporte del comprador, con su tipo.
 * - Tipo de ingreso del 1 al 6, NCF con forma de NCF o e-NCF, fechas reales.
 * - Montos no negativos, con dos decimales como mucho y que quepan en 12
 *   posiciones con el punto.
 * - Una retención de un tercero necesita la fecha de retención.
 * - El ITBIS y el ISR percibidos dan error porque la norma dice que no están
 *   habilitados.
 *
 * Avisa, sin impedir el archivo, cuando las formas de cobro no suman el
 * total con impuestos, y cuando una factura de consumo queda por debajo del
 * umbral del artículo 4 (RD$50,000 en mayo y junio de 2018, RD$250,000 desde
 * julio de 2018): esas van resumidas en la Oficina Virtual y no en el detalle.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`, desde 201805
 * @param ventas Ventas del período
 */
export const generarFormato607 = (
  rncOCedula: string,
  periodo: string,
  ventas: readonly Venta607[]
): Formato607 => {
  const errores: ProblemaFormato[] = [];
  const avisos: ProblemaFormato[] = [];
  const remitente = revisarRemitente(rncOCedula);
  if (remitente.error) {
    errores.push({ linea: 0, campo: 'RNC o Cédula', mensaje: remitente.error });
  }
  const errorPeriodo = revisarPeriodoNG0718(periodo);
  if (errorPeriodo) {
    errores.push({ linea: 0, campo: 'Periodo', mensaje: errorPeriodo });
  }
  if (ventas.length === 0) {
    errores.push({
      linea: 0,
      campo: 'Cantidad Registros',
      mensaje:
        'No hay registros: sin operaciones, el 607 se presenta como informativo en cero (artículo 8, párrafo II de la NG 07-2018)',
    });
  }
  const umbral = errorPeriodo ? undefined : umbralConsumo607(periodo);

  const vistos = new Map<string, number>();
  const registros = ventas.map((v, i): Registro607 => {
    const linea = i + 1;
    const error = (campo: string, mensaje: string) =>
      errores.push({ linea, campo, mensaje });
    const monto = (
      campo: string,
      valor: Monto | undefined,
      obligatorio = false
    ): number | undefined => {
      if (valor === undefined || valor === null || valor === '') {
        if (obligatorio) error(campo, 'Falta el monto');
        return obligatorio ? 0 : undefined;
      }
      const problema = revisarMonto(valor);
      if (problema) {
        error(campo, problema);
        return undefined;
      }
      return leerMonto(valor);
    };

    // 1 y 2. Identificación del comprador
    let identificacion = String(v.identificacion ?? '').trim();
    let tipoIdentificacion: number = v.tipoIdentificacion ?? 0;
    if (tipoIdentificacion === 3) {
      identificacion = identificacion.toUpperCase();
      if (!/^[A-Z0-9]{1,11}$/.test(identificacion)) {
        error(
          'RNC, Cédula o Pasaporte',
          `${identificacion || '(vacío)'} no es un pasaporte de hasta 11 letras y números`
        );
      }
    } else {
      const id = validarRNCoCedula(identificacion);
      identificacion = id.numero;
      if (!id.formatoValido) {
        error(
          'RNC, Cédula o Pasaporte',
          `${v.identificacion || '(vacío)'} no es un RNC (9 dígitos) ni una cédula (11 dígitos); si es pasaporte, indica el tipo 3`
        );
      } else if (!id.digitoValido) {
        error(
          'RNC, Cédula o Pasaporte',
          `El dígito verificador de ${id.numero} no cuadra`
        );
      }
      const deducido = id.numero.length === 11 ? 2 : 1;
      if (tipoIdentificacion && tipoIdentificacion !== deducido) {
        error(
          'Tipo Identificación',
          `El tipo ${tipoIdentificacion} no corresponde a un número de ${id.numero.length} dígitos`
        );
      }
      if (!tipoIdentificacion) tipoIdentificacion = deducido;
    }
    if (![1, 2, 3].includes(tipoIdentificacion)) {
      error(
        'Tipo Identificación',
        `El tipo ${tipoIdentificacion} no existe; es 1 RNC, 2 cédula o 3 pasaporte`
      );
    }

    // 3 y 4. Comprobantes
    const ncf = String(v.ncf ?? '')
      .trim()
      .toUpperCase();
    if (!esNumeroComprobante(ncf)) {
      error(
        'Número Comprobante Fiscal',
        `${ncf || '(vacío)'} no tiene forma de NCF ni de e-NCF`
      );
    }
    const previo = vistos.get(ncf);
    if (ncf && previo !== undefined) {
      error(
        'Número Comprobante Fiscal',
        `${ncf} ya está en la línea ${previo}`
      );
    } else if (ncf) {
      vistos.set(ncf, linea);
    }
    const ncfModificado = String(v.ncfModificado ?? '')
      .trim()
      .toUpperCase();
    if (ncfModificado && !esNumeroComprobante(ncfModificado)) {
      error(
        'Número Comprobante Modificado',
        `${ncfModificado} no tiene forma de NCF ni de e-NCF`
      );
    }

    // 5. Tipo de ingreso
    if (
      !Number.isInteger(v.tipoIngreso) ||
      !(v.tipoIngreso in TIPOS_INGRESO_607)
    ) {
      error(
        'Tipo de Ingreso',
        `El código ${v.tipoIngreso} no existe; van del 1 al 6`
      );
    }

    // 6 y 7. Fechas
    const fechaComprobante = fechaFormato(v.fechaComprobante);
    if (!fechaComprobante) {
      error(
        'Fecha Comprobante',
        `${String(v.fechaComprobante)} no es una fecha real`
      );
    }
    let fechaRetencion = '';
    if (v.fechaRetencion !== undefined && v.fechaRetencion !== '') {
      fechaRetencion = fechaFormato(v.fechaRetencion) ?? '';
      if (!fechaRetencion) {
        error(
          'Fecha de Retención',
          `${String(v.fechaRetencion)} no es una fecha real`
        );
      }
    }

    // 8 a 16. Montos
    const montoFacturado =
      monto('Monto Facturado', v.montoFacturado, true) ?? 0;
    const itbisFacturado = monto('ITBIS Facturado', v.itbisFacturado) ?? 0;
    const itbisRetenidoTerceros = monto(
      'ITBIS Retenido por Terceros',
      v.itbisRetenidoTerceros
    );
    const itbisPercibido = monto('ITBIS Percibido', v.itbisPercibido);
    const retencionRentaTerceros = monto(
      'Retención Renta por Terceros',
      v.retencionRentaTerceros
    );
    const isrPercibido = monto('ISR Percibido', v.isrPercibido);
    const impuestoSelectivo = monto(
      'Impuesto Selectivo al Consumo',
      v.impuestoSelectivo
    );
    const otrosImpuestos = monto('Otros Impuestos/Tasas', v.otrosImpuestos);
    const propinaLegal = monto('Monto Propina Legal', v.propinaLegal);

    if (itbisPercibido) {
      error(
        'ITBIS Percibido',
        'La NG 07-2018 dice que este campo no está habilitado todavía'
      );
    }
    if (isrPercibido) {
      error(
        'ISR Percibido',
        'La NG 07-2018 dice que este campo no está habilitado todavía'
      );
    }
    if ((itbisRetenidoTerceros ?? 0) > itbisFacturado) {
      error(
        'ITBIS Retenido por Terceros',
        'No puede ser mayor que el ITBIS facturado'
      );
    }
    if ((itbisRetenidoTerceros || retencionRentaTerceros) && !fechaRetencion) {
      error(
        'Fecha de Retención',
        'Hay una retención de un tercero y falta la fecha en que te retuvieron'
      );
    }

    // 17 a 23. Formas de cobro
    const f = v.formasCobro ?? {};
    const efectivo = monto('Efectivo', f.efectivo);
    const chequeTransferenciaDeposito = monto(
      'Cheque/Transferencia/Depósito',
      f.chequeTransferenciaDeposito
    );
    const tarjeta = monto('Tarjeta Débito/Crédito', f.tarjeta);
    const credito = monto('Venta a Crédito', f.credito);
    const bonosCertificadosRegalo = monto(
      'Bonos o Certificados de Regalo',
      f.bonosCertificadosRegalo
    );
    const permuta = monto('Permuta', f.permuta);
    const otras = monto('Otras Formas de Ventas', f.otras);

    const totalConImpuestos =
      centavos(montoFacturado) +
      centavos(itbisFacturado) +
      centavos(impuestoSelectivo ?? 0) +
      centavos(otrosImpuestos ?? 0) +
      centavos(propinaLegal ?? 0);
    const formas = [
      efectivo,
      chequeTransferenciaDeposito,
      tarjeta,
      credito,
      bonosCertificadosRegalo,
      permuta,
      otras,
    ];
    if (formas.some((x) => x !== undefined)) {
      const sumaFormas = formas.reduce<number>(
        (s, x) => s + centavos(x ?? 0),
        0
      );
      if (sumaFormas !== totalConImpuestos) {
        avisos.push({
          linea,
          campo: 'Formas de pago',
          mensaje: `Las formas de cobro suman ${montoFormato(sumaFormas / 100)} y el total con impuestos es ${montoFormato(totalConImpuestos / 100)}`,
        });
      }
    }

    if (
      umbral !== undefined &&
      esConsumo(ncf) &&
      totalConImpuestos < umbral * 100
    ) {
      avisos.push({
        linea,
        campo: 'Número Comprobante Fiscal',
        mensaje: `Factura de consumo por debajo de RD$${umbral.toLocaleString('en-US')}: va resumida en el módulo de la Oficina Virtual, no en el detalle del 607`,
      });
    }

    return {
      identificacion,
      tipoIdentificacion,
      ncf,
      ncfModificado,
      tipoIngreso: v.tipoIngreso,
      fechaComprobante: fechaComprobante ?? '',
      fechaRetencion,
      montoFacturado,
      itbisFacturado,
      itbisRetenidoTerceros,
      itbisPercibido,
      retencionRentaTerceros,
      isrPercibido,
      impuestoSelectivo,
      otrosImpuestos,
      propinaLegal,
      efectivo,
      chequeTransferenciaDeposito,
      tarjeta,
      credito,
      bonosCertificadosRegalo,
      permuta,
      otras,
    };
  });

  const filas = registros.map((r) => [
    r.identificacion,
    String(r.tipoIdentificacion),
    r.ncf,
    r.ncfModificado,
    // Una sola posición: la herramienta toma Mid("01 - Ingresos…", 2, 1)
    String(r.tipoIngreso),
    r.fechaComprobante,
    r.fechaRetencion,
    montoFormato(r.montoFacturado),
    montoFormato(r.itbisFacturado),
    opcional(r.itbisRetenidoTerceros),
    opcional(r.itbisPercibido),
    opcional(r.retencionRentaTerceros),
    opcional(r.isrPercibido),
    opcional(r.impuestoSelectivo),
    opcional(r.otrosImpuestos),
    opcional(r.propinaLegal),
    opcional(r.efectivo),
    opcional(r.chequeTransferenciaDeposito),
    opcional(r.tarjeta),
    opcional(r.credito),
    opcional(r.bonosCertificadosRegalo),
    opcional(r.permuta),
    opcional(r.otras),
  ]);

  return {
    encabezado: {
      rncOCedula: remitente.numero,
      periodo,
      cantidadRegistros: registros.length,
    },
    registros,
    errores,
    avisos,
    nombreArchivo: nombreArchivoFormato('607', remitente.numero, periodo),
    fechaLimite: errorPeriodo ? undefined : fechaLimiteEnvioFormato(periodo),
    txt: errores.length
      ? ''
      : armarTxtFormato('607', remitente.numero, periodo, filas),
  };
};
