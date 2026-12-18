"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AlmacenMemoria = void 0;
const copia = (item) => structuredClone(item);
/** Almacén en memoria. Se pierde al cerrar el proceso: úsalo en pruebas. */
class AlmacenMemoria {
    items = new Map();
    async agregarSiNoExiste(item) {
        const existente = this.items.get(item.id);
        if (existente)
            return { creado: false, item: copia(existente) };
        this.items.set(item.id, copia(item));
        await this.persistir();
        return { creado: true, item: copia(item) };
    }
    async obtener(id) {
        const item = this.items.get(id);
        return item ? copia(item) : undefined;
    }
    async actualizar(item, versionEsperada) {
        const actual = this.items.get(item.id);
        if (!actual || actual.version !== versionEsperada)
            return false;
        this.items.set(item.id, copia(item));
        await this.persistir();
        return true;
    }
    async listar(estados) {
        return [...this.items.values()]
            .filter((i) => !estados || estados.includes(i.estado))
            .map(copia);
    }
    async eliminar(id) {
        if (this.items.delete(id))
            await this.persistir();
    }
    /** Lo usa `AlmacenArchivo` para escribir a disco después de cada cambio. */
    async persistir() {
        // En memoria no hay nada que guardar.
    }
}
exports.AlmacenMemoria = AlmacenMemoria;
//# sourceMappingURL=AlmacenMemoria.js.map