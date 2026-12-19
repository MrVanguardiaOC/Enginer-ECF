"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generarFormato606 = exports.FORMAS_PAGO_606 = exports.TIPOS_RETENCION_ISR_606 = exports.TIPOS_COSTOS_GASTOS_606 = void 0;
const identificadores_1 = require("../validation/identificadores");
const comun_1 = require("./comun");
/**
 * Formato de Envío de Costos y Gastos (606).
 *
 * Fuente: Norma General 07-2018 de la DGII, artículo 3 y Anexo A
 * (encabezado, 23 campos de detalle y sus tablas), vigente desde el período
 * de mayo 2018. El TXT lleva los campos separados por pipe (`|`).
 */
/** Tabla de clasificación de Costos y Gastos (campo 3), del Anexo A. */
exports.TIPOS_COSTOS_GASTOS_606 = {
    1: 'Gastos de personal',
    2: 'Gastos por trabajos, suministros y servicios',
    3: 'Arrendamientos',
    4: 'Gastos de activos fijos',
    5: 'Gastos de representación',
    6: 'Otras deducciones admitidas',
    7: 'Gastos financieros',
    8: 'Gastos extraordinarios',
    9: 'Compras y gastos que formarán parte del costo de venta',
    10: 'Adquisiciones de activos',
    11: 'Gastos de seguros',
};
/** Tabla de tipo de retención en ISR (campo 17), del Anexo A. */
exports.TIPOS_RETENCION_ISR_606 = {
    1: 'Alquileres',
    2: 'Honorarios por servicios',
    3: 'Otras rentas',
    4: 'Otras rentas (rentas presuntas)',
    5: 'Intereses pagados a personas jurídicas residentes',
    6: 'Intereses pagados a personas físicas residentes',
    7: 'Retención por proveedores del Estado',
    8: 'Juegos telefónicos',
};
/** Tabla de formas de pago (campo 23), del Anexo A. */
exports.FORMAS_PAGO_606 = {
    1: 'Efectivo',
    2: 'Cheques/transferencias/depósito',
    3: 'Tarjeta crédito/débito',
    4: 'Compra a crédito',
    5: 'Permuta',
    6: 'Notas de crédito',
    7: 'Mixto',
};
const opcional = (valor) => valor === undefined ? '' : (0, comun_1.montoFormato)(valor);
/**
 * Arma el Formato 606 de un período con el encabezado y los 23 campos del
 * Anexo A de la NG 07-2018, y revisa cada compra:
 *
 * - RNC (9 dígitos) o cédula (11) del proveedor; el tipo de id sale del largo.
 * - Códigos de las tablas: costos y gastos 1 a 11, retención ISR 1 a 8,
 *   forma de pago 1 a 7.
 * - NCF con forma de NCF o e-NCF, fechas reales en `AAAAMMDD`.
 * - Montos no negativos, con dos decimales como mucho y que quepan en 12
 *   posiciones con el punto.
 * - Calcula el total facturado (campo 10) y el ITBIS por adelantar (campo 15)
 *   como manda la norma.
 * - Una retención de renta necesita su tipo de retención, y el ITBIS y el
 *   ISR percibidos dan error porque la norma dice que no están habilitados.
 *
 * La DGII hace la validación final cuando recibe el archivo (artículo 10 de
 * la norma). Antes de subirlo puedes pasarlo por su herramienta de
 * pre-validación.
 *
 * @param rncOCedula RNC o cédula de quien remite
 * @param periodo Período `AAAAMM`, desde 201805
 * @param compras Compras del período
 */
const generarFormato606 = (rncOCedula, periodo, compras) => {
    const errores = [];
    const avisos = [];
    const remitente = (0, comun_1.revisarRemitente)(rncOCedula);
    if (remitente.error) {
        errores.push({ linea: 0, campo: 'RNC o Cédula', mensaje: remitente.error });
    }
    const errorPeriodo = (0, comun_1.revisarPeriodoNG0718)(periodo);
    if (errorPeriodo) {
        errores.push({ linea: 0, campo: 'Periodo', mensaje: errorPeriodo });
    }
    if (compras.length === 0) {
        errores.push({
            linea: 0,
            campo: 'Cantidad Registros',
            mensaje: 'No hay registros: sin operaciones, el 606 se presenta como informativo en cero (artículo 8, párrafo II de la NG 07-2018)',
        });
    }
    const vistos = new Map();
    const registros = compras.map((c, i) => {
        const linea = i + 1;
        const error = (campo, mensaje) => errores.push({ linea, campo, mensaje });
        const monto = (campo, valor, obligatorio = false) => {
            if (valor === undefined || valor === null || valor === '') {
                return obligatorio ? 0 : undefined;
            }
            const problema = (0, comun_1.revisarMonto)(valor);
            if (problema) {
                error(campo, problema);
                return undefined;
            }
            return (0, comun_1.leerMonto)(valor);
        };
        const id = (0, identificadores_1.validarRNCoCedula)(c.rncOCedula);
        if (!id.formatoValido) {
            error('RNC o Cédula', `${c.rncOCedula || '(vacío)'} no es un RNC (9 dígitos) ni una cédula (11 dígitos)`);
        }
        else if (!id.digitoValido) {
            error('RNC o Cédula', `El dígito verificador de ${id.numero} no cuadra`);
        }
        const tipoId = id.numero.length === 11 ? 2 : 1;
        if (!Number.isInteger(c.tipoBienesServicios) ||
            !(c.tipoBienesServicios in exports.TIPOS_COSTOS_GASTOS_606)) {
            error('Tipo Bienes y Servicios Comprados', `El código ${c.tipoBienesServicios} no existe; van del 1 al 11`);
        }
        const ncf = String(c.ncf ?? '')
            .trim()
            .toUpperCase();
        if (!(0, comun_1.esNumeroComprobante)(ncf)) {
            error('NCF', `${ncf || '(vacío)'} no tiene forma de NCF ni de e-NCF`);
        }
        const clave = `${id.numero}|${ncf}`;
        const previo = vistos.get(clave);
        if (ncf && previo !== undefined) {
            error('NCF', `${ncf} de ${id.numero} ya está en la línea ${previo}`);
        }
        else if (ncf) {
            vistos.set(clave, linea);
        }
        const ncfModificado = String(c.ncfModificado ?? '')
            .trim()
            .toUpperCase();
        if (ncfModificado && !(0, comun_1.esNumeroComprobante)(ncfModificado)) {
            error('NCF o Documento Modificado', `${ncfModificado} no tiene forma de NCF ni de e-NCF`);
        }
        const fechaComprobante = (0, comun_1.fechaFormato)(c.fechaComprobante);
        if (!fechaComprobante) {
            error('Fecha Comprobante', `${String(c.fechaComprobante)} no es una fecha real`);
        }
        let fechaPago = '';
        if (c.fechaPago !== undefined && c.fechaPago !== '') {
            fechaPago = (0, comun_1.fechaFormato)(c.fechaPago) ?? '';
            if (!fechaPago) {
                error('Fecha Pago', `${String(c.fechaPago)} no es una fecha real`);
            }
        }
        const montoServicios = monto('Monto Facturado en Servicios', c.montoServicios, true) ?? 0;
        const montoBienes = monto('Monto Facturado en Bienes', c.montoBienes, true) ?? 0;
        const itbisFacturado = monto('ITBIS Facturado', c.itbisFacturado, true) ?? 0;
        const itbisRetenido = monto('ITBIS Retenido', c.itbisRetenido);
        const itbisProporcionalidad = monto('ITBIS sujeto a Proporcionalidad', c.itbisProporcionalidad);
        const itbisLlevadoAlCosto = monto('ITBIS llevado al Costo', c.itbisLlevadoAlCosto);
        const itbisPercibido = monto('ITBIS percibido', c.itbisPercibido);
        const montoRetencionRenta = monto('Monto Retención Renta', c.montoRetencionRenta);
        const isrPercibido = monto('ISR Percibido', c.isrPercibido);
        const impuestoSelectivo = monto('Impuesto Selectivo al Consumo', c.impuestoSelectivo);
        const otrosImpuestos = monto('Otros Impuestos/Tasas', c.otrosImpuestos);
        const propinaLegal = monto('Monto Propina Legal', c.propinaLegal);
        if (itbisPercibido) {
            error('ITBIS percibido en compras', 'La NG 07-2018 dice que este campo no está habilitado todavía');
        }
        if (isrPercibido) {
            error('ISR Percibido en compras', 'La NG 07-2018 dice que este campo no está habilitado todavía');
        }
        if ((itbisLlevadoAlCosto ?? 0) > itbisFacturado) {
            error('ITBIS llevado al Costo', 'No puede ser mayor que el ITBIS facturado');
        }
        if ((itbisRetenido ?? 0) > itbisFacturado) {
            error('ITBIS Retenido', 'No puede ser mayor que el ITBIS facturado');
        }
        const tipoRetencionISR = c.tipoRetencionISR;
        if (tipoRetencionISR !== undefined &&
            (!Number.isInteger(tipoRetencionISR) ||
                !(tipoRetencionISR in exports.TIPOS_RETENCION_ISR_606))) {
            error('Tipo de Retención en ISR', `El código ${tipoRetencionISR} no existe; van del 1 al 8`);
        }
        if (montoRetencionRenta && tipoRetencionISR === undefined) {
            error('Tipo de Retención en ISR', 'Hay retención de renta pero falta el tipo de retención');
        }
        if ((itbisRetenido || montoRetencionRenta) && !fechaPago) {
            avisos.push({
                linea,
                campo: 'Fecha Pago',
                mensaje: 'Hay retenciones y no hay fecha de pago; la retención se hace al pagar',
            });
        }
        if (!Number.isInteger(c.formaPago) || !(c.formaPago in exports.FORMAS_PAGO_606)) {
            error('Forma de Pago', `El código ${c.formaPago} no existe; van del 1 al 7`);
        }
        const totalMontoFacturado = Math.round((montoServicios + montoBienes) * 100) / 100;
        if ((0, comun_1.montoFormato)(totalMontoFacturado).length > 12) {
            error('Total Monto Facturado', 'No cabe en 12 posiciones');
        }
        return {
            rncOCedula: id.numero,
            tipoId,
            tipoBienesServicios: c.tipoBienesServicios,
            ncf,
            ncfModificado,
            fechaComprobante: fechaComprobante ?? '',
            fechaPago,
            montoServicios,
            montoBienes,
            totalMontoFacturado,
            itbisFacturado,
            itbisRetenido,
            itbisProporcionalidad,
            itbisLlevadoAlCosto,
            itbisPorAdelantar: Math.round((itbisFacturado - (itbisLlevadoAlCosto ?? 0)) * 100) / 100,
            itbisPercibido,
            tipoRetencionISR,
            montoRetencionRenta,
            isrPercibido,
            impuestoSelectivo,
            otrosImpuestos,
            propinaLegal,
            formaPago: c.formaPago,
        };
    });
    const filas = registros.map((r) => [
        r.rncOCedula,
        String(r.tipoId),
        (0, comun_1.codigoDosPosiciones)(r.tipoBienesServicios),
        r.ncf,
        r.ncfModificado,
        r.fechaComprobante,
        r.fechaPago,
        (0, comun_1.montoFormato)(r.montoServicios),
        (0, comun_1.montoFormato)(r.montoBienes),
        (0, comun_1.montoFormato)(r.totalMontoFacturado),
        (0, comun_1.montoFormato)(r.itbisFacturado),
        opcional(r.itbisRetenido),
        opcional(r.itbisProporcionalidad),
        opcional(r.itbisLlevadoAlCosto),
        (0, comun_1.montoFormato)(r.itbisPorAdelantar),
        opcional(r.itbisPercibido),
        r.tipoRetencionISR === undefined
            ? ''
            : (0, comun_1.codigoDosPosiciones)(r.tipoRetencionISR),
        opcional(r.montoRetencionRenta),
        opcional(r.isrPercibido),
        opcional(r.impuestoSelectivo),
        opcional(r.otrosImpuestos),
        opcional(r.propinaLegal),
        (0, comun_1.codigoDosPosiciones)(r.formaPago),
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
        nombreArchivo: (0, comun_1.nombreArchivoFormato)('606', remitente.numero, periodo),
        fechaLimite: errorPeriodo ? undefined : (0, comun_1.fechaLimiteEnvioFormato)(periodo),
        txt: errores.length
            ? ''
            : (0, comun_1.armarTxtFormato)('606', remitente.numero, periodo, filas),
    };
};
exports.generarFormato606 = generarFormato606;
//# sourceMappingURL=formato606.js.map