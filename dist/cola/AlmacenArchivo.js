"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlmacenArchivo = void 0;
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
const crypto_1 = require("crypto");
const AlmacenMemoria_1 = require("./AlmacenMemoria");
/**
 * Almacén en un archivo JSON. Cada cambio se escribe a un archivo temporal y
 * luego se renombra encima del original, así un corte de luz no deja el
 * archivo a medias. Las escrituras van una detrás de otra.
 *
 * Sirve para un solo proceso. El archivo guarda XML firmados con datos de tus
 * clientes: guárdalo en una carpeta privada (se crea con permisos 600).
 */
class AlmacenArchivo extends AlmacenMemoria_1.AlmacenMemoria {
    ruta;
    cargado;
    escritura = Promise.resolve();
    constructor(ruta) {
        super();
        this.ruta = ruta;
    }
    /** Lee el archivo una vez. Las demás operaciones lo llaman solas. */
    cargar() {
        this.cargado ??= (async () => {
            let texto;
            try {
                texto = await fs_1.promises.readFile(this.ruta, 'utf8');
            }
            catch (err) {
                if (err.code === 'ENOENT')
                    return;
                throw err;
            }
            const datos = JSON.parse(texto);
            if (datos?.version !== 1 || !Array.isArray(datos.items)) {
                throw new Error(`El archivo de la cola no tiene el formato esperado: ${this.ruta}`);
            }
            for (const item of datos.items)
                this.items.set(item.id, item);
        })();
        return this.cargado;
    }
    async agregarSiNoExiste(item) {
        await this.cargar();
        return super.agregarSiNoExiste(item);
    }
    async obtener(id) {
        await this.cargar();
        return super.obtener(id);
    }
    async actualizar(item, versionEsperada) {
        await this.cargar();
        return super.actualizar(item, versionEsperada);
    }
    async listar(estados) {
        await this.cargar();
        return super.listar(estados);
    }
    async eliminar(id) {
        await this.cargar();
        return super.eliminar(id);
    }
    persistir() {
        const contenido = JSON.stringify({ version: 1, items: [...this.items.values()] }, null, 2);
        const siguiente = this.escritura.then(async () => {
            await fs_1.promises.mkdir(path_1.default.dirname(this.ruta), { recursive: true });
            const temporal = `${this.ruta}.${(0, crypto_1.randomBytes)(4).toString('hex')}.tmp`;
            await fs_1.promises.writeFile(temporal, contenido, { mode: 0o600 });
            await fs_1.promises.rename(temporal, this.ruta);
        });
        // Un error de disco no debe trabar las escrituras que vienen detrás.
        this.escritura = siguiente.catch(() => undefined);
        return siguiente;
    }
}
exports.AlmacenArchivo = AlmacenArchivo;
//# sourceMappingURL=AlmacenArchivo.js.map