import { PROVINCIAS_MUNICIPIOS } from './ubicaciones';

/**
 * Tablas de codificación del Formato e-CF v1.0 de la DGII (anexos, págs. 59
 * a 87, versión de octubre 2025):
 *
 * - Tabla I: tipos de impuestos adicionales.
 * - Tabla II: monedas.
 * - Tabla III: provincias y municipios (en `ubicaciones.ts`).
 * - Tabla IV: unidades de medida.
 *
 * Los códigos coinciden con las listas cerradas de los XSD v1.0.
 */

/** Cómo se expresa la tasa de un impuesto adicional. */
export type TipoTasaImpuestoAdicional =
  /** Porcentaje sobre el monto (`10` es 10 %). */
  | 'porcentaje'
  /**
   * Monto fijo por unidad de referencia (ISC específico). La DGII lo ajusta
   * cada trimestre por inflación (Formato e-CF, Tabla I, nota 82), así que el
   * valor de la tabla es solo el de octubre 2025.
   */
  | 'especifico';

/** Un código de la Tabla I. */
export interface ImpuestoAdicional {
  /** Grupo del impuesto, como lo nombra la tabla. */
  tipo: string;
  /** Abreviatura de la tabla, cuando la trae. */
  abreviatura?: string;
  descripcion: string;
  /** Tasa del Formato e-CF v1.0 (octubre 2025). */
  tasa: number;
  tipoTasa: TipoTasaImpuestoAdicional;
}

const ISC_ESPECIFICO = 'Impuesto Selectivo al Consumo (Tasa Específico)';
const ISC_ADVALOREM = 'Impuesto Selectivo al Consumo (Tasa AdValorem)';
const BEBIDAS = [
  'Cerveza',
  'Vinos de uva',
  'Vermut y demás vinos de uvas frescas',
  'Demás bebidas fermentadas',
  'Alcohol Etílico sin desnaturalizar (Mayor o igual a 80%)',
  'Alcohol Etílico sin desnaturalizar (inferior a 80%)',
  'Aguardientes de uva',
  'Whisky',
  'Ron y demás aguardientes de caña',
  'Gin y Ginebra',
  'Vodka',
  'Licores',
  'Los demás (Bebidas y Alcoholes)',
] as const;
const CIGARRILLOS = [
  'Cigarrillos que contengan tabaco cajetilla 20 unidades',
  'Los demás Cigarrillos que contengan 20 unidades',
  'Cigarrillos que contengan 10 unidades',
  'Los demás Cigarrillos que contengan 10 unidades',
] as const;

const codigo3 = (n: number): string => String(n).padStart(3, '0');

/** Tabla I. Codificación tipos de impuestos adicionales (códigos 001 a 039). */
export const IMPUESTOS_ADICIONALES: Readonly<
  Record<string, ImpuestoAdicional>
> = {
  '001': {
    tipo: 'Propina Legal',
    abreviatura: 'Propina Legal',
    descripcion: 'Propina Legal',
    tasa: 10,
    tipoTasa: 'porcentaje',
  },
  '002': {
    tipo: 'Contribución al Desarrollo de las Telecomunicaciones',
    abreviatura: 'CDT',
    descripcion:
      'Contribución al Desarrollo de las Telecomunicaciones Ley 153-98 Art. 45',
    tasa: 2,
    tipoTasa: 'porcentaje',
  },
  '003': {
    tipo: 'Impuesto Selectivo al Consumo',
    abreviatura: 'ISC',
    descripcion: 'Servicios Seguros en general',
    tasa: 16,
    tipoTasa: 'porcentaje',
  },
  '004': {
    tipo: 'Impuesto Selectivo al Consumo',
    abreviatura: 'ISC',
    descripcion: 'Servicios de Telecomunicaciones',
    tasa: 10,
    tipoTasa: 'porcentaje',
  },
  '005': {
    tipo: 'Impuesto sobre el Primer Registro de Vehículos (Primera Placa)',
    descripcion: 'Expedición de la primera placa',
    tasa: 17,
    tipoTasa: 'porcentaje',
  },
  ...Object.fromEntries([
    ...BEBIDAS.map((descripcion, i): [string, ImpuestoAdicional] => [
      codigo3(6 + i),
      {
        tipo: ISC_ESPECIFICO,
        abreviatura: 'ISC Específico',
        descripcion,
        tasa: 632.58,
        tipoTasa: 'especifico',
      },
    ]),
    ...CIGARRILLOS.map((descripcion, i): [string, ImpuestoAdicional] => [
      codigo3(19 + i),
      {
        tipo: ISC_ESPECIFICO,
        abreviatura: 'ISC Específico',
        descripcion,
        tasa: i < 2 ? 53.51 : 26.75,
        tipoTasa: 'especifico',
      },
    ]),
    ...BEBIDAS.map((descripcion, i): [string, ImpuestoAdicional] => [
      codigo3(23 + i),
      {
        tipo: ISC_ADVALOREM,
        abreviatura: 'ISC AdValorem',
        descripcion,
        tasa: 10,
        tipoTasa: 'porcentaje',
      },
    ]),
    ...CIGARRILLOS.map((descripcion, i): [string, ImpuestoAdicional] => [
      codigo3(36 + i),
      {
        tipo: ISC_ADVALOREM,
        abreviatura: 'ISC AdValorem',
        descripcion,
        tasa: 20,
        tipoTasa: 'porcentaje',
      },
    ]),
  ]),
};

/** Grupo de un código de impuesto adicional, según los rangos del Formato e-CF. */
export type GrupoImpuestoAdicional =
  /** 001 a 005: van en `MontoOtrosImpuestosAdicionales`. */
  | 'otros'
  /** 006 a 022: van en `MontoImpuestoSelectivoConsumoEspecifico`. */
  | 'iscEspecifico'
  /** 023 a 039: van en `MontoImpuestoSelectivoConsumoAdvalorem`. */
  | 'iscAdvalorem';

/**
 * Grupo de un código de la Tabla I, o `undefined` si el código no existe.
 * Los rangos salen de los campos 107 a 109 del Formato e-CF v1.0.
 */
export const grupoImpuestoAdicional = (
  codigo: string
): GrupoImpuestoAdicional | undefined => {
  if (!(codigo in IMPUESTOS_ADICIONALES)) return undefined;
  const n = Number(codigo);
  if (n <= 5) return 'otros';
  if (n <= 22) return 'iscEspecifico';
  return 'iscAdvalorem';
};

/** Tabla II. Codificación monedas (código ISO → nombre). */
export const MONEDAS: Readonly<Record<string, string>> = {
  BRL: 'Real brasileño',
  CAD: 'Dólar canadiense',
  CHF: 'Franco suizo',
  CHY: 'Yuan chino',
  XDR: 'Derecho especial de giro',
  DKK: 'Corona danesa',
  EUR: 'Euro',
  GBP: 'Libra esterlina',
  JPY: 'Yen japonés',
  NOK: 'Corona noruega',
  SCP: 'Libra escocesa',
  SEK: 'Corona sueca',
  USD: 'Dólar estadounidense',
  VEF: 'Bolívar fuerte venezolano',
  HTG: 'Gourde haitiano',
  MXN: 'Peso mexicano',
  COP: 'Peso colombiano',
};

/** Una unidad de la Tabla IV. */
export interface UnidadMedida {
  abreviatura: string;
  nombre: string;
}

const UNIDADES: readonly [string, string][] = [
  ['BARR', 'Barril'],
  ['BOL', 'Bolsa'],
  ['BOT', 'Bote'],
  ['BULTO', 'Bultos'],
  ['BOTELLA', 'Botella'],
  ['CAJ', 'Caja/Cajón'],
  ['CAJETILLA', 'Cajetilla'],
  ['CM', 'Centímetro'],
  ['CIL', 'Cilindro'],
  ['CONJ', 'Conjunto'],
  ['CONT', 'Contenedor'],
  ['DÍA', 'Día'],
  ['DOC', 'Docena'],
  ['FARD', 'Fardo'],
  ['GL', 'Galones'],
  ['GRAD', 'Grado'],
  ['GR', 'Gramo'],
  ['GRAN', 'Granel'],
  ['HOR', 'Hora'],
  ['HUAC', 'Huacal'],
  ['KG', 'Kilogramo'],
  ['kWh', 'Kilovatio Hora'],
  ['LB', 'Libra'],
  ['LITRO', 'Litro'],
  ['LOT', 'Lote'],
  ['M', 'Metro'],
  ['M2', 'Metro Cuadrado'],
  ['M3', 'Metro Cúbico'],
  ['MMBTU', 'Millones de Unidades Térmicas'],
  ['MIN', 'Minuto'],
  ['PAQ', 'Paquete'],
  ['PAR', 'Par'],
  ['PIE', 'Pie'],
  ['PZA', 'Pieza'],
  ['ROL', 'Rollo'],
  ['SOBR', 'Sobre'],
  ['SEG', 'Segundo'],
  ['TANQUE', 'Tanque'],
  ['TONE', 'Tonelada'],
  ['TUB', 'Tubo'],
  ['YD', 'Yarda'],
  ['YD2', 'Yarda cuadrada'],
  ['UND', 'Unidad'],
  ['EA', 'Elemento'],
  ['MILLAR', 'Millar'],
  ['SAC', 'Saco'],
  ['LAT', 'Lata'],
  ['DIS', 'Display'],
  ['BID', 'Bidón'],
  ['RAC', 'Ración'],
  ['Q', 'Quintal'],
  ['GRT', 'Gross Register Tonnage (Toneladas de registro bruto)'],
  ['P2', 'Pie cuadrado'],
  ['PAX', 'Pasajero'],
  ['PULG', 'Pulgadas'],
  ['STAY', 'Parqueo barcos en muelle'],
  ['BDJ', 'Bandeja'],
  ['HA', 'Hectárea'],
  ['ML', 'Mililitro'],
  ['MG', 'Miligramo'],
  ['OZ', 'Onzas'],
  ['OZT', 'Onzas Troy'],
];

/** Tabla IV. Codificación unidad de medida (código 1 a 62). */
export const UNIDADES_MEDIDA: Readonly<Record<string, UnidadMedida>> =
  Object.fromEntries(
    UNIDADES.map(([abreviatura, nombre], i) => [
      String(i + 1),
      { abreviatura, nombre },
    ])
  );

/** Código de la unidad "Granel" (Tabla IV): el ISC específico no se calcula. */
export const UNIDAD_GRANEL = '18';

/** Quita ceros a la izquierda de un código numérico (`'06'` → `'6'`). */
const sinCeros = (codigo: string | number): string =>
  String(codigo)
    .trim()
    .replace(/^0+(?=\d)/, '');

/** Abreviatura de una unidad de medida (`'43'` → `'UND'`), o `undefined`. */
export const abreviaturaUnidadMedida = (
  codigo: string | number | undefined
): string | undefined =>
  codigo === undefined
    ? undefined
    : UNIDADES_MEDIDA[sinCeros(codigo)]?.abreviatura;

/** `true` si el código existe en la Tabla IV. */
export const esUnidadMedida = (codigo: string | number): boolean =>
  sinCeros(codigo) in UNIDADES_MEDIDA;

/** `true` si el código existe en la Tabla III. */
export const esCodigoUbicacion = (codigo: string): boolean =>
  codigo.trim() in PROVINCIAS_MUNICIPIOS;

/**
 * Nombre de un código de la Tabla III, para imprimirlo: sin el prefijo
 * "PROVINCIA" o "MUNICIPIO", sin el punto final y en mayúsculas iniciales
 * (`'320100'` → `'Santo Domingo Este'`). Devuelve `undefined` si el código no
 * existe.
 */
export const nombreUbicacion = (codigo: string): string | undefined => {
  const nombre = PROVINCIAS_MUNICIPIOS[codigo.trim()];
  if (!nombre) return undefined;
  const limpio = nombre
    .replace(/^(PROVINCIA|MUNICIPIO)\s+/, '')
    .replace(/\s*\(D\.\s*M\.\)\.?$/, '')
    .replace(/\.$/, '')
    .trim();
  return limpio
    .toLowerCase()
    .replace(
      /(^|[\s(-])(\p{L})/gu,
      (_m, antes: string, letra: string) => antes + letra.toUpperCase()
    )
    .replace(/\b(De|Del|La|Las|Los|El|Y)\b/g, (p, _x, i: number) =>
      i === 0 ? p : p.toLowerCase()
    );
};

/**
 * Tipo de un código de la Tabla III: provincia (`XX0000`), municipio
 * (`XXYY00`) o distrito municipal (`XXYYZZ`).
 */
export const tipoUbicacion = (
  codigo: string
): 'provincia' | 'municipio' | 'distritoMunicipal' | undefined => {
  const c = codigo.trim();
  if (!(c in PROVINCIAS_MUNICIPIOS)) return undefined;
  if (c.endsWith('0000')) return 'provincia';
  if (c.endsWith('00')) return 'municipio';
  return 'distritoMunicipal';
};

/** Código de la provincia a la que pertenece un código de la Tabla III. */
export const provinciaDe = (codigo: string): string | undefined => {
  const c = codigo.trim();
  if (!(c in PROVINCIAS_MUNICIPIOS)) return undefined;
  return `${c.slice(0, 2)}0000`;
};

export { PROVINCIAS_MUNICIPIOS };
