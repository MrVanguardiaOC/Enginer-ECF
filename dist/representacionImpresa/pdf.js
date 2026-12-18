"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarRepresentacionImpresa = exports.formatearMonto = void 0;
const pdfkit_1 = __importDefault(require("pdfkit"));
const qrcode_1 = __importDefault(require("qrcode"));
const datos_1 = require("./datos");
const qr_1 = require("./qr");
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
    const qr = qrcode_1.default.create(url, { errorCorrectionLevel: 'M' });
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
/** Filas de totales que aplican a este documento. */
const filasTotales = (datos) => {
    const t = datos.totales;
    const filas = [
        ['Subtotal gravado', t.montoGravadoTotal],
        ['Subtotal exento', t.montoExento],
        ['Total ISC específico', t.totalISCEspecifico],
        ['Total ISC ad valorem', t.totalISCAdvalorem],
        ['Total ITBIS', t.totalITBIS],
        ['Impuestos adicionales', t.montoImpuestoAdicional],
        ['Monto no facturable', t.montoNoFacturable],
        ['ITBIS retenido', t.totalITBISRetenido],
        ['ISR retenido', t.totalISRRetencion],
    ];
    return filas.filter((f) => f[1] !== undefined);
};
/** Textos del pie: la leyenda del cliente y la nota de envío diferido. */
const leyendasPie = (datos, opciones) => {
    const textos = [];
    if (datos.envioDiferido) {
        textos.push('Comprobante emitido en envío diferido: su validez fiscal se puede consultar en la DGII después de que se reciba.');
    }
    if (opciones.leyenda)
        textos.push(opciones.leyenda);
    return textos;
};
const dibujarHoja = (doc, datos, url, opciones) => {
    const ancho = doc.page.width - MARGEN * 2;
    const altoPie = LADO_QR + 44;
    const limiteInferior = () => doc.page.height - MARGEN - altoPie;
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
                e.municipio ? `Municipio: ${e.municipio}` : '',
                e.provincia ? `Provincia: ${e.provincia}` : '',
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
            doc.text(`e-NCF modificado: ${datos.referencia.ncfModificado}`, {
                width: anchoDer,
                align: 'right',
            });
            if (datos.referencia.codigoModificacion) {
                doc.text(`Código de modificación: ${datos.referencia.codigoModificacion}`, { width: anchoDer, align: 'right' });
            }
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
        const celdas = [
            formatoCantidad.format(item.cantidad),
            item.nombre,
            item.unidadMedida ?? '',
            (0, exports.formatearMonto)(item.precioUnitario),
            etiquetaITBIS(item.indicadorFacturacion),
            ajuste,
            (0, exports.formatearMonto)(item.monto),
        ];
        doc.font('Helvetica').fontSize(8);
        const anchoDesc = columnas[1].ancho - relleno * 2;
        let alto = doc.heightOfString(item.nombre, { width: anchoDesc });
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
        doc.text(`e-NCF modificado: ${datos.referencia.ncfModificado}`, centrado);
    }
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
        doc.font('Helvetica-Bold').text(item.nombre, x, doc.y, { width: ancho });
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