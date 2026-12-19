"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extraerDatosImpresion = void 0;
const lectorXml_1 = require("../utils/lectorXml");
const getCodeSixDigitfromSignature_1 = require("../utils/getCodeSixDigitfromSignature");
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const encf_1 = require("../validation/encf");
const numero = (valor) => {
    if (valor === undefined)
        return undefined;
    const n = Number(valor.replace(/,/g, ''));
    return Number.isFinite(n) ? n : undefined;
};
/**
 * Lee de un e-CF firmado los datos que pide la representación impresa.
 *
 * @param xmlFirmado e-CF ya firmado (con `Signature` y `FechaHoraFirma`)
 * @throws Error si el XML no es un `ECF`, no está firmado o le falta un dato obligatorio
 */
const extraerDatosImpresion = (xmlFirmado) => {
    const xml = (0, lectorXml_1.crearLectorXml)(xmlFirmado);
    if (xml.raiz !== 'ECF') {
        throw new Error(`La representación impresa se arma desde el e-CF completo (<ECF>), no desde <${xml.raiz}>`);
    }
    const faltan = [];
    const obligatorio = (ruta) => {
        const valor = xml.texto(ruta);
        if (!valor)
            faltan.push(ruta);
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
        throw new Error(`No se puede imprimir el e-CF: faltan ${faltan.join(', ')}`);
    }
    const codigoSeguridad = (0, getCodeSixDigitfromSignature_1.getCodeSixDigitfromSignature)(xmlFirmado) ?? '';
    const comprador = {
        rnc: xml.texto('Encabezado/Comprador/RNCComprador'),
        identificadorExtranjero: xml.texto('Encabezado/Comprador/IdentificadorExtranjero'),
        razonSocial: xml.texto('Encabezado/Comprador/RazonSocialComprador'),
        direccion: xml.texto('Encabezado/Comprador/DireccionComprador'),
    };
    const hayComprador = Object.values(comprador).some(Boolean);
    const ncfModificado = xml.texto('InformacionReferencia/NCFModificado');
    const tipoMoneda = xml.texto('Encabezado/OtraMoneda/TipoMoneda');
    const items = xml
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
    const ajustes = xml
        .nodos('DescuentosORecargos/DescuentoORecargo')
        .map((nodo) => ({
        tipo: xml.texto('TipoAjuste', nodo) === 'R'
            ? 'recargo'
            : 'descuento',
        descripcion: xml.texto('DescripcionDescuentooRecargo', nodo),
        porcentaje: xml.texto('TipoValor', nodo) === '%'
            ? numero(xml.texto('ValorDescuentooRecargo', nodo))
            : undefined,
        monto: numero(xml.texto('MontoDescuentooRecargo', nodo)) ?? 0,
    }));
    const total = (campo) => numero(xml.texto(`Encabezado/Totales/${campo}`));
    /** Suma un campo de todos los impuestos adicionales; `undefined` si no hay ninguno. */
    const sumaImpuesto = (campo) => {
        const valores = xml
            .nodos('Encabezado/Totales/ImpuestosAdicionales/ImpuestoAdicional')
            .map((nodo) => numero(xml.texto(campo, nodo)))
            .filter((v) => v !== undefined);
        return valores.length
            ? Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100
            : undefined;
    };
    /** Suma `OtrosImpuestosAdicionales` de los códigos indicados. */
    const otrosDe = (codigos) => {
        const valores = xml
            .nodos('Encabezado/Totales/ImpuestosAdicionales/ImpuestoAdicional')
            .filter((nodo) => codigos.includes(xml.texto('TipoImpuesto', nodo) ?? ''))
            .map((nodo) => numero(xml.texto('OtrosImpuestosAdicionales', nodo)))
            .filter((v) => v !== undefined);
        return valores.length
            ? Math.round(valores.reduce((a, b) => a + b, 0) * 100) / 100
            : undefined;
    };
    return {
        tipo,
        nombreTipo: encf_1.TIPOS_ECF[tipo] ?? `Comprobante tipo ${tipo}`,
        encf,
        fechaEmision,
        fechaVencimientoSecuencia: tipo === 32 || tipo === 34
            ? undefined
            : xml.texto('Encabezado/IdDoc/FechaVencimientoSecuencia'),
        fechaFirma,
        codigoSeguridad,
        envioDiferido: xml.texto('Encabezado/IdDoc/IndicadorEnvioDiferido') === '1',
        esConsumoMenor250k: (0, isSummaryInvoice_1.isSummaryInvoice)(encf, montoTotal),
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
                fechaNCFModificado: xml.texto('InformacionReferencia/FechaNCFModificado'),
                codigoModificacion: xml.texto('InformacionReferencia/CodigoModificacion'),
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
            totalISCEspecifico: sumaImpuesto('MontoImpuestoSelectivoConsumoEspecifico'),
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
exports.extraerDatosImpresion = extraerDatosImpresion;
//# sourceMappingURL=datos.js.map