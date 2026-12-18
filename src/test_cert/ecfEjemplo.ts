/**
 * e-CF de ejemplo, completos y con montos que cuadran, para las pruebas de la
 * representación impresa, la DGII simulada y la cola de envíos. Los datos
 * son inventados.
 */
import path from 'path';
import P12Reader from '../P12Reader';
import Signature from '../Signature/Signature';

export interface OpcionesEjemplo {
  tipo?: 31 | 32 | 33 | 34 | 41 | 43 | 44 | 45 | 46 | 47;
  secuencia?: number;
  /** Cantidad de líneas del detalle. */
  lineas?: number;
  /** Precio de cada línea (antes del ITBIS). */
  precio?: number;
  rncComprador?: string | null;
  fechaEmision?: string;
  diferido?: boolean;
}

export const certificadoDePrueba = () =>
  new P12Reader('pass123').getKeyFromFile(
    path.resolve(__dirname, '../__tests__/sample/SAMPLE_CERT.p12')
  );

const dosDecimales = (n: number) => n.toFixed(2);

/** Arma un e-CF sin firmar. */
export const ecfDeEjemplo = ({
  tipo = 31,
  secuencia = 1,
  lineas = 3,
  precio = 1000,
  rncComprador = '131246796',
  fechaEmision = '15-12-2026',
  diferido = false,
}: OpcionesEjemplo = {}): string => {
  const encf = `E${tipo}${String(secuencia).padStart(10, '0')}`;
  const items = Array.from({ length: lineas }, (_, i) => {
    const exento = i % 4 === 3;
    return {
      linea: i + 1,
      indicador: exento ? 4 : 1,
      nombre: exento
        ? `Servicio exento número ${i + 1}`
        : `Artículo de prueba ${i + 1} con un nombre bastante largo para ver cómo se parte la línea`,
      cantidad: (i % 3) + 1,
      precio,
    };
  });
  const gravado = items
    .filter((it) => it.indicador === 1)
    .reduce((s, it) => s + it.cantidad * it.precio, 0);
  const exento = items
    .filter((it) => it.indicador === 4)
    .reduce((s, it) => s + it.cantidad * it.precio, 0);
  const itbis = Math.round(gravado * 0.18 * 100) / 100;
  const total = gravado + exento + itbis;
  const comprador =
    rncComprador === null
      ? ''
      : `<Comprador><RNCComprador>${rncComprador}</RNCComprador><RazonSocialComprador>CLIENTE DE PRUEBA SRL</RazonSocialComprador><DireccionComprador>Calle Primera 10, Santiago</DireccionComprador></Comprador>`;
  const referencia =
    tipo === 33 || tipo === 34
      ? `<InformacionReferencia><NCFModificado>E310000000001</NCFModificado><FechaNCFModificado>10-12-2026</FechaNCFModificado><CodigoModificacion>3</CodigoModificacion></InformacionReferencia>`
      : '';
  const indicadorNota =
    tipo === 34 ? '<IndicadorNotaCredito>0</IndicadorNotaCredito>' : '';
  const vencimiento =
    tipo === 32 || tipo === 34
      ? ''
      : '<FechaVencimientoSecuencia>31-12-2027</FechaVencimientoSecuencia>';
  return `<?xml version="1.0" encoding="utf-8"?><ECF><Encabezado><Version>1.0</Version><IdDoc><TipoeCF>${tipo}</TipoeCF><eNCF>${encf}</eNCF>${vencimiento}${indicadorNota}${
    diferido ? '<IndicadorEnvioDiferido>1</IndicadorEnvioDiferido>' : ''
  }<IndicadorMontoGravado>0</IndicadorMontoGravado><TipoIngresos>01</TipoIngresos><TipoPago>1</TipoPago></IdDoc><Emisor><RNCEmisor>101850043</RNCEmisor><RazonSocialEmisor>EMPRESA DE PRUEBA SRL</RazonSocialEmisor><NombreComercial>Tienda de Prueba</NombreComercial><Sucursal>Principal</Sucursal><DireccionEmisor>Av. Duarte 100, Esperanza</DireccionEmisor><Municipio>270101</Municipio><Provincia>270000</Provincia><TablaTelefonoEmisor><TelefonoEmisor>809-555-0100</TelefonoEmisor></TablaTelefonoEmisor><CorreoEmisor>ventas@ejemplo.com</CorreoEmisor><FechaEmision>${fechaEmision}</FechaEmision></Emisor>${comprador}<Totales>${
    gravado
      ? `<MontoGravadoTotal>${dosDecimales(gravado)}</MontoGravadoTotal><MontoGravadoI1>${dosDecimales(gravado)}</MontoGravadoI1>`
      : ''
  }${exento ? `<MontoExento>${dosDecimales(exento)}</MontoExento>` : ''}${
    gravado
      ? `<ITBIS1>18</ITBIS1><TotalITBIS>${dosDecimales(itbis)}</TotalITBIS><TotalITBIS1>${dosDecimales(itbis)}</TotalITBIS1>`
      : ''
  }<MontoTotal>${dosDecimales(total)}</MontoTotal></Totales></Encabezado><DetallesItems>${items
    .map(
      (it) =>
        `<Item><NumeroLinea>${it.linea}</NumeroLinea><IndicadorFacturacion>${it.indicador}</IndicadorFacturacion><NombreItem>${it.nombre}</NombreItem><IndicadorBienoServicio>1</IndicadorBienoServicio><CantidadItem>${it.cantidad}</CantidadItem><UnidadMedida>43</UnidadMedida><PrecioUnitarioItem>${dosDecimales(it.precio)}</PrecioUnitarioItem><MontoItem>${dosDecimales(it.cantidad * it.precio)}</MontoItem></Item>`
    )
    .join(
      ''
    )}</DetallesItems>${referencia}<FechaHoraFirma>15-12-2026 10:30:00</FechaHoraFirma></ECF>`;
};

/** Arma y firma un e-CF con el certificado de prueba. */
export const ecfFirmadoDeEjemplo = (opciones: OpcionesEjemplo = {}): string => {
  const { key, cert } = certificadoDePrueba();
  return new Signature(key!, cert!).signXml(ecfDeEjemplo(opciones), 'ECF');
};
