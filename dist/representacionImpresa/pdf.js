"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarRepresentacionImpresa = exports.leyendaDocumentoSinECF = exports.LEYENDA_CONTINGENCIA = exports.LEYENDA_ENVIO_DIFERIDO = exports.formatearMonto = exports.CODIGOS_MODIFICACION = exports.textoLineaDetalle = exports.leyendaDestino = exports.TIPOS_CON_LEYENDA_DESTINO = void 0;
const pdfkit_1 = __importDefault(require("pdfkit"));
const datos_1 = require("./datos");
const qr_1 = require("./qr");
const codificacion_1 = require("../tablas/codificacion");
/** Tipos que llevan la leyenda de original o copia (Decreto 254-06, art. 9). */
exports.TIPOS_CON_LEYENDA_DESTINO = [
    31, 33, 34, 44, 45,
];
/**
 * Leyenda de original o copia que corresponde al e-CF, o `undefined` si el
 * tipo no la lleva o se pidió quitarla.
 */
const leyendaDestino = (tipo, copia = 'adquirente') => {
    if (copia === false || !exports.TIPOS_CON_LEYENDA_DESTINO.includes(tipo)) {
        return undefined;
    }
    return copia === 'emisor'
        ? 'Copia para el emisor o vendedor'
        : 'Original para el adquirente o usuario';
};
exports.leyendaDestino = leyendaDestino;
/**
 * Texto de la línea del detalle. Un ítem exento lleva la letra "E" a la
 * izquierda de la descripción (Decreto 254-06, art. 8.1, literal e) y el
 * código del ítem va delante del nombre cuando el emisor lo usa (literal d).
 */
const textoLineaDetalle = (item) => `${item.indicadorFacturacion === 4 ? 'E ' : ''}${item.codigo ? `${item.codigo} · ` : ''}${item.nombre}${item.gradosAlcohol !== undefined ? ` · ${item.gradosAlcohol} % alc.` : ''}${item.precioReferencia !== undefined
    ? ` · PVP ${item.precioReferencia.toFixed(2)}`
    : ''}`;
exports.textoLineaDetalle = textoLineaDetalle;
/**
 * Descripción de cada código de modificación, para imprimirlo "en palabras"
 * (Informe Técnico de e-CF, §18.2.1; el 5 sale del XSD v1.0).
 */
exports.CODIGOS_MODIFICACION = {
    '1': 'Anula el NCF modificado',
    '2': 'Corrige texto del comprobante fiscal modificado',
    '3': 'Corrige montos del NCF modificado',
    '4': 'Reemplazo NCF emitido en contingencia',
    '5': 'Referencia factura de consumo electrónica',
};
/** e-NCF modificado con su fecha, para las notas de débito y crédito. */
const textoNcfModificado = (referencia) => `e-NCF modificado: ${referencia.ncfModificado}${referencia.fechaNCFModificado ? ` del ${referencia.fechaNCFModificado}` : ''}`;
const PT_POR_MM = 72 / 25.4;
/** La DGII pide el QR a 2 cm o más del borde. */
const MARGEN = Math.ceil(20 * PT_POR_MM);
/** Lado del QR: 28 mm (la DGII pide 22 mm como mínimo). */
const LADO_QR = Math.round(28 * PT_POR_MM);
/** Margen blanco dentro del QR: 3 mm. */
const BLANCO_QR = 3 * PT_POR_MM;
const GRIS = '#555555';
const GRIS_CLARO = '#EEEEEE';
const formatoMoneda = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});
/** Monto con separador de miles y dos decimales, por ejemplo `1,180.00`. */
const formatearMonto = (valor) => formatoMoneda.format(valor);
exports.formatearMonto = formatearMonto;
const formatoCantidad = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 4,
});
/** Etiqueta corta del indicador de facturación de una línea. */
const etiquetaITBIS = (indicador) => {
    switch (indicador) {
        case 1:
            return '18%';
        case 2:
            return '16%';
        case 3:
            return '0%';
        case 4:
            return 'E';
        case 0:
            return 'N/F';
        default:
            return '';
    }
};
/** Dibuja el QR como vectores (nítido a cualquier tamaño de impresión). */
const dibujarQR = (doc, url, x, y, lado) => {
    const qr = (0, qr_1.crearCodigoQR)(url);
    const n = qr.modules.size;
    const modulo = (lado - BLANCO_QR * 2) / n;
    doc.save();
    doc.rect(x, y, lado, lado).fill('#FFFFFF');
    doc.fillColor('#000000');
    for (let fila = 0; fila < n; fila++) {
        let inicio = -1;
        for (let col = 0; col <= n; col++) {
            const negro = col < n && qr.modules.get(fila, col) === 1;
            if (negro && inicio < 0)
                inicio = col;
            if (!negro && inicio >= 0) {
                doc.rect(x + BLANCO_QR + inicio * modulo, y + BLANCO_QR + fila * modulo, (col - inicio) * modulo + 0.05, modulo + 0.05);
                inicio = -1;
            }
        }
    }
    doc.fill();
    doc.restore();
};
/**
 * Filas de totales que aplican a este documento, con los nombres del Informe
 * Técnico de e-CF, §18.2.2: subtotal gravado y exento, total ISC, total
 * ITBIS, CDT y propina legal, y los descuentos o recargos globales con su
 * descripción y porcentaje.
 */
const filasTotales = (datos) => {
    const t = datos.totales;
    const totalISC = t.totalISCEspecifico !== undefined || t.totalISCAdvalorem !== undefined
        ? Math.round(((t.totalISCEspecifico ?? 0) + (t.totalISCAdvalorem ?? 0)) * 100) / 100
        : undefined;
    const ajustes = datos.ajustes.map((a) => [
        `${a.tipo === 'descuento' ? 'Descuento' : 'Recargo'}${a.descripcion ? ` ${a.descripcion}` : ''}${a.porcentaje !== undefined ? ` (${a.porcentaje} %)` : ''}`,
        a.tipo === 'descuento' ? -a.monto : a.monto,
    ]);
    const filas = [
        ...ajustes,
        ['Subtotal gravado', t.montoGravadoTotal],
        ['Subtotal exento', t.montoExento],
        ['Total ISC', totalISC],
        ['Total ITBIS', t.totalITBIS],
        ['CDT', t.cdt],
        ['Propina legal', t.propinaLegal],
        ['Otros impuestos', t.otrosImpuestos],
        ['Monto no facturable', t.montoNoFacturable],
        ['ITBIS retenido', t.totalITBISRetenido],
        ['ISR retenido', t.totalISRRetencion],
    ];
    return filas.filter((f) => f[1] !== undefined);
};
/**
 * Leyenda de un e-CF de envío diferido, tal como está en el modelo 3.1 de la
 * Representación Impresa (Modelos ilustrativos) de la DGII.
 */
exports.LEYENDA_ENVIO_DIFERIDO = 'e-CF emitido en modalidad Envío Diferido, podrá ser consultado para su validez fiscal, a partir de las veinticuatro (24) horas.';
/**
 * Leyenda de un e-CF emitido en contingencia por falta de conectividad,
 * tal como está en el modelo 4.1 de la Representación Impresa (Modelos
 * ilustrativos) de la DGII.
 */
exports.LEYENDA_CONTINGENCIA = 'e-CF emitido en modalidad de Contingencia, el cual podrá ser consultado para su validez fiscal, a partir de las setenta y dos (72) horas.';
/**
 * Leyenda del documento que se entrega en envío diferido cuando todavía no
 * se puede generar el e-CF (modelo 3.2). Ese documento no lleva e-NCF, QR,
 * código de seguridad ni fecha de firma; `enlace` es la ruta del emisor donde
 * el cliente podrá consultar su e-CF.
 */
const leyendaDocumentoSinECF = (enlace) => `Documento no válido para fines fiscales\n(${enlace}) donde podrá ser consultado el e-CF, a partir de las veinticuatro (24) horas.`;
exports.leyendaDocumentoSinECF = leyendaDocumentoSinECF;
/** Textos del pie: la leyenda de la DGII y la del cliente. */
const leyendasPie = (datos, opciones) => {
    const textos = [];
    if (opciones.contingencia) {
        textos.push(exports.LEYENDA_CONTINGENCIA);
    }
    else if (datos.envioDiferido) {
        textos.push(exports.LEYENDA_ENVIO_DIFERIDO);
    }
    if (opciones.leyenda)
        textos.push(opciones.leyenda);
    return textos;
};
const dibujarHoja = (doc, datos, url, opciones) => {
    const ancho = doc.page.width - MARGEN * 2;
    const altoPie = LADO_QR + 44;
    const limiteInferior = () => doc.page.height - MARGEN - altoPie;
    const destino = (0, exports.leyendaDestino)(datos.tipo, opciones.copia);
    const columnas = [
        { titulo: 'Cant.', ancho: 40, alinear: 'right' },
        { titulo: 'Descripción', ancho: 0, alinear: 'left' },
        { titulo: 'Unid.', ancho: 34, alinear: 'center' },
        { titulo: 'Precio', ancho: 64, alinear: 'right' },
        { titulo: 'ITBIS', ancho: 34, alinear: 'center' },
        { titulo: 'Desc./Rec.', ancho: 58, alinear: 'right' },
        { titulo: 'Valor', ancho: 70, alinear: 'right' },
    ];
    const fijo = columnas.reduce((s, c) => s + c.ancho, 0);
    columnas[1].ancho = ancho - fijo;
    const relleno = 4;
    const encabezado = () => {
        let yIzq = MARGEN;
        const anchoIzq = ancho * 0.56;
        const xDer = MARGEN + ancho * 0.6;
        const anchoDer = ancho * 0.4;
        if (opciones.logo) {
            try {
                doc.image(opciones.logo, MARGEN, yIzq, { fit: [130, 48] });
                yIzq += 54;
            }
            catch {
                // Un logo que no es PNG ni JPEG no debe impedir la factura.
            }
        }
        const e = datos.emisor;
        doc
            .font('Helvetica-Bold')
            .fontSize(13)
            .fillColor('#000000')
            .text(e.nombreComercial ?? e.razonSocial, MARGEN, yIzq, {
            width: anchoIzq,
        });
        doc.font('Helvetica').fontSize(8.5).fillColor(GRIS);
        const lineas = [
            e.nombreComercial ? e.razonSocial : undefined,
            e.sucursal ? `Sucursal: ${e.sucursal}` : undefined,
            e.direccion,
            [
                e.municipio
                    ? `Municipio: ${(0, codificacion_1.nombreUbicacion)(e.municipio) ?? e.municipio}`
                    : '',
                e.provincia
                    ? `Provincia: ${(0, codificacion_1.nombreUbicacion)(e.provincia) ?? e.provincia}`
                    : '',
            ]
                .filter(Boolean)
                .join('  ·  ') || undefined,
            e.telefonos.length ? `Tel.: ${e.telefonos.join(', ')}` : undefined,
            e.correo,
        ].filter((l) => !!l);
        for (const linea of lineas)
            doc.text(linea, { width: anchoIzq });
        doc.fillColor('#000000').font('Helvetica-Bold').text(`RNC: ${e.rnc}`);
        doc
            .font('Helvetica')
            .text(`Fecha de emisión: ${datos.fechaEmision}`, { width: anchoIzq });
        yIzq = doc.y;
        doc
            .font('Helvetica-Bold')
            .fontSize(12)
            .text(datos.nombreTipo, xDer, MARGEN, {
            width: anchoDer,
            align: 'right',
        });
        doc
            .fontSize(11)
            .text(`e-NCF: ${datos.encf}`, { width: anchoDer, align: 'right' });
        doc.font('Helvetica').fontSize(8.5);
        if (datos.fechaVencimientoSecuencia) {
            doc.text(`Fecha de vencimiento: ${datos.fechaVencimientoSecuencia}`, {
                width: anchoDer,
                align: 'right',
            });
        }
        if (datos.referencia) {
            doc.text(textoNcfModificado(datos.referencia), {
                width: anchoDer,
                align: 'right',
            });
            if (datos.referencia.codigoModificacion) {
                doc.text(`Código de modificación: ${exports.CODIGOS_MODIFICACION[datos.referencia.codigoModificacion] ??
                    datos.referencia.codigoModificacion}`, { width: anchoDer, align: 'right' });
            }
        }
        if (destino) {
            doc
                .font('Helvetica-Bold')
                .text(destino, { width: anchoDer, align: 'right' });
            doc.font('Helvetica');
        }
        let y = Math.max(yIzq, doc.y) + 8;
        if (datos.comprador) {
            const c = datos.comprador;
            doc
                .moveTo(MARGEN, y)
                .lineTo(MARGEN + ancho, y)
                .lineWidth(0.5)
                .strokeColor('#BBBBBB')
                .stroke();
            y += 6;
            doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
            doc.text('Cliente', MARGEN, y);
            doc.font('Helvetica').fontSize(8.5);
            if (c.razonSocial)
                doc.text(`Razón social: ${c.razonSocial}`);
            if (c.rnc)
                doc.text(`RNC / Cédula: ${c.rnc}`);
            if (c.identificadorExtranjero) {
                doc.text(`Identificación extranjera: ${c.identificadorExtranjero}`);
            }
            if (c.direccion)
                doc.text(`Dirección: ${c.direccion}`, { width: ancho });
            y = doc.y + 8;
        }
        return y;
    };
    const cabeceraTabla = (y) => {
        doc.rect(MARGEN, y, ancho, 16).fill(GRIS_CLARO);
        doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8);
        let x = MARGEN;
        for (const col of columnas) {
            doc.text(col.titulo, x + relleno, y + 4.5, {
                width: col.ancho - relleno * 2,
                align: col.alinear,
                lineBreak: false,
            });
            x += col.ancho;
        }
        return y + 18;
    };
    const nuevaPagina = () => {
        doc.addPage();
        return cabeceraTabla(encabezado());
    };
    let y = cabeceraTabla(encabezado());
    for (const item of datos.items) {
        const ajuste = (item.recargo ?? 0) - (item.descuento ?? 0) !== 0
            ? (0, exports.formatearMonto)((item.recargo ?? 0) - (item.descuento ?? 0))
            : '';
        const textoLinea = (0, exports.textoLineaDetalle)(item);
        const celdas = [
            formatoCantidad.format(item.cantidad),
            textoLinea,
            item.unidadMedida
                ? ((0, codificacion_1.abreviaturaUnidadMedida)(item.unidadMedida) ?? item.unidadMedida)
                : '',
            (0, exports.formatearMonto)(item.precioUnitario),
            etiquetaITBIS(item.indicadorFacturacion),
            ajuste,
            (0, exports.formatearMonto)(item.monto),
        ];
        doc.font('Helvetica').fontSize(8);
        const anchoDesc = columnas[1].ancho - relleno * 2;
        let alto = doc.heightOfString(textoLinea, { width: anchoDesc });
        if (item.descripcion) {
            doc.fontSize(7);
            alto += doc.heightOfString(item.descripcion, { width: anchoDesc }) + 1;
            doc.fontSize(8);
        }
        alto += 6;
        if (y + alto > limiteInferior())
            y = nuevaPagina();
        let x = MARGEN;
        columnas.forEach((col, i) => {
            doc
                .font('Helvetica')
                .fontSize(8)
                .fillColor('#000000')
                .text(celdas[i], x + relleno, y + 3, {
                width: col.ancho - relleno * 2,
                align: col.alinear,
            });
            if (i === 1 && item.descripcion) {
                doc
                    .fontSize(7)
                    .fillColor(GRIS)
                    .text(item.descripcion, {
                    width: col.ancho - relleno * 2,
                });
            }
            x += col.ancho;
        });
        y += alto;
        doc
            .moveTo(MARGEN, y)
            .lineTo(MARGEN + ancho, y)
            .lineWidth(0.3)
            .strokeColor('#DDDDDD')
            .stroke();
    }
    // Totales, solo en la última página.
    const filas = filasTotales(datos);
    const altoTotales = (filas.length + 2) * 13 + (datos.moneda ? 13 : 0) + 16;
    if (y + altoTotales > limiteInferior())
        y = nuevaPagina();
    y += 8;
    const anchoTotales = 230;
    const xTotales = MARGEN + ancho - anchoTotales;
    doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
    for (const [etiqueta, valor] of filas) {
        doc.text(etiqueta, xTotales, y, { width: 130 });
        doc.text((0, exports.formatearMonto)(valor), xTotales + 130, y, {
            width: anchoTotales - 130,
            align: 'right',
        });
        y += 13;
    }
    doc.rect(xTotales, y, anchoTotales, 18).fill(GRIS_CLARO);
    doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10);
    doc.text('Total', xTotales + 4, y + 4.5, { width: 120 });
    doc.text((0, exports.formatearMonto)(datos.totales.montoTotal), xTotales + 124, y + 4.5, {
        width: anchoTotales - 128,
        align: 'right',
    });
    y += 22;
    doc.font('Helvetica').fontSize(8.5);
    if (datos.totales.valorPagar !== undefined &&
        datos.totales.valorPagar !== datos.totales.montoTotal) {
        doc.text('Valor a pagar', xTotales, y, { width: 130 });
        doc.text((0, exports.formatearMonto)(datos.totales.valorPagar), xTotales + 130, y, {
            width: anchoTotales - 130,
            align: 'right',
        });
        y += 13;
    }
    if (datos.moneda) {
        doc
            .fillColor(GRIS)
            .text(`Moneda: ${datos.moneda.tipo}${datos.moneda.tipoCambio ? `  ·  Tasa: ${datos.moneda.tipoCambio}` : ''}`, xTotales, y, { width: anchoTotales, align: 'right' });
    }
    // Pie de cada página: QR, código de seguridad, fecha de firma y paginación.
    const rango = doc.bufferedPageRange();
    const leyendas = leyendasPie(datos, opciones);
    for (let i = 0; i < rango.count; i++) {
        doc.switchToPage(rango.start + i);
        // Se baja el margen inferior para escribir en el pie sin abrir otra página.
        const margenOriginal = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        const yQR = doc.page.height - MARGEN - LADO_QR - 26;
        dibujarQR(doc, url, MARGEN, yQR, LADO_QR);
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#000000');
        doc.text(`Código de seguridad: ${datos.codigoSeguridad}`, MARGEN, yQR + LADO_QR + 4, {
            lineBreak: false,
        });
        doc
            .font('Helvetica')
            .text(`Fecha de firma digital: ${datos.fechaFirma}`, MARGEN, yQR + LADO_QR + 15, {
            lineBreak: false,
        });
        if (leyendas.length) {
            doc
                .fontSize(7.5)
                .fillColor(GRIS)
                .text(leyendas.join('\n'), MARGEN + LADO_QR + 16, yQR + 4, {
                width: ancho - LADO_QR - 16,
            });
        }
        doc
            .fontSize(8)
            .fillColor(GRIS)
            .text(`Página ${i + 1} de ${rango.count}`, MARGEN, doc.page.height - MARGEN + 4, { width: ancho, align: 'right', lineBreak: false });
        doc.page.margins.bottom = margenOriginal;
    }
};
// ---------------------------------------------------------------------------
// Rollo térmico de 80 mm
// ---------------------------------------------------------------------------
const ANCHO_ROLLO = 80 * PT_POR_MM;
const MARGEN_ROLLO = 4 * PT_POR_MM;
const LADO_QR_ROLLO = Math.round(30 * PT_POR_MM);
/** Dibuja el tique y devuelve dónde terminó (para medir el largo del papel). */
const dibujarRollo = (doc, datos, url, opciones) => {
    const x = MARGEN_ROLLO;
    const ancho = ANCHO_ROLLO - MARGEN_ROLLO * 2;
    const centrado = { width: ancho, align: 'center' };
    const separador = () => {
        const y = doc.y + 3;
        doc
            .moveTo(x, y)
            .lineTo(x + ancho, y)
            .dash(2, { space: 2 })
            .lineWidth(0.5)
            .strokeColor('#000000')
            .stroke()
            .undash();
        doc.y = y + 4;
    };
    const filaDoble = (izq, der, negrita = false) => {
        const y = doc.y;
        doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica');
        doc.text(izq, x, y, { width: ancho * 0.6 });
        const yFin = doc.y;
        doc.text(der, x + ancho * 0.6, y, { width: ancho * 0.4, align: 'right' });
        doc.y = Math.max(yFin, doc.y);
    };
    doc.fillColor('#000000');
    doc.y = MARGEN_ROLLO;
    if (opciones.logo) {
        try {
            doc.image(opciones.logo, x + ancho / 2 - 45, doc.y, { fit: [90, 36] });
            doc.y += 40;
        }
        catch {
            // Logo inválido: se ignora.
        }
    }
    const e = datos.emisor;
    doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(e.nombreComercial ?? e.razonSocial, x, doc.y, centrado);
    doc.font('Helvetica').fontSize(7.5);
    if (e.nombreComercial)
        doc.text(e.razonSocial, centrado);
    doc.text(`RNC: ${e.rnc}`, centrado);
    if (e.sucursal)
        doc.text(`Sucursal: ${e.sucursal}`, centrado);
    if (e.direccion)
        doc.text(e.direccion, centrado);
    if (e.telefonos.length)
        doc.text(`Tel.: ${e.telefonos.join(', ')}`, centrado);
    separador();
    doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(datos.nombreTipo, x, doc.y, centrado);
    doc.text(`e-NCF: ${datos.encf}`, centrado);
    doc
        .font('Helvetica')
        .fontSize(7.5)
        .text(`Fecha de emisión: ${datos.fechaEmision}`, centrado);
    if (datos.fechaVencimientoSecuencia) {
        doc.text(`Vence: ${datos.fechaVencimientoSecuencia}`, centrado);
    }
    if (datos.referencia) {
        doc.text(textoNcfModificado(datos.referencia), centrado);
    }
    const destino = (0, exports.leyendaDestino)(datos.tipo, opciones.copia);
    if (destino)
        doc.font('Helvetica-Bold').text(destino, centrado).font('Helvetica');
    if (datos.comprador) {
        separador();
        const c = datos.comprador;
        if (c.razonSocial)
            doc.text(`Cliente: ${c.razonSocial}`, x, doc.y, { width: ancho });
        if (c.rnc)
            doc.text(`RNC / Cédula: ${c.rnc}`, { width: ancho });
        if (c.identificadorExtranjero) {
            doc.text(`ID extranjero: ${c.identificadorExtranjero}`, { width: ancho });
        }
    }
    separador();
    doc.fontSize(7.5);
    for (const item of datos.items) {
        doc
            .font('Helvetica-Bold')
            .text((0, exports.textoLineaDetalle)(item), x, doc.y, { width: ancho });
        const ajuste = (item.recargo ?? 0) - (item.descuento ?? 0);
        const detalle = `${formatoCantidad.format(item.cantidad)} x ${(0, exports.formatearMonto)(item.precioUnitario)}  ${etiquetaITBIS(item.indicadorFacturacion)}${ajuste ? `  (${(0, exports.formatearMonto)(ajuste)})` : ''}`;
        filaDoble(detalle, (0, exports.formatearMonto)(item.monto));
    }
    separador();
    for (const [etiqueta, valor] of filasTotales(datos)) {
        filaDoble(etiqueta, (0, exports.formatearMonto)(valor));
    }
    doc.fontSize(9.5);
    filaDoble('TOTAL', (0, exports.formatearMonto)(datos.totales.montoTotal), true);
    doc.fontSize(7.5);
    if (datos.moneda) {
        doc.text(`Moneda: ${datos.moneda.tipo}`, x, doc.y, { width: ancho });
    }
    separador();
    const yQR = doc.y + 4;
    dibujarQR(doc, url, x + (ancho - LADO_QR_ROLLO) / 2, yQR, LADO_QR_ROLLO);
    doc.y = yQR + LADO_QR_ROLLO + 4;
    doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`Código de seguridad: ${datos.codigoSeguridad}`, x, doc.y, centrado);
    doc
        .font('Helvetica')
        .fontSize(7)
        .text(`Fecha de firma digital: ${datos.fechaFirma}`, centrado);
    const leyendas = leyendasPie(datos, opciones);
    if (leyendas.length) {
        doc.moveDown(0.4).fillColor(GRIS).text(leyendas.join('\n'), centrado);
    }
    return doc.y + MARGEN_ROLLO;
};
// ---------------------------------------------------------------------------
const aBuffer = (doc) => new Promise((resolve, reject) => {
    const partes = [];
    doc.on('data', (parte) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
});
const metadatos = (datos, opciones) => ({
    Title: `${datos.nombreTipo} ${datos.encf}`,
    Author: datos.emisor.razonSocial,
    Subject: `Representación impresa del e-CF ${datos.encf}`,
    Creator: 'dgii-ecf',
    Producer: 'dgii-ecf',
    CreationDate: opciones.creadoEn ?? new Date(),
});
/**
 * Arma la representación impresa (PDF) de un e-CF ya firmado, con su código
 * QR, el código de seguridad y la fecha de la firma digital.
 *
 * Sigue el modelo de la DGII: datos del emisor arriba a la izquierda, tipo y
 * e-NCF arriba a la derecha, detalle en el centro, totales en la última
 * página, y el QR abajo a la izquierda, a 2 cm o más del borde, con 22 mm o
 * más de lado y su margen blanco. Si el detalle ocupa varias páginas, cada
 * página repite el encabezado, el QR y el código, y lleva "Página X de Y".
 *
 * @param xmlFirmado e-CF firmado (el mismo que se envió a la DGII)
 * @param opciones Ver `OpcionesRepresentacionImpresa`
 * @returns El PDF en un `Buffer`
 */
const generarRepresentacionImpresa = async (xmlFirmado, opciones) => {
    if (!opciones?.ambiente) {
        throw new Error('Falta opciones.ambiente: el código QR depende del ambiente donde se envió el e-CF');
    }
    const datos = (0, datos_1.extraerDatosImpresion)(xmlFirmado);
    const url = (0, qr_1.urlCodigoQR)(datos, opciones.ambiente);
    const formato = opciones.formato ?? (datos.esConsumoMenor250k ? 'rollo80' : 'carta');
    if (formato === 'rollo80') {
        // Primero se mide el largo en una hoja muy alta y luego se dibuja en su medida.
        const borrador = new pdfkit_1.default({
            size: [ANCHO_ROLLO, 20000],
            margin: MARGEN_ROLLO,
            autoFirstPage: true,
        });
        const largo = dibujarRollo(borrador, datos, url, opciones);
        borrador.end();
        const doc = new pdfkit_1.default({
            size: [ANCHO_ROLLO, Math.ceil(largo)],
            margin: MARGEN_ROLLO,
            info: metadatos(datos, opciones),
        });
        const listo = aBuffer(doc);
        dibujarRollo(doc, datos, url, opciones);
        doc.end();
        return listo;
    }
    const doc = new pdfkit_1.default({
        size: formato === 'a4' ? 'A4' : 'LETTER',
        margin: MARGEN,
        bufferPages: true,
        info: metadatos(datos, opciones),
    });
    const listo = aBuffer(doc);
    dibujarHoja(doc, datos, url, opciones);
    doc.end();
    return listo;
};
exports.generarRepresentacionImpresa = generarRepresentacionImpresa;
//# sourceMappingURL=pdf.js.map