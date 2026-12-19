import Transformer from '../transformers';
import {
  IMPUESTOS_ADICIONALES,
  UNIDAD_GRANEL,
  grupoImpuestoAdicional,
} from '../tablas/codificacion';
import { REGLAS_XSD_POR_TIPO } from './estructuraXSD';
import { Nodo, comoLista, hijo, numero, texto } from './nodosXml';
import type { ProblemaValidacion } from './preEnvio';

/**
 * Cuadre de los ítems con los totales de un e-CF, con las fórmulas del
 * Formato e-CF v1.0 de la DGII (octubre 2025) —campos 92 a 119 de Totales,
 * 120 a 138 de Otra Moneda, sección B (ítems), sección D (descuentos y
 * recargos globales) y sección E (paginación)— y del Informe Técnico de
 * e-CF v1.0 (actualizado al 23-03-2026), secciones 12 a 15.
 *
 * Tolerancia (Informe Técnico, §12 "Regla de tolerancia. Cuadratura"):
 *
 * - En cada línea del detalle se admite una diferencia de ± 1 unidad entre el
 *   monto del ítem y precio × cantidad.
 * - En el encabezado se admite una tolerancia global igual a la cantidad de
 *   líneas del detalle.
 * - "Si la diferencia de los montos supera la tolerancia, el e-CF será
 *   aceptado condicional": el motor lo marca como error, porque un Aceptado
 *   Condicional obliga a subsanar.
 *
 * Una diferencia dentro de la tolerancia de la DGII pero mayor que
 * `toleranciaRedondeo` (un centavo por defecto) sale como advertencia: la
 * DGII la acepta, pero casi siempre es un cálculo mal hecho.
 */

/** Opciones de `revisarCuadreTotales` y `validarCuadreTotales`. */
export interface OpcionesCuadreTotales {
  /**
   * Diferencia que no genera ni advertencia, en pesos. Por defecto `0.01`.
   * Lo que pase de aquí sin superar la tolerancia de la DGII es advertencia.
   */
  toleranciaRedondeo?: number;
  /**
   * Para una nota de crédito (34): monto total del e-CF que modifica. El
   * Formato e-CF, campo 110, literal d, pide que la nota no lo supere.
   */
  montoTotalModificado?: number;
  /**
   * Para una nota de crédito (34): lo que ya acreditaron otras notas al mismo
   * comprobante. Entre todas no pueden pasar del monto total (nota 30 del
   * Formato e-CF).
   */
  montoYaAcreditado?: number;
}

/**
 * Tolerancia de la DGII por línea del detalle, en pesos (Informe Técnico de
 * e-CF, §12). En el encabezado es esta cantidad por cada línea del detalle.
 */
export const TOLERANCIA_LINEA_DGII = 1;

/**
 * Redondea a dos decimales con la regla del Informe Técnico de e-CF, §13: si
 * el tercer decimal es 5 o más, sube el segundo; si es menor, se queda
 * (`750.5276` → `750.53`, `750.5212` → `750.52`). Evita el error de coma
 * flotante de `Math.round(n * 100)` (por ejemplo, con `1.005`). Los precios
 * unitarios y el tipo de cambio llevan hasta 4 decimales y la subcantidad 3;
 * esos no se redondean a 2.
 */
export const redondearDGII = (valor: number): number => {
  const signo = valor < 0 ? -1 : 1;
  const absoluto = Math.abs(valor);
  return (
    (signo * Math.round(Number(`${absoluto.toPrecision(15)}e2`))) / 100 || 0
  );
};

/** Tasas de ITBIS de los campos 97 a 99 del Formato e-CF. */
export const TASAS_ITBIS: Readonly<Record<1 | 2 | 3, number>> = {
  1: 18,
  2: 16,
  3: 0,
};

/**
 * Indicador de facturación que exige el formato para algunos tipos (notas 50
 * y 51 del Formato e-CF, campo 4 del detalle): 43, 44 y 47 solo exento (4);
 * 46 solo ITBIS tasa cero (3).
 */
export const INDICADOR_FACTURACION_POR_TIPO: Readonly<Record<number, number>> =
  { 43: 4, 44: 4, 47: 4, 46: 3 };

const centavos = (n: number): number => Math.round(n * 100);
const fmt = (n: number): string => n.toFixed(2);
const suma = (valores: readonly number[]): number =>
  centavos(valores.reduce((a, b) => a + b, 0)) / 100;
/** Suma de los valores presentes; `undefined` si no hay ninguno. */
const sumaOpcional = (
  valores: readonly (number | undefined)[]
): number | undefined => {
  const presentes = valores.filter((v): v is number => v !== undefined);
  return presentes.length ? presentes.reduce((a, b) => a + b, 0) : undefined;
};

interface ItemLeido {
  linea: number;
  campo: string;
  indicador?: number;
  precio?: number;
  cantidad?: number;
  descuento?: number;
  recargo?: number;
  monto?: number;
  unidad?: string;
  itbisRetenido?: number;
  isrRetenido?: number;
  codigosImpuesto: string[];
  montoOtraMoneda?: number;
  tieneOtraMoneda: boolean;
  cantidadReferencia?: number;
  /** Suma de las `Subcantidad` de `TablaSubcantidad`. */
  subcantidad?: number;
  gradosAlcohol?: number;
  precioReferencia?: number;
}

/**
 * Revisa el cuadre de un e-CF ya leído con xml-js (modo compacto). La usa
 * `validarECFAntesDeEnviar`; para revisar un XML suelto usa
 * `validarCuadreTotales`.
 *
 * @param ecf Nodo `<ECF>` en modo compacto
 * @param opciones Ver `OpcionesCuadreTotales`
 */
export const revisarCuadreTotales = (
  ecf: Nodo,
  opciones: OpcionesCuadreTotales = {}
): ProblemaValidacion[] => {
  const problemas: ProblemaValidacion[] = [];
  const error = (campo: string, mensaje: string) =>
    problemas.push({ gravedad: 'error', campo, mensaje });
  const advertencia = (campo: string, mensaje: string) =>
    problemas.push({ gravedad: 'advertencia', campo, mensaje });
  const tolerancia = opciones.toleranciaRedondeo ?? 0.01;
  const cantidadLineas = Math.max(
    1,
    comoLista(hijo(ecf, 'DetallesItems')?.Item).length
  );
  const toleranciaGlobal = TOLERANCIA_LINEA_DGII * cantidadLineas;

  /**
   * Compara un monto con lo que debería dar, con la tolerancia de la DGII:
   * ± 1 en un campo de una línea del detalle (`linea: true`) y la cantidad de
   * líneas en un campo del encabezado. `soloAviso` deja como advertencia los
   * cálculos que el formato no define del todo.
   */
  const comparar = (
    campo: string,
    declarado: number,
    esperados: readonly number[],
    explicacion: string,
    { linea = false, soloAviso = false } = {}
  ): void => {
    const esperado = esperados.reduce((mejor, e) =>
      Math.abs(declarado - e) < Math.abs(declarado - mejor) ? e : mejor
    );
    const diferencia = Math.abs(declarado - esperado);
    if (diferencia <= tolerancia + 1e-9) return;
    const limiteDGII = linea ? TOLERANCIA_LINEA_DGII : toleranciaGlobal;
    const mensaje = `${campo.split('/').pop()} es ${fmt(declarado)} y debería ser ${fmt(redondearDGII(esperado))} (${explicacion}); diferencia de ${fmt(diferencia)}`;
    const regla = linea
      ? '± 1 por línea'
      : `${fmt(limiteDGII)}, una unidad por cada una de las ${cantidadLineas} líneas`;
    if (diferencia <= limiteDGII + 1e-9) {
      advertencia(
        campo,
        `${mensaje}. Está dentro de la tolerancia de la DGII (${regla}, Informe Técnico de e-CF §12), pero conviene revisar el cálculo`
      );
    } else if (soloAviso) {
      advertencia(campo, mensaje);
    } else {
      error(
        campo,
        `${mensaje}. Supera la tolerancia de la DGII (${regla}): el e-CF quedaría Aceptado Condicional (Informe Técnico de e-CF §12)`
      );
    }
  };

  const encabezado = hijo(ecf, 'Encabezado');
  const idDoc = hijo(encabezado, 'IdDoc');
  const totales = hijo(encabezado, 'Totales');
  const tipo = numero(idDoc?.TipoeCF);
  const reglas = tipo !== undefined ? REGLAS_XSD_POR_TIPO[tipo] : undefined;
  const permitido = (campo: string) =>
    !reglas?.totalesNoPermitidos.includes(campo);
  const total = (campo: string) => numero(totales?.[campo]);
  const T = (campo: string) => `Encabezado/Totales/${campo}`;
  const gravadoIncluido = texto(idDoc?.IndicadorMontoGravado) === '1';

  // ---------- Ítems (sección B) ----------
  const items: ItemLeido[] = comoLista(hijo(ecf, 'DetallesItems')?.Item).map(
    (valor, i) => {
      const nodo = valor as Nodo;
      const retencion = hijo(nodo, 'Retencion');
      const otraMoneda = hijo(nodo, 'OtraMonedaDetalle');
      return {
        linea: numero(nodo?.NumeroLinea) ?? i + 1,
        campo: `DetallesItems/Item[${i + 1}]`,
        indicador: numero(nodo?.IndicadorFacturacion),
        precio: numero(nodo?.PrecioUnitarioItem),
        cantidad: numero(nodo?.CantidadItem),
        descuento: numero(nodo?.DescuentoMonto),
        recargo: numero(nodo?.RecargoMonto),
        monto: numero(nodo?.MontoItem),
        unidad: texto(nodo?.UnidadMedida),
        itbisRetenido: numero(retencion?.MontoITBISRetenido),
        isrRetenido: numero(retencion?.MontoISRRetenido),
        codigosImpuesto: comoLista(
          hijo(nodo, 'TablaImpuestoAdicional')?.ImpuestoAdicional
        )
          .map((ia) => texto((ia as Nodo)?.TipoImpuesto))
          .filter((c): c is string => c !== undefined),
        montoOtraMoneda: numero(otraMoneda?.MontoItemOtraMoneda),
        tieneOtraMoneda: otraMoneda !== undefined,
        cantidadReferencia: numero(nodo?.CantidadReferencia),
        subcantidad: sumaOpcional(
          comoLista(hijo(nodo, 'TablaSubcantidad')?.SubcantidadItem).map((sc) =>
            numero((sc as Nodo)?.Subcantidad)
          )
        ),
        gradosAlcohol: numero(nodo?.GradosAlcohol),
        precioReferencia: numero(nodo?.PrecioUnitarioReferencia),
      };
    }
  );

  comoLista(hijo(ecf, 'DetallesItems')?.Item).forEach((valor, i) => {
    const nodo = valor as Nodo;
    const it = items[i];
    const { campo } = it;

    // Indicador de facturación que exige el tipo (notas 50 y 51)
    const exigido =
      tipo !== undefined ? INDICADOR_FACTURACION_POR_TIPO[tipo] : undefined;
    if (exigido !== undefined && it.indicador !== exigido) {
      error(
        `${campo}/IndicadorFacturacion`,
        `En el tipo ${tipo} cada ítem lleva IndicadorFacturacion ${exigido}${exigido === 4 ? ' (exento)' : ' (ITBIS tasa 0 %)'}, no ${it.indicador ?? 'vacío'} (Formato e-CF, notas ${exigido === 4 ? 50 : 51})`
      );
    }

    // Subdescuentos y subrecargos (campos 26 a 33)
    const revisarSubtabla = (
      tipoAjuste: 'Descuento' | 'Recargo',
      montoItem: number | undefined,
      tabla: string,
      fila: string
    ) => {
      const filas = comoLista(hijo(nodo, tabla)?.[fila]) as Nodo[];
      const campoMonto = `${tipoAjuste}Monto`;
      const montos: number[] = [];
      filas.forEach((f, j) => {
        const campoFila = `${campo}/${tabla}/${fila}[${j + 1}]`;
        const tipoValor = texto(f?.[`TipoSub${tipoAjuste}`]);
        const porcentaje = numero(f?.[`Sub${tipoAjuste}Porcentaje`]);
        const monto = numero(f?.[`MontoSub${tipoAjuste}`]);
        if (monto !== undefined) montos.push(monto);
        if (tipoValor === '%' && porcentaje === undefined) {
          error(
            `${campoFila}/Sub${tipoAjuste}Porcentaje`,
            `Un sub${tipoAjuste.toLowerCase()} en porcentaje lleva Sub${tipoAjuste}Porcentaje`
          );
        }
        if (
          tipoValor === '%' &&
          porcentaje !== undefined &&
          monto !== undefined &&
          it.precio !== undefined &&
          it.cantidad !== undefined
        ) {
          comparar(
            `${campoFila}/MontoSub${tipoAjuste}`,
            monto,
            [(it.precio * porcentaje * it.cantidad) / 100],
            `precio unitario × ${porcentaje} % × cantidad, Formato e-CF campo ${tipoAjuste === 'Descuento' ? 29 : 33}`,
            { linea: true }
          );
        }
      });
      if (filas.length > 0 && montoItem === undefined) {
        error(
          `${campo}/${campoMonto}`,
          `Hay ${tabla} pero falta ${campoMonto} con el total`
        );
      } else if (
        filas.length === 0 &&
        montoItem !== undefined &&
        montoItem > 0
      ) {
        error(
          `${campo}/${tabla}`,
          `${campoMonto} es ${fmt(montoItem)} pero falta ${tabla} con su detalle (Formato e-CF, campos ${tipoAjuste === 'Descuento' ? '26 y 27' : '30 y 31'})`
        );
      } else if (montoItem !== undefined && montos.length > 0) {
        comparar(
          `${campo}/${campoMonto}`,
          montoItem,
          [suma(montos)],
          `suma de MontoSub${tipoAjuste}`,
          { linea: true }
        );
      }
    };
    revisarSubtabla(
      'Descuento',
      it.descuento,
      'TablaSubDescuento',
      'SubDescuento'
    );
    revisarSubtabla('Recargo', it.recargo, 'TablaSubRecargo', 'SubRecargo');

    // Monto del ítem (campo 39). Una nota de crédito para corregir texto va
    // en cero.
    const correccionDeTexto = tipo === 34 && it.monto === 0;
    if (
      !correccionDeTexto &&
      it.monto !== undefined &&
      it.precio !== undefined &&
      it.cantidad !== undefined
    ) {
      comparar(
        `${campo}/MontoItem`,
        it.monto,
        [it.precio * it.cantidad - (it.descuento ?? 0) + (it.recargo ?? 0)],
        'precio unitario × cantidad − descuento + recargo, Formato e-CF campo 39',
        // El precio viene con 4 decimales: su redondeo se multiplica por la cantidad
        { linea: true }
      );
    }

    // Monto del ítem en otra moneda (campo 38)
    const om = hijo(nodo, 'OtraMonedaDetalle');
    const precioOM = numero(om?.PrecioOtraMoneda);
    if (
      it.montoOtraMoneda !== undefined &&
      precioOM !== undefined &&
      it.cantidad !== undefined
    ) {
      comparar(
        `${campo}/OtraMonedaDetalle/MontoItemOtraMoneda`,
        it.montoOtraMoneda,
        [
          precioOM * it.cantidad -
            (numero(om?.DescuentoOtraMoneda) ?? 0) +
            (numero(om?.RecargoOtraMoneda) ?? 0),
        ],
        'precio en otra moneda × cantidad − descuento + recargo, Formato e-CF campo 38',
        { linea: true }
      );
    }

    // Retención de un ítem exento (nota 53 del formato)
    const retencion = hijo(nodo, 'Retencion');
    // El XSD del 47 no tiene MontoITBISRetenido: la nota no le aplica
    if (
      tipo !== 47 &&
      it.indicador === 4 &&
      texto(retencion?.IndicadorAgenteRetencionoPercepcion) === '1' &&
      it.itbisRetenido === undefined
    ) {
      error(
        `${campo}/Retencion/MontoITBISRetenido`,
        'Un ítem exento con retención (R) lleva MontoITBISRetenido en 0 (Formato e-CF, nota 53)'
      );
    }

    // Pago al exterior: siempre servicio (nota 54)
    if (tipo === 47 && texto(nodo?.IndicadorBienoServicio) !== '2') {
      error(
        `${campo}/IndicadorBienoServicio`,
        'En un pago al exterior (47) el ítem es un servicio: IndicadorBienoServicio 2 (Formato e-CF, nota 54)'
      );
    }
    if (
      tipo === 41 &&
      it.isrRetenido !== undefined &&
      it.isrRetenido > 0 &&
      texto(nodo?.IndicadorBienoServicio) !== '2'
    ) {
      advertencia(
        `${campo}/Retencion/MontoISRRetenido`,
        'En compras (41) la retención de renta va en los servicios (IndicadorBienoServicio 2), Formato e-CF campo 7'
      );
    }

    // Datos del ISC por ítem (campos 13 a 18)
    for (const codigo of it.codigosImpuesto) {
      const n = Number(codigo);
      if (n >= 6 && n <= 22) {
        if (numero(nodo?.CantidadReferencia) === undefined) {
          error(
            `${campo}/CantidadReferencia`,
            `Un ítem con impuesto ${codigo} (ISC específico) lleva CantidadReferencia (Formato e-CF campo 13)`
          );
        }
        if (texto(nodo?.UnidadReferencia) === undefined) {
          error(
            `${campo}/UnidadReferencia`,
            `Un ítem con impuesto ${codigo} lleva UnidadReferencia (Formato e-CF campo 14)`
          );
        }
        if (!hijo(nodo, 'TablaSubcantidad')) {
          error(
            `${campo}/TablaSubcantidad`,
            `Un ítem con impuesto ${codigo} lleva TablaSubcantidad (Formato e-CF campos 15 y 16)`
          );
        }
      }
      if (n >= 6 && n <= 18 && numero(nodo?.GradosAlcohol) === undefined) {
        error(
          `${campo}/GradosAlcohol`,
          `Un ítem con impuesto ${codigo} (bebidas alcohólicas) lleva GradosAlcohol (Formato e-CF campo 17)`
        );
      }
      if (
        n >= 23 &&
        n <= 39 &&
        numero(nodo?.PrecioUnitarioReferencia) === undefined
      ) {
        error(
          `${campo}/PrecioUnitarioReferencia`,
          `Un ítem con impuesto ${codigo} (ISC ad valorem) lleva PrecioUnitarioReferencia (Formato e-CF campo 18)`
        );
      }
    }
  });

  // ---------- Descuentos y recargos globales (sección D) ----------
  const ajustes = comoLista(
    hijo(hijo(ecf, 'DescuentosORecargos'), 'DescuentoORecargo')
  ) as Nodo[];
  /** Recargos menos descuentos por indicador de facturación (sin 10-07). */
  const ajustePorIndicador: Record<number, number> = {};
  const ajusteOMPorIndicador: Record<number, number> = {};
  let descuentosNorma1007 = 0;
  /** Descuentos y recargos globales sin los de la Norma 10-07. */
  let descuentosGlobales = 0;
  let recargosGlobales = 0;
  ajustes.forEach((a, i) => {
    const campo = `DescuentosORecargos/DescuentoORecargo[${i + 1}]`;
    const tipoAjuste = texto(a?.TipoAjuste);
    const monto = numero(a?.MontoDescuentooRecargo);
    const montoOM = numero(a?.MontoDescuentooRecargoOtraMoneda);
    const indicador = numero(a?.IndicadorFacturacionDescuentooRecargo);
    const tipoValor = texto(a?.TipoValor);
    if (tipoValor === '%' && numero(a?.ValorDescuentooRecargo) === undefined) {
      error(
        `${campo}/ValorDescuentooRecargo`,
        'Un descuento o recargo en porcentaje lleva ValorDescuentooRecargo (Formato e-CF, sección D, campo 6)'
      );
    }
    if (monto === undefined) return;
    const signo = tipoAjuste === 'D' ? -1 : 1;
    if (tipoAjuste === 'D' && texto(a?.IndicadorNorma1007) === '1') {
      descuentosNorma1007 += monto;
      return;
    }
    if (tipoAjuste === 'D') descuentosGlobales += monto;
    else recargosGlobales += monto;
    if (indicador !== undefined) {
      ajustePorIndicador[indicador] =
        (ajustePorIndicador[indicador] ?? 0) + signo * monto;
      if (montoOM !== undefined) {
        ajusteOMPorIndicador[indicador] =
          (ajusteOMPorIndicador[indicador] ?? 0) + signo * montoOM;
      }
    }
  });
  const hayNorma1007 = descuentosNorma1007 > 0;
  if (hayNorma1007 && !gravadoIncluido) {
    error(
      'Encabezado/IdDoc/IndicadorMontoGravado',
      'Con un descuento de la Norma 10-07 (IndicadorNorma1007 1), IndicadorMontoGravado siempre es 1 (Informe Técnico de e-CF, §15, nota 38)'
    );
  }

  // ---------- Montos por indicador de facturación ----------
  const porIndicador = (indicador: number) =>
    items.filter((it) => it.indicador === indicador);
  const sumaMontos = (lista: readonly ItemLeido[]) =>
    suma(lista.map((it) => it.monto ?? 0));

  /** Monto gravado o exento esperado para un indicador (campos 93 a 96). */
  const baseEsperada = (indicador: number): number[] => {
    const s = sumaMontos(porIndicador(indicador));
    const ajuste = ajustePorIndicador[indicador] ?? 0;
    const tasa =
      indicador >= 1 && indicador <= 3
        ? TASAS_ITBIS[indicador as 1 | 2 | 3] / 100
        : 0;
    if (gravadoIncluido && tasa > 0) {
      // El formato no dice si el ajuste global se divide también; se
      // aceptan las dos lecturas.
      return [s / (1 + tasa) + ajuste, (s + ajuste) / (1 + tasa)];
    }
    return [s + ajuste];
  };

  const nombresBase: Record<number, string> = {
    1: 'MontoGravadoI1',
    2: 'MontoGravadoI2',
    3: 'MontoGravadoI3',
    4: 'MontoExento',
  };
  for (const indicador of [1, 2, 3, 4]) {
    const nombre = nombresBase[indicador];
    const lista = porIndicador(indicador);
    const declarado = total(nombre);
    if (!permitido(nombre)) continue;
    if (lista.length > 0 && declarado === undefined) {
      error(
        T(nombre),
        `Hay ${lista.length} ítem(s) con IndicadorFacturacion ${indicador}: falta ${nombre} (Formato e-CF, campos 93 a 96)`
      );
      continue;
    }
    if (declarado === undefined) continue;
    if (lista.length === 0 && declarado !== 0) {
      error(
        T(nombre),
        `${nombre} es ${fmt(declarado)} pero ningún ítem tiene IndicadorFacturacion ${indicador}`
      );
      continue;
    }
    comparar(
      T(nombre),
      declarado,
      baseEsperada(indicador),
      `suma de MontoItem con indicador ${indicador}${gravadoIncluido && indicador <= 2 ? ' sin el ITBIS incluido' : ''}, menos descuentos y más recargos globales${indicador === 1 && hayNorma1007 ? ' (sin los de la Norma 10-07)' : ''}`
    );
  }

  // Tasas e ITBIS por tasa (campos 97 a 103)
  const montosISC = comoLista(
    hijo(totales, 'ImpuestosAdicionales')?.ImpuestoAdicional
  ) as Nodo[];
  const iscBaseITBIS = suma(
    montosISC.flatMap((ia) => [
      numero(ia?.MontoImpuestoSelectivoConsumoEspecifico) ?? 0,
      numero(ia?.MontoImpuestoSelectivoConsumoAdvalorem) ?? 0,
    ])
  );
  for (const n of [1, 2, 3] as const) {
    const lista = porIndicador(n);
    const tasa = total(`ITBIS${n}`);
    const totalItbis = total(`TotalITBIS${n}`);
    const base = total(`MontoGravadoI${n}`);
    if (!permitido(`ITBIS${n}`)) continue;
    if (lista.length > 0 && tasa === undefined) {
      error(
        T(`ITBIS${n}`),
        `Hay ítems con IndicadorFacturacion ${n}: falta ITBIS${n} (${TASAS_ITBIS[n]})`
      );
    }
    if (tasa !== undefined && tasa !== TASAS_ITBIS[n]) {
      error(
        T(`ITBIS${n}`),
        `ITBIS${n} es la tasa ${n} y vale ${TASAS_ITBIS[n]}, no ${tasa} (Formato e-CF, campos 97 a 99)`
      );
    }
    if (lista.length > 0 && totalItbis === undefined) {
      error(
        T(`TotalITBIS${n}`),
        `Hay ítems con IndicadorFacturacion ${n}: falta TotalITBIS${n}`
      );
    }
    if (totalItbis === undefined || base === undefined) continue;
    const r = TASAS_ITBIS[n] / 100;
    if (n === 1 && iscBaseITBIS > 0) {
      // El ISC (006 a 039) forma parte de la base del ITBIS (campo 101)
      const conISC = (base + iscBaseITBIS) * r;
      const sinISC = base * r;
      if (
        Math.abs(totalItbis - sinISC) <= tolerancia &&
        Math.abs(totalItbis - conISC) > tolerancia
      ) {
        advertencia(
          T('TotalITBIS1'),
          `TotalITBIS1 no incluye el ISC en la base: con ${fmt(iscBaseITBIS)} de ISC debería ser ${fmt(conISC)} (Formato e-CF campo 101). Si el ISC no es de ítems a tasa 1, ignora este aviso`
        );
        continue;
      }
      comparar(
        T('TotalITBIS1'),
        totalItbis,
        [conISC],
        `(MontoGravadoI1 + ISC) × 18 %, Formato e-CF campo 101`
      );
      continue;
    }
    comparar(
      T(`TotalITBIS${n}`),
      totalItbis,
      [base * r],
      `MontoGravadoI${n} × ${TASAS_ITBIS[n]} %, Formato e-CF campo ${100 + n}`
    );
  }

  // Sumas de los totales (campos 92 y 100)
  const gravados = [1, 2, 3]
    .map((n) => total(`MontoGravadoI${n}`))
    .filter((v): v is number => v !== undefined);
  const gravadoTotal = total('MontoGravadoTotal');
  if (gravados.length > 0 && permitido('MontoGravadoTotal')) {
    if (gravadoTotal === undefined) {
      error(
        T('MontoGravadoTotal'),
        'Hay montos gravados: falta MontoGravadoTotal (Formato e-CF campo 92)'
      );
    } else {
      comparar(
        T('MontoGravadoTotal'),
        gravadoTotal,
        [suma(gravados)],
        'MontoGravadoI1 + MontoGravadoI2 + MontoGravadoI3, Formato e-CF campo 92'
      );
    }
  }
  const itbisPorTasa = [1, 2, 3]
    .map((n) => total(`TotalITBIS${n}`))
    .filter((v): v is number => v !== undefined);
  const totalITBIS = total('TotalITBIS');
  if (itbisPorTasa.length > 0 && permitido('TotalITBIS')) {
    if (totalITBIS === undefined) {
      error(
        T('TotalITBIS'),
        'Hay ITBIS por tasa: falta TotalITBIS (Formato e-CF campo 100)'
      );
    } else {
      comparar(
        T('TotalITBIS'),
        totalITBIS,
        [suma(itbisPorTasa)],
        'TotalITBIS1 + TotalITBIS2 + TotalITBIS3, Formato e-CF campo 100'
      );
    }
  }

  // ---------- Impuestos adicionales (campos 104 a 109) ----------
  const codigosEncabezado = new Set<string>();
  const tasasEncabezado = new Map<string, number>();
  for (const ia of montosISC) {
    const c = texto(ia?.TipoImpuesto);
    const t = numero(ia?.TasaImpuestoAdicional);
    if (c && t !== undefined) tasasEncabezado.set(c, t);
  }
  /** Tasa de un código: la del encabezado o, si falta, la de la Tabla I. */
  const tasaCodigo = (c: string): number | undefined =>
    tasasEncabezado.get(c) ?? IMPUESTOS_ADICIONALES[c]?.tasa;
  const enRango = (c: string, desde: number, hasta: number) =>
    Number(c) >= desde && Number(c) <= hasta;
  const ITBIS1 = TASAS_ITBIS[1] / 100;

  /**
   * ISC específico de un ítem (Informe Técnico de e-CF, §14): alcoholes
   * (006 a 018) = tasa × grados de alcohol × cantidad de referencia ×
   * subcantidad × cantidad; cigarrillos (019 a 022) = cantidad × cantidad de
   * referencia × tasa. `undefined` si falta un dato.
   */
  const iscEspecificoItem = (
    it: ItemLeido,
    codigo: string
  ): number | undefined => {
    const t = tasaCodigo(codigo);
    const { cantidad, cantidadReferencia: ref } = it;
    if (t === undefined || cantidad === undefined || ref === undefined) {
      return undefined;
    }
    if (enRango(codigo, 6, 18)) {
      if (it.gradosAlcohol === undefined || it.subcantidad === undefined) {
        return undefined;
      }
      return t * (it.gradosAlcohol / 100) * ref * it.subcantidad * cantidad;
    }
    if (enRango(codigo, 19, 22)) return cantidad * ref * t;
    return undefined;
  };

  /**
   * ISC ad valorem de un ítem (Informe Técnico de e-CF, §14). Alcoholes
   * (023 a 035): a granel, precio × 1.30 × tasa × cantidad; si no,
   * ((PVP / 1.18) − ISC específico por unidad) / (1 + tasa) × cantidad ×
   * cantidad de referencia × tasa. Cigarrillos (036 a 039): igual, restando
   * la tasa del ISC específico (019 a 022) del ítem.
   */
  const iscAdvaloremItem = (
    it: ItemLeido,
    codigo: string
  ): number | undefined => {
    const tasa = tasaCodigo(codigo);
    if (tasa === undefined || it.cantidad === undefined) return undefined;
    const t = tasa / 100;
    if (enRango(codigo, 23, 35) && it.unidad === UNIDAD_GRANEL) {
      return it.precio === undefined
        ? undefined
        : it.precio * 1.3 * t * it.cantidad;
    }
    const ref = it.cantidadReferencia;
    if (!ref || it.precioReferencia === undefined || !it.cantidad) {
      return undefined;
    }
    const sinITBIS = it.precioReferencia / (1 + ITBIS1);
    let especificoUnitario: number | undefined = 0;
    if (enRango(codigo, 23, 35)) {
      const codigoEsp = it.codigosImpuesto.find((c) => enRango(c, 6, 18));
      const esp = codigoEsp ? iscEspecificoItem(it, codigoEsp) : 0;
      especificoUnitario =
        esp === undefined ? undefined : esp / (it.cantidad * ref);
    } else if (enRango(codigo, 36, 39)) {
      const codigoEsp = it.codigosImpuesto.find((c) => enRango(c, 19, 22));
      especificoUnitario = codigoEsp ? tasaCodigo(codigoEsp) : 0;
    }
    if (especificoUnitario === undefined) return undefined;
    return ((sinITBIS - especificoUnitario) / (1 + t)) * it.cantidad * ref * t;
  };

  /** Suma de un cálculo por ítem; `undefined` si a algún ítem le falta un dato. */
  const sumaPorItem = (
    lista: readonly ItemLeido[],
    calculo: (it: ItemLeido) => number | undefined
  ): number | undefined => {
    let acumulado = 0;
    for (const it of lista) {
      const v = calculo(it);
      if (v === undefined) return undefined;
      acumulado += v;
    }
    return acumulado;
  };

  const sumaTodosLosItems = sumaMontos(items);
  montosISC.forEach((ia, i) => {
    const campo = T(`ImpuestosAdicionales/ImpuestoAdicional[${i + 1}]`);
    const codigo = texto(ia?.TipoImpuesto);
    if (!codigo) return;
    codigosEncabezado.add(codigo);
    const info = IMPUESTOS_ADICIONALES[codigo];
    const grupo = grupoImpuestoAdicional(codigo);
    if (!info || !grupo) {
      error(
        `${campo}/TipoImpuesto`,
        `${codigo} no está en la Tabla I (codificación de impuestos adicionales, 001 a 039)`
      );
      return;
    }
    const tasa = numero(ia?.TasaImpuestoAdicional);
    if (
      info.tipoTasa === 'porcentaje' &&
      tasa !== undefined &&
      tasa !== info.tasa
    ) {
      advertencia(
        `${campo}/TasaImpuestoAdicional`,
        `La Tabla I del Formato e-CF (octubre 2025) da ${info.tasa} % para el código ${codigo} (${info.descripcion}), no ${tasa}`
      );
    }
    const conCodigo = items.filter((it) => it.codigosImpuesto.includes(codigo));
    if (conCodigo.length === 0) {
      error(
        `${campo}/TipoImpuesto`,
        `El impuesto ${codigo} está en los totales pero ningún ítem lo lleva en TablaImpuestoAdicional`
      );
    }
    const especifico = numero(ia?.MontoImpuestoSelectivoConsumoEspecifico);
    const advalorem = numero(ia?.MontoImpuestoSelectivoConsumoAdvalorem);
    const otros = numero(ia?.OtrosImpuestosAdicionales);
    const todosGranel =
      conCodigo.length > 0 &&
      conCodigo.every((it) => it.unidad === UNIDAD_GRANEL);
    if (grupo === 'iscEspecifico' && especifico === undefined && !todosGranel) {
      error(
        `${campo}/MontoImpuestoSelectivoConsumoEspecifico`,
        `El código ${codigo} lleva MontoImpuestoSelectivoConsumoEspecifico salvo a granel (Formato e-CF campo 107 y nota 23: sin él, la DGII rechaza)`
      );
    }
    if (grupo === 'iscAdvalorem' && advalorem === undefined) {
      error(
        `${campo}/MontoImpuestoSelectivoConsumoAdvalorem`,
        `El código ${codigo} lleva MontoImpuestoSelectivoConsumoAdvalorem (Formato e-CF campo 108)`
      );
    }
    if (grupo === 'otros') {
      if (otros === undefined) {
        error(
          `${campo}/OtrosImpuestosAdicionales`,
          `El código ${codigo} lleva OtrosImpuestosAdicionales (Formato e-CF campo 109)`
        );
      } else if (tasa !== undefined && conCodigo.length > 0) {
        // Informe Técnico de e-CF, §15: los descuentos y recargos globales
        // se reparten según el peso de los ítems con el código en el total de
        // los ítems; con ITBIS incluido se divide entre 1.18. Con un
        // descuento de la Norma 10-07, la CDT (002) y los servicios de
        // telecomunicaciones (004) se calculan sobre los ítems con
        // indicador 1 divididos entre (1 + 18 % + tasa 002 + tasa 004), sin
        // considerar el descuento.
        const t = tasa / 100;
        let base: number;
        let explicacion: string;
        if (
          hayNorma1007 &&
          gravadoIncluido &&
          (codigo === '002' || codigo === '004')
        ) {
          const s = sumaMontos(conCodigo.filter((it) => it.indicador === 1));
          const divisor =
            1 +
            ITBIS1 +
            (tasaCodigo('002') ?? 0) / 100 +
            (tasaCodigo('004') ?? 0) / 100;
          base = s / divisor;
          explicacion = `ítems con indicador 1 / ${divisor.toFixed(2)} × ${tasa} % (Norma 10-07)`;
        } else {
          const s = sumaMontos(conCodigo);
          const peso = sumaTodosLosItems ? s / sumaTodosLosItems : 0;
          base = s - descuentosGlobales * peso + recargosGlobales * peso;
          if (gravadoIncluido) base /= 1 + ITBIS1;
          explicacion = `(MontoItem con el código${descuentosGlobales || recargosGlobales ? ' − descuentos + recargos globales repartidos' : ''})${gravadoIncluido ? ' / 1.18' : ''} × ${tasa} %`;
        }
        comparar(
          `${campo}/OtrosImpuestosAdicionales`,
          otros,
          [base * t],
          `${explicacion}, Informe Técnico de e-CF §15`
        );
      }
    }
    if (
      conCodigo.length > 0 &&
      grupo === 'iscEspecifico' &&
      especifico !== undefined
    ) {
      const esperado = sumaPorItem(conCodigo, (it) =>
        iscEspecificoItem(it, codigo)
      );
      if (esperado !== undefined) {
        comparar(
          `${campo}/MontoImpuestoSelectivoConsumoEspecifico`,
          especifico,
          [esperado],
          enRango(codigo, 6, 18)
            ? 'tasa × grados de alcohol × cantidad de referencia × subcantidad × cantidad, Informe Técnico de e-CF §14'
            : 'cantidad × cantidad de referencia × tasa, Informe Técnico de e-CF §14'
        );
      }
    }
    if (
      conCodigo.length > 0 &&
      grupo === 'iscAdvalorem' &&
      advalorem !== undefined
    ) {
      const esperado = sumaPorItem(conCodigo, (it) =>
        iscAdvaloremItem(it, codigo)
      );
      if (esperado !== undefined) {
        comparar(
          `${campo}/MontoImpuestoSelectivoConsumoAdvalorem`,
          advalorem,
          [esperado],
          'ISC ad valorem del Informe Técnico de e-CF §14'
        );
      }
    }
  });
  items.forEach((it) => {
    for (const codigo of it.codigosImpuesto) {
      if (!codigosEncabezado.has(codigo)) {
        error(
          `${it.campo}/TablaImpuestoAdicional`,
          `El ítem lleva el impuesto ${codigo} pero no está en Encabezado/Totales/ImpuestosAdicionales con su monto`
        );
      }
    }
  });
  const montoImpuestoAdicional = total('MontoImpuestoAdicional');
  if (montosISC.length > 0 && permitido('MontoImpuestoAdicional')) {
    const esperado = suma(
      montosISC.flatMap((ia) => [
        numero(ia?.MontoImpuestoSelectivoConsumoEspecifico) ?? 0,
        numero(ia?.MontoImpuestoSelectivoConsumoAdvalorem) ?? 0,
        numero(ia?.OtrosImpuestosAdicionales) ?? 0,
      ])
    );
    if (montoImpuestoAdicional === undefined) {
      error(
        T('MontoImpuestoAdicional'),
        'Hay impuestos adicionales: falta MontoImpuestoAdicional (Formato e-CF campo 104)'
      );
    } else {
      comparar(
        T('MontoImpuestoAdicional'),
        montoImpuestoAdicional,
        [esperado],
        'ISC específico + ISC ad valorem + otros impuestos adicionales, Formato e-CF campo 104'
      );
    }
  }

  // ---------- Monto total (campo 110) ----------
  const montoTotal = total('MontoTotal');
  if (montoTotal !== undefined) {
    comparar(
      T('MontoTotal'),
      montoTotal,
      [
        suma([
          gravadoTotal ?? suma(gravados),
          total('MontoExento') ?? 0,
          totalITBIS ?? suma(itbisPorTasa),
          montoImpuestoAdicional ?? 0,
        ]),
      ],
      'MontoGravadoTotal + MontoExento + TotalITBIS + MontoImpuestoAdicional, Formato e-CF campo 110'
    );

    // Paginación (campo 110, literal c)
    const paginas = comoLista(hijo(ecf, 'Paginacion')?.Pagina) as Nodo[];
    const subtotales = paginas
      .map((p) => numero(p?.MontoSubtotalPagina))
      .filter((v): v is number => v !== undefined);
    if (subtotales.length > 0) {
      comparar(
        T('MontoTotal'),
        montoTotal,
        [suma(subtotales)],
        'suma de MontoSubtotalPagina de la paginación, Formato e-CF campo 110, literal c'
      );
    }

    // Nota de crédito: no más que el comprobante que modifica (literal d)
    if (tipo === 34 && opciones.montoTotalModificado !== undefined) {
      const disponible =
        opciones.montoTotalModificado - (opciones.montoYaAcreditado ?? 0);
      if (centavos(montoTotal) > centavos(disponible)) {
        error(
          T('MontoTotal'),
          `La nota de crédito es de ${fmt(montoTotal)} y al comprobante modificado le quedan ${fmt(disponible)} por acreditar (Formato e-CF campo 110, literal d, y nota 30)`
        );
      }
    }
  }

  // No facturable, período y valor a pagar (campos 111 a 115)
  const noFacturables = porIndicador(0);
  const montoNoFacturable = total('MontoNoFacturable');
  if (noFacturables.length > 0 && !permitido('MontoNoFacturable')) {
    error(
      'DetallesItems/Item',
      `El tipo ${tipo} no lleva ítems no facturables (IndicadorFacturacion 0)`
    );
  } else if (noFacturables.length > 0 && montoNoFacturable === undefined) {
    error(
      T('MontoNoFacturable'),
      'Hay ítems con IndicadorFacturacion 0: falta MontoNoFacturable (Formato e-CF campo 111)'
    );
  } else if (montoNoFacturable !== undefined) {
    comparar(
      T('MontoNoFacturable'),
      montoNoFacturable,
      [sumaMontos(noFacturables)],
      'suma de MontoItem con indicador 0, Formato e-CF campo 111'
    );
  }
  const montoPeriodo = total('MontoPeriodo');
  if (montoPeriodo !== undefined && montoTotal !== undefined) {
    comparar(
      T('MontoPeriodo'),
      montoPeriodo,
      [suma([montoTotal, montoNoFacturable ?? 0])],
      'MontoTotal + MontoNoFacturable, Formato e-CF campo 112'
    );
  }
  const valorPagar = total('ValorPagar');
  if (valorPagar !== undefined && montoTotal !== undefined) {
    comparar(
      T('ValorPagar'),
      valorPagar,
      [
        suma([
          montoTotal,
          -(total('MontoAvancePago') ?? 0),
          total('SaldoAnterior') ?? 0,
          -descuentosNorma1007,
        ]),
      ],
      `MontoTotal − MontoAvancePago ± SaldoAnterior${hayNorma1007 ? ' − descuentos de la Norma 10-07' : ''}, Formato e-CF campo 115`
    );
  }

  // Retenciones (campos 116 y 117)
  const revisarRetencion = (
    campoTotal: string,
    valores: number[],
    nombreItem: string,
    numeroCampo: number
  ) => {
    const declarado = total(campoTotal);
    if (!permitido(campoTotal)) return;
    if (valores.length > 0 && declarado === undefined) {
      error(
        T(campoTotal),
        `Hay ítems con ${nombreItem}: falta ${campoTotal} (Formato e-CF campo ${numeroCampo})`
      );
    } else if (declarado !== undefined) {
      comparar(
        T(campoTotal),
        declarado,
        [suma(valores)],
        `suma de ${nombreItem} de los ítems, Formato e-CF campo ${numeroCampo}`
      );
    }
  };
  revisarRetencion(
    'TotalITBISRetenido',
    items
      .map((it) => it.itbisRetenido)
      .filter((v): v is number => v !== undefined),
    'MontoITBISRetenido',
    116
  );
  revisarRetencion(
    'TotalISRRetencion',
    items
      .map((it) => it.isrRetenido)
      .filter((v): v is number => v !== undefined),
    'MontoISRRetenido',
    117
  );

  // ---------- Otra moneda (campos 120 a 138) ----------
  const otraMoneda = hijo(encabezado, 'OtraMoneda');
  const OM = (campo: string) => `Encabezado/OtraMoneda/${campo}`;
  const om = (campo: string) => numero(otraMoneda?.[campo]);
  if (items.some((it) => it.tieneOtraMoneda) && !otraMoneda) {
    error(
      'Encabezado/OtraMoneda',
      'Hay ítems con OtraMonedaDetalle: falta Encabezado/OtraMoneda con la moneda y la tasa (Formato e-CF campos 120 y 121)'
    );
  }
  if (otraMoneda) {
    const tipoCambio = om('TipoCambio');
    if (texto(otraMoneda.TipoMoneda) && tipoCambio === undefined) {
      error(
        OM('TipoCambio'),
        'Con TipoMoneda va TipoCambio, mayor que cero (Formato e-CF campo 121)'
      );
    }
    const gravadosOM = [1, 2, 3]
      .map((n) => om(`MontoGravado${n}OtraMoneda`))
      .filter((v): v is number => v !== undefined);
    const gravadoTotalOM = om('MontoGravadoTotalOtraMoneda');
    if (gravadoTotalOM !== undefined && gravadosOM.length > 0) {
      comparar(
        OM('MontoGravadoTotalOtraMoneda'),
        gravadoTotalOM,
        [suma(gravadosOM)],
        'suma de los montos gravados en otra moneda, Formato e-CF campo 122'
      );
    }
    for (const n of [1, 2, 3, 4]) {
      const nombre =
        n === 4 ? 'MontoExentoOtraMoneda' : `MontoGravado${n}OtraMoneda`;
      const declarado = om(nombre);
      const lista = porIndicador(n).filter(
        (it) => it.montoOtraMoneda !== undefined
      );
      if (declarado === undefined || lista.length === 0) continue;
      const s = suma(lista.map((it) => it.montoOtraMoneda ?? 0));
      const ajuste = ajusteOMPorIndicador[n] ?? 0;
      const tasa = n <= 2 ? TASAS_ITBIS[n as 1 | 2] / 100 : 0;
      comparar(
        OM(nombre),
        declarado,
        gravadoIncluido && tasa > 0
          ? [s / (1 + tasa) + ajuste, (s + ajuste) / (1 + tasa)]
          : [s + ajuste],
        `suma de MontoItemOtraMoneda con indicador ${n}, menos descuentos y más recargos en otra moneda, Formato e-CF campos 123 a 126`,
        { soloAviso: true }
      );
    }
    const itbisOM = [1, 2, 3]
      .map((n) => om(`TotalITBIS${n}OtraMoneda`))
      .filter((v): v is number => v !== undefined);
    const totalITBISOM = om('TotalITBISOtraMoneda');
    if (totalITBISOM !== undefined && itbisOM.length > 0) {
      comparar(
        OM('TotalITBISOtraMoneda'),
        totalITBISOM,
        [suma(itbisOM)],
        'suma del ITBIS por tasa en otra moneda, Formato e-CF campo 127'
      );
    }
    for (const n of [1, 2, 3] as const) {
      const declarado = om(`TotalITBIS${n}OtraMoneda`);
      const base = om(`MontoGravado${n}OtraMoneda`);
      if (declarado === undefined || base === undefined) continue;
      comparar(
        OM(`TotalITBIS${n}OtraMoneda`),
        declarado,
        [base * (TASAS_ITBIS[n] / 100)],
        `MontoGravado${n}OtraMoneda × ${TASAS_ITBIS[n]} %, Formato e-CF campos 128 a 130`,
        { soloAviso: n === 1 && iscBaseITBIS > 0 }
      );
    }
    const montoTotalOM = om('MontoTotalOtraMoneda');
    if (montoTotalOM !== undefined) {
      comparar(
        OM('MontoTotalOtraMoneda'),
        montoTotalOM,
        [
          suma([
            gravadoTotalOM ?? suma(gravadosOM),
            om('MontoExentoOtraMoneda') ?? 0,
            totalITBISOM ?? suma(itbisOM),
            om('MontoImpuestoAdicionalOtraMoneda') ?? 0,
          ]),
        ],
        'gravado + exento + ITBIS + impuesto adicional en otra moneda, Formato e-CF campo 138'
      );
      if (
        tipoCambio !== undefined &&
        tipoCambio > 0 &&
        montoTotal !== undefined
      ) {
        const convertido = montoTotalOM * tipoCambio;
        // TipoCambio trae 4 decimales: su redondeo se multiplica por el monto
        const holgura = Math.max(0.01, montoTotalOM * 0.00005) + 0.005;
        if (
          Math.abs(convertido - montoTotal) >
          Math.max(holgura + tolerancia, toleranciaGlobal)
        ) {
          advertencia(
            T('MontoTotal'),
            `MontoTotalOtraMoneda × TipoCambio da ${fmt(convertido)} y MontoTotal es ${fmt(montoTotal)}: revisa la tasa (Formato e-CF, nota 38)`
          );
        }
      }
    }
  }

  return problemas;
};

/**
 * Revisa que los ítems cuadren con los totales de un e-CF en XML, sin
 * enviarlo. `validarECFAntesDeEnviar` ya la incluye; úsala sola si solo
 * quieres el cuadre.
 *
 * @param xml e-CF en XML, firmado o no
 * @param opciones Ver `OpcionesCuadreTotales`
 * @returns Errores y advertencias del cuadre
 */
export const validarCuadreTotales = (
  xml: string,
  opciones: OpcionesCuadreTotales = {}
): ProblemaValidacion[] => {
  const json = new Transformer().xml2Json<Record<string, unknown>>(xml);
  return revisarCuadreTotales(json?.ECF as Nodo, opciones);
};
