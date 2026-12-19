"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ColaEnvios = exports.ENCFDuplicadoError = void 0;
const crypto_1 = require("crypto");
const DgiiApiError_1 = require("../networking/DgiiApiError");
const types_1 = require("../networking/types");
const lectorXml_1 = require("../utils/lectorXml");
const convertECF32ToRFCE_1 = require("../utils/convertECF32ToRFCE");
const isSummaryInvoice_1 = require("../utils/isSummaryInvoice");
const encf_1 = require("../validation/encf");
const preEnvio_1 = require("../validation/preEnvio");
const AlmacenMemoria_1 = require("./AlmacenMemoria");
const plazos_1 = require("./plazos");
const tipos_1 = require("./tipos");
/** Lo lanza `encolar` cuando el e-NCF ya está en la cola con otro XML. */
class ENCFDuplicadoError extends Error {
    item;
    constructor(item) {
        super(`El e-NCF ${item.encf} del emisor ${item.rncEmisor} ya está en la cola con otro XML (estado: ${item.estado}). ` +
            'Un e-NCF se envía una sola vez: usa una secuencia nueva.');
        this.item = item;
        this.name = 'ENCFDuplicadoError';
        Object.setPrototypeOf(this, ENCFDuplicadoError.prototype);
    }
}
exports.ENCFDuplicadoError = ENCFDuplicadoError;
const huella = (xml) => (0, crypto_1.createHash)('sha256').update(xml, 'utf8').digest('hex');
const ESTADO_POR_DGII = {
    [types_1.TrackStatusEnum.ACCEPTED]: 'aceptado',
    [types_1.TrackStatusEnum.CONDITIONAL_ACCEPTED]: 'aceptadoCondicional',
    [types_1.TrackStatusEnum.REJECTED]: 'rechazado',
};
const ESTADO_POR_CODIGO = {
    1: 'aceptado',
    2: 'rechazado',
    4: 'aceptadoCondicional',
};
/**
 * ¿Un error de envío deja la duda de si la DGII recibió el documento? Sí,
 * salvo que la DGII haya contestado con un 4xx que no sea 408 ni 429: en ese
 * caso dijo que no.
 */
const esIncierto = (err) => {
    const status = err instanceof DgiiApiError_1.DgiiApiError ? err.status : undefined;
    if (status === undefined)
        return true;
    return !(status >= 400 && status < 500 && status !== 408 && status !== 429);
};
const textoError = (err) => err instanceof Error ? err.message : String(err);
/**
 * Cola de envíos a la DGII con reintentos, que nunca manda dos veces el mismo
 * e-CF.
 *
 * - **Idempotencia por e-NCF.** La llave es RNC emisor + e-NCF. Encolar el
 *   mismo XML dos veces devuelve el mismo item; encolar otro XML con un e-NCF
 *   que ya está lanza `ENCFDuplicadoError`.
 * - **Sin duplicados por respuestas perdidas.** Si un envío se corta sin
 *   respuesta, o el proceso se cae a mitad, antes de reenviar se pregunta a
 *   la DGII (`checkDocumentStatus`) si ya lo tiene.
 * - **Reintentos con espera exponencial**, hasta `maxIntentos`.
 * - **Consulta del resultado** por trackId hasta que la DGII decida.
 * - **Almacén intercambiable**: memoria, archivo JSON o tu base de datos.
 *
 * @example
 * const cola = new ColaEnvios(ecf, {
 *   almacen: new AlmacenArchivo('./datos/cola-ecf.json'),
 *   firmante: new Signature(key, cert),
 *   alCambiarEstado: (item) => console.log(item.encf, item.estado),
 * });
 * await cola.encolar(xmlFirmado);
 * cola.iniciar();
 */
class ColaEnvios {
    dgii;
    opciones;
    almacen;
    op;
    pasada;
    temporizador;
    constructor(dgii, opciones = {}) {
        this.dgii = dgii;
        this.opciones = opciones;
        this.almacen = opciones.almacen ?? new AlmacenMemoria_1.AlmacenMemoria();
        this.op = {
            maxIntentos: opciones.maxIntentos ?? 8,
            esperaInicialMs: opciones.esperaInicialMs ?? 5_000,
            esperaMaximaMs: opciones.esperaMaximaMs ?? 10 * 60_000,
            intervaloConsultaMs: opciones.intervaloConsultaMs ?? 3_000,
            vencimientoEnvioMs: opciones.vencimientoEnvioMs ?? 5 * 60_000,
            concurrencia: Math.max(1, opciones.concurrencia ?? 4),
            intervaloMs: opciones.intervaloMs ?? 2_000,
            ahora: opciones.ahora ?? Date.now,
        };
        if (this.op.maxIntentos < 1)
            throw new Error('maxIntentos tiene que ser 1 o más');
    }
    /**
     * Mete un e-CF firmado en la cola. No envía nada: eso lo hace `procesar()`.
     *
     * @returns El item guardado (el que ya estaba, si es el mismo XML)
     * @throws ENCFDuplicadoError si el e-NCF ya está con otro XML
     * @throws Error si el XML no pasa `validarECFAntesDeEnviar`, o si es un
     *   e-CF 32 menor de RD$250,000 y no hay `firmante` para el RFCE
     */
    async encolar(xmlFirmado, opciones = {}) {
        const lector = (0, lectorXml_1.crearLectorXml)(xmlFirmado);
        if (lector.raiz !== 'ECF') {
            throw new Error('La cola recibe el e-CF completo y firmado (<ECF>)');
        }
        const rncEmisor = lector.texto('Encabezado/Emisor/RNCEmisor') ?? '';
        const encf = lector.texto('Encabezado/IdDoc/eNCF') ?? '';
        const tipo = Number(lector.texto('Encabezado/IdDoc/TipoeCF'));
        const montoTotal = Number(lector.texto('Encabezado/Totales/MontoTotal'));
        if (!rncEmisor || !encf || !Number.isFinite(montoTotal)) {
            throw new Error('Al e-CF le falta RNCEmisor, eNCF o MontoTotal');
        }
        if (!lector.texto('Signature/SignatureValue')) {
            throw new Error(`El e-CF ${encf} no está firmado`);
        }
        const id = `${rncEmisor}-${encf}`;
        const suHuella = huella(xmlFirmado);
        // Si ya está, no hace falta validar ni firmar de nuevo.
        const existente = await this.almacen.obtener(id);
        if (existente)
            return this.mismoODuplicado(existente, suHuella);
        if (!opciones.sinValidar) {
            const { errores } = (0, preEnvio_1.validarECFAntesDeEnviar)(xmlFirmado, {
                requiereFirma: true,
            });
            if (errores.length) {
                throw new Error(`El e-CF ${encf} no pasa la validación: ` +
                    errores.map((e) => `${e.campo}: ${e.mensaje}`).join('; '));
            }
        }
        const destino = (0, isSummaryInvoice_1.isSummaryInvoice)(encf, montoTotal) ? 'RFCE' : 'ECF';
        let rfce;
        let codigoSeguridad;
        if (destino === 'RFCE') {
            if (!this.opciones.firmante) {
                throw new Error(`El e-CF ${encf} es una factura de consumo menor de RD$250,000: se envía como resumen RFCE ` +
                    'y la cola necesita la opción `firmante` para firmarlo');
            }
            const resumen = (0, convertECF32ToRFCE_1.convertECF32ToRFCE)(xmlFirmado);
            rfce = this.opciones.firmante.signXml(resumen.xml, 'RFCE');
            codigoSeguridad = resumen.securityCode;
        }
        const ahora = this.op.ahora();
        const item = {
            id,
            rncEmisor,
            encf,
            tipo,
            montoTotal,
            destino,
            xml: xmlFirmado,
            rfce,
            codigoSeguridad,
            rncComprador: lector.texto('Encabezado/Comprador/RNCComprador'),
            firmadoEn: (0, plazos_1.leerFechaHoraFirma)(lector.texto('FechaHoraFirma')),
            huella: suHuella,
            nombreArchivo: (0, encf_1.nombreArchivoECF)(rncEmisor, encf),
            estado: 'pendiente',
            intentos: 0,
            consultas: 0,
            proximoIntento: ahora,
            envioIncierto: false,
            creado: ahora,
            actualizado: ahora,
            version: 1,
            datos: opciones.datos,
        };
        const { creado, item: guardado } = await this.almacen.agregarSiNoExiste(item);
        if (!creado)
            return this.mismoODuplicado(guardado, suHuella);
        this.avisar(guardado, undefined);
        return guardado;
    }
    /** Un documento por su e-NCF. */
    obtener(rncEmisor, encf) {
        return this.almacen.obtener(`${rncEmisor}-${encf}`);
    }
    /** Documentos en esos estados (todos si no se pasa ninguno). */
    listar(estados) {
        return this.almacen.listar(estados);
    }
    /**
     * Vuelve a poner en `pendiente` un documento `fallido` para darle otra
     * tanda de intentos. Antes de reenviar se consulta a la DGII, como siempre
     * que hubo dudas.
     */
    async reintentar(rncEmisor, encf) {
        const item = await this.obtener(rncEmisor, encf);
        if (!item)
            throw new Error(`El e-NCF ${encf} no está en la cola`);
        if (item.estado !== 'fallido') {
            throw new Error(`Solo se reintenta un documento fallido; ${encf} está ${item.estado}`);
        }
        const nuevo = await this.cambiar(item, {
            estado: 'pendiente',
            intentos: 0,
            envioIncierto: true,
            proximoIntento: this.op.ahora(),
        });
        if (!nuevo)
            throw new Error(`Otro proceso cambió ${encf} al mismo tiempo; vuelve a intentarlo`);
        return nuevo;
    }
    /**
     * Una pasada: envía lo pendiente que ya toca y consulta lo que espera
     * resultado. Si ya hay una pasada corriendo, devuelve esa misma.
     */
    procesar() {
        this.pasada ??= this.unaPasada().finally(() => {
            this.pasada = undefined;
        });
        return this.pasada;
    }
    /** Corre `procesar()` cada `intervaloMs` hasta `detener()`. */
    iniciar() {
        if (this.temporizador)
            return;
        const vuelta = () => {
            this.procesar()
                .catch((err) => this.opciones.alError?.(err))
                .finally(() => {
                if (this.temporizador)
                    this.temporizador = setTimeout(vuelta, this.op.intervaloMs);
            });
        };
        this.temporizador = setTimeout(vuelta, 0);
    }
    /** Para las pasadas automáticas y espera la que esté corriendo. */
    async detener() {
        if (this.temporizador)
            clearTimeout(this.temporizador);
        this.temporizador = undefined;
        await this.pasada?.catch(() => undefined);
    }
    /**
     * Saca un documento de la cola. Solo se permite en estados finales, para
     * no perder la pista de algo que la DGII pudo haber recibido.
     */
    async eliminar(rncEmisor, encf) {
        const item = await this.obtener(rncEmisor, encf);
        if (!item)
            return;
        if (!tipos_1.ESTADOS_FINALES.includes(item.estado)) {
            throw new Error(`No se elimina ${encf} mientras está ${item.estado}`);
        }
        await this.almacen.eliminar(item.id);
    }
    // -------------------------------------------------------------------------
    mismoODuplicado(item, suHuella) {
        if (item.huella === suHuella)
            return item;
        throw new ENCFDuplicadoError(item);
    }
    avisar(item, anterior) {
        if (item.estado === anterior)
            return;
        try {
            this.opciones.alCambiarEstado?.(item, anterior);
        }
        catch {
            // Un error en tu callback no debe trabar la cola.
        }
    }
    /** Guarda cambios con control de versión. `undefined` si otro proceso se adelantó. */
    async cambiar(item, cambios) {
        const ahora = this.op.ahora();
        const nuevo = {
            ...item,
            ...cambios,
            ...(0, plazos_1.marcasDePlazo)(item, cambios, ahora, this.opciones.feriados),
            version: item.version + 1,
            actualizado: ahora,
        };
        if (!(await this.almacen.actualizar(nuevo, item.version)))
            return undefined;
        this.avisar(nuevo, item.estado);
        return nuevo;
    }
    espera(intento, base) {
        const ms = base * 2 ** Math.max(0, intento - 1);
        return Math.min(ms, this.op.esperaMaximaMs);
    }
    async unaPasada() {
        const ahora = this.op.ahora();
        const resultado = {
            revisados: 0,
            enviados: 0,
            consultados: 0,
            finalizados: 0,
        };
        const items = await this.almacen.listar([
            'pendiente',
            'enviando',
            'esperandoResultado',
        ]);
        const tocan = items
            .filter((i) => i.estado === 'enviando'
            ? ahora - (i.enviandoDesde ?? 0) >= this.op.vencimientoEnvioMs
            : i.proximoIntento <= ahora)
            .sort((a, b) => a.proximoIntento - b.proximoIntento);
        let siguiente = 0;
        const trabajador = async () => {
            while (siguiente < tocan.length) {
                const item = tocan[siguiente++];
                resultado.revisados += 1;
                const final = await this.procesarItem(item, resultado);
                if (final && tipos_1.ESTADOS_FINALES.includes(final.estado))
                    resultado.finalizados += 1;
            }
        };
        await Promise.all(Array.from({ length: Math.min(this.op.concurrencia, tocan.length) }, trabajador));
        return resultado;
    }
    async procesarItem(item, resultado) {
        // Un envío que quedó colgado: el proceso se cayó o se cortó a mitad.
        if (item.estado === 'enviando') {
            const recuperado = await this.cambiar(item, {
                estado: 'pendiente',
                envioIncierto: true,
                enviandoDesde: undefined,
                ultimoError: 'El envío quedó a medias; se consulta a la DGII antes de reenviar',
            });
            if (!recuperado)
                return undefined;
            item = recuperado;
        }
        if (item.estado === 'esperandoResultado') {
            resultado.consultados += 1;
            return this.consultarResultado(item);
        }
        return this.enviar(item, resultado);
    }
    async enviar(item, resultado) {
        // Antes de reenviar algo que pudo haber llegado, se pregunta a la DGII.
        if (item.envioIncierto) {
            let estado;
            try {
                estado = await this.dgii.checkDocumentStatus({
                    rncEmisor: item.rncEmisor,
                    encf: item.encf,
                    montoTotal: item.montoTotal,
                    codigoSeguridad: item.codigoSeguridad,
                    rncComprador: item.rncComprador,
                });
            }
            catch (err) {
                // Sin poder consultar no se reenvía: se deja para la próxima.
                return this.cambiar(item, {
                    ultimoError: `No se pudo consultar a la DGII antes de reenviar: ${textoError(err)}`,
                    proximoIntento: this.op.ahora() +
                        this.espera(item.intentos || 1, this.op.esperaInicialMs),
                });
            }
            if (estado.status === types_1.TrackStatusEnum.IN_PROCESS && estado.trackId) {
                return this.cambiar(item, {
                    estado: 'esperandoResultado',
                    trackId: estado.trackId,
                    envioIncierto: false,
                    proximoIntento: this.op.ahora(),
                });
            }
            const final = ESTADO_POR_DGII[estado.status];
            if (final) {
                const mensajes = estado.inquiry && 'mensajes' in estado.inquiry
                    ? (estado.inquiry.mensajes ??
                        item.mensajes)
                    : item.mensajes;
                return this.cambiar(item, {
                    estado: final,
                    trackId: estado.trackId ?? item.trackId,
                    envioIncierto: false,
                    mensajes,
                });
            }
            // No encontrado: se puede enviar.
        }
        const reclamado = await this.cambiar(item, {
            estado: 'enviando',
            enviandoDesde: this.op.ahora(),
            intentos: item.intentos + 1,
        });
        if (!reclamado)
            return undefined;
        resultado.enviados += 1;
        try {
            if (reclamado.destino === 'RFCE') {
                const r = await this.dgii.sendSummary(reclamado.rfce, reclamado.nombreArchivo);
                const estado = ESTADO_POR_CODIGO[Number(r?.codigo)];
                if (!estado)
                    throw new Error(`Respuesta inesperada de recepción FC: ${JSON.stringify(r?.estado)}`);
                return this.cambiar(reclamado, {
                    estado,
                    enviandoDesde: undefined,
                    envioIncierto: false,
                    mensajes: r?.mensajes,
                    ultimoError: undefined,
                });
            }
            const r = await this.dgii.sendElectronicDocument(reclamado.xml, reclamado.nombreArchivo);
            if (!r?.trackId) {
                throw new Error(r?.error
                    ? `La DGII no dio trackId: ${r.error}`
                    : 'La DGII no dio trackId');
            }
            return this.cambiar(reclamado, {
                estado: 'esperandoResultado',
                trackId: r.trackId,
                enviandoDesde: undefined,
                envioIncierto: false,
                consultas: 0,
                proximoIntento: this.op.ahora() + this.op.intervaloConsultaMs,
                ultimoError: undefined,
            });
        }
        catch (err) {
            const incierto = esIncierto(err);
            if (!incierto) {
                // La DGII contestó que no (4xx): reenviar lo mismo no lo va a arreglar.
                return this.cambiar(reclamado, {
                    estado: 'rechazado',
                    enviandoDesde: undefined,
                    envioIncierto: false,
                    mensajes: err instanceof DgiiApiError_1.DgiiApiError ? err.mensajes : undefined,
                    ultimoError: textoError(err),
                });
            }
            const agotado = reclamado.intentos >= this.op.maxIntentos;
            return this.cambiar(reclamado, {
                estado: agotado ? 'fallido' : 'pendiente',
                enviandoDesde: undefined,
                envioIncierto: true,
                ultimoError: textoError(err),
                proximoIntento: this.op.ahora() +
                    this.espera(reclamado.intentos, this.op.esperaInicialMs),
            });
        }
    }
    async consultarResultado(item) {
        const consultas = item.consultas + 1;
        const siguiente = () => this.op.ahora() + this.espera(consultas, this.op.intervaloConsultaMs);
        let r;
        try {
            r = await this.dgii.statusTrackId(item.trackId);
        }
        catch (err) {
            return this.cambiar(item, {
                consultas,
                ultimoError: `No se pudo consultar el resultado: ${textoError(err)}`,
                proximoIntento: siguiente(),
            });
        }
        const estado = ESTADO_POR_CODIGO[Number(r?.codigo)];
        if (!estado) {
            // 3 (En Proceso) o 0 (todavía no registrado): se vuelve a consultar.
            return this.cambiar(item, { consultas, proximoIntento: siguiente() });
        }
        return this.cambiar(item, {
            estado,
            consultas,
            mensajes: r?.mensajes,
            ultimoError: undefined,
        });
    }
}
exports.ColaEnvios = ColaEnvios;
exports.default = ColaEnvios;
//# sourceMappingURL=ColaEnvios.js.map