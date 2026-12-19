import {
  ProblemaFormato,
  armarTxtFormato,
  codigoDosPosiciones,
  fechaFormato,
  fechaLimiteEnvioFormato,
  nombreArchivoFormato,
  revisarPeriodoNG0718,
  revisarRemitente,
} from './comun';

/**
 * Formato de Envío de Comprobantes Fiscales Anulados (608).
 *
 * Fuentes: Norma General 07-2018, artículo 5 y Anexo C (encabezado, detalle
 * y TXT separado por pipe), y el Instructivo de Llenado y Remisión del
 * Formato 608 de la DGII, febrero 2019. Rige desde el período de mayo 2018.
 */

/**
 * Tipos de anulación del 608, del 1 al 10, como los listan el Anexo C de la
 * NG 07-2018 y el instructivo de febrero 2019. La herramienta de 2015 traía
 * solo del 01 al 09, con otro orden.
 */
export const TIPOS_ANULACION_608 = {
  1: 'Deterioro de factura preimpresa',
  2: 'Errores de impresión (factura preimpresa)',
  3: 'Impresión defectuosa',
  4: 'Corrección de la información',
  5: 'Cambio de productos',
  6: 'Devolución de productos',
  7: 'Omisión de productos',
  8: 'Errores en secuencia de NCF',
  9: 'Por cese de operaciones',
  10: 'Pérdida o hurto de talonarios',
} as const;

export type TipoAnulacion608 = keyof typeof TIPOS_ANULACION_608;

/**
 * Series y tipos de NCF que acepta la herramienta de pre-validación del 608
 * de la DGII (macro `cmdValidar_Click` de la hoja de la NG 07-2018).
 */
export const SERIES_NCF_608 = ['A', 'B', 'P', 'Q'] as const;
export const TIPOS_NCF_608 = [
  '01',
  '02',
  '03',
  '04',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
] as const;

/**
 * `true` si el número tiene la forma de NCF que acepta el 608: 11
 * posiciones (serie + tipo en las posiciones 2 y 3 + 8 de secuencia) o 19
 * (formato anterior a 2019, con el tipo en las posiciones 10 y 11), de las
 * series A, B, P o Q. Los e-NCF no van en el 608: se anulan con la
 * Anulación de e-NCF (ANECF, `crearAnulacionENCF`).
 */
export const esNCFFormato608 = (ncf: string): boolean => {
  const tipos = TIPOS_NCF_608.join('|');
  return (
    new RegExp(`^[ABPQ](${tipos})\\d{8}$`).test(ncf) ||
    new RegExp(`^[ABPQ]\\d{8}(${tipos})\\d{8}$`).test(ncf)
  );
};

/** Máximo de registros por envío del 608, según el instructivo. */
export const MAXIMO_REGISTROS_608 = 4999;

/** Un comprobante anulado, tal como lo pasas. */
export interface Anulado608 {
  /** Número de comprobante fiscal que se anula. */
  ncf: string;
  /**
   * Fecha del campo "Fecha Comprobante": el Anexo C dice que es la fecha en
   * que se anuló el NCF. `AAAAMMDD`, `DD-MM-AAAA`, `AAAA-MM-DD` o `Date`.
   */
  fecha: string | Date;
  /** Razón de la anulación, del 1 al 10. */
  tipoAnulacion: number;
}

/** Un registro del 608 ya revisado, en el orden de columnas de la herramienta. */
export interface Registro608 {
  /** 1. Número de comprobante fiscal. */
  ncf: string;
  /** 2. Fecha de comprobante, `AAAAMMDD`. */
  fechaComprobante: string;
  /** 3. Tipo de anulación, del 1 al 10. */
  tipoAnulacion: number;
}

/** Resultado de `generarFormato608`. */
export interface Formato608 {
  encabezado: {
    rncOCedula: string;
    periodo: string;
    cantidadRegistros: number;
  };
  registros: Registro608[];
  /** Si hay errores, no se debe enviar. */
  errores: ProblemaFormato[];
  /** Nombre del TXT que genera la herramienta de la DGII. */
  nombreArchivo: string;
  /** Día 15 del mes siguiente al período, `AAAA-MM-DD`. */
  fechaLimite?: string;
  /**
   * Filas separadas por tabulador, en el orden de columnas de la "Herramienta
   * de Envío Formato 608", para pegarlas en el detalle si usas la herramienta.
   */
  planilla: string;
  /**
   * El TXT del Anexo C: encabezado `608|RNC|AAAAMM|cantidad` y una línea
   * `NCF|AAAAMMDD|tipo` por registro. Vacío si hay errores.
   */
  txt: string;
}

/**
 * Arma el Formato 608 de un período y revisa cada registro con las reglas de
 * la norma y del instructivo: período `AAAAMM` desde 201805, RNC o cédula del
 * remitente, fecha `AAAAMMDD`, tipo de anulación del 1 al 10 y no más de
 * 4,999 registros. Además, el motor marca como error un comprobante repetido
 * en el mismo envío. Si no hay errores, devuelve el TXT listo para subir.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`
 * @param anulados Comprobantes anulados del período
 */
export const generarFormato608 = (
  rncOCedula: string,
  periodo: string,
  anulados: readonly Anulado608[]
): Formato608 => {
  const errores: ProblemaFormato[] = [];
  const remitente = revisarRemitente(rncOCedula);
  if (remitente.error) {
    errores.push({ linea: 0, campo: 'RNC o Cédula', mensaje: remitente.error });
  }
  const errorPeriodo = revisarPeriodoNG0718(periodo);
  if (errorPeriodo) {
    errores.push({ linea: 0, campo: 'Período', mensaje: errorPeriodo });
  }
  if (anulados.length === 0) {
    errores.push({
      linea: 0,
      campo: 'Cantidad Registros',
      mensaje:
        'No hay registros: sin operaciones, el 608 se presenta como informativo en cero (artículo 8, párrafo II de la NG 07-2018), por "Declaraciones en Cero" de la Oficina Virtual',
    });
  }
  if (anulados.length > MAXIMO_REGISTROS_608) {
    errores.push({
      linea: 0,
      campo: 'Cantidad Registros',
      mensaje: `El 608 acepta hasta ${MAXIMO_REGISTROS_608} registros por envío; hay ${anulados.length}`,
    });
  }

  const vistos = new Map<string, number>();
  const registros = anulados.map((a, i): Registro608 => {
    const linea = i + 1;
    const ncf = String(a.ncf ?? '')
      .trim()
      .toUpperCase();
    if (/^E\d{12}$/.test(ncf)) {
      errores.push({
        linea,
        campo: 'Número de Comprobante Fiscal',
        mensaje: `${ncf} es un e-NCF: los e-NCF no se reportan en el 608, se anulan enviando a la DGII una Anulación de e-NCF (ANECF, crearAnulacionENCF). La herramienta del 608 solo acepta NCF de 11 o 19 posiciones`,
      });
    } else if (!esNCFFormato608(ncf)) {
      errores.push({
        linea,
        campo: 'Número de Comprobante Fiscal',
        mensaje: `${ncf || '(vacío)'} no tiene forma de NCF del 608: 11 o 19 posiciones, serie A, B, P o Q y tipo ${TIPOS_NCF_608.join(', ')}`,
      });
    }
    const previo = vistos.get(ncf);
    if (ncf && previo !== undefined) {
      errores.push({
        linea,
        campo: 'Número de Comprobante Fiscal',
        mensaje: `${ncf} ya está en la línea ${previo}`,
      });
    } else if (ncf) {
      vistos.set(ncf, linea);
    }
    const fecha = fechaFormato(a.fecha);
    if (!fecha) {
      errores.push({
        linea,
        campo: 'Fecha de Comprobante',
        mensaje: `${String(a.fecha)} no es una fecha real`,
      });
    } else if (Number(fecha.slice(0, 4)) < 2007) {
      errores.push({
        linea,
        campo: 'Fecha de Comprobante',
        mensaje: `${fecha} es anterior a 2007; la herramienta del 608 no lo acepta`,
      });
    } else if (!errorPeriodo && fecha.slice(0, 6) < periodo) {
      errores.push({
        linea,
        campo: 'Fecha de Comprobante',
        mensaje: `${fecha} es anterior al período ${periodo}: la herramienta del 608 lo marca "fuera del período"`,
      });
    }
    if (
      !(a.tipoAnulacion in TIPOS_ANULACION_608) ||
      !Number.isInteger(a.tipoAnulacion)
    ) {
      errores.push({
        linea,
        campo: 'Tipo de Anulación',
        mensaje: `El tipo de anulación ${a.tipoAnulacion} no existe; van del 1 al 10`,
      });
    }
    return {
      ncf,
      fechaComprobante: fecha ?? '',
      tipoAnulacion: a.tipoAnulacion,
    };
  });

  return {
    encabezado: {
      rncOCedula: remitente.numero,
      periodo,
      cantidadRegistros: registros.length,
    },
    registros,
    errores,
    nombreArchivo: nombreArchivoFormato('608', remitente.numero, periodo),
    fechaLimite: errorPeriodo ? undefined : fechaLimiteEnvioFormato(periodo),
    planilla: registros
      .map((r) => [r.ncf, r.fechaComprobante, r.tipoAnulacion].join('\t'))
      .join('\n'),
    txt: errores.length
      ? ''
      : armarTxtFormato(
          '608',
          remitente.numero,
          periodo,
          registros.map((r) => [
            r.ncf,
            r.fechaComprobante,
            codigoDosPosiciones(r.tipoAnulacion),
          ])
        ),
  };
};
