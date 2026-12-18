import type { AlmacenCola, EstadoCola, ItemCola } from './tipos';

const copia = (item: ItemCola): ItemCola => structuredClone(item);

/** Almacén en memoria. Se pierde al cerrar el proceso: úsalo en pruebas. */
export class AlmacenMemoria implements AlmacenCola {
  protected readonly items = new Map<string, ItemCola>();

  async agregarSiNoExiste(item: ItemCola) {
    const existente = this.items.get(item.id);
    if (existente) return { creado: false, item: copia(existente) };
    this.items.set(item.id, copia(item));
    await this.persistir();
    return { creado: true, item: copia(item) };
  }

  async obtener(id: string) {
    const item = this.items.get(id);
    return item ? copia(item) : undefined;
  }

  async actualizar(item: ItemCola, versionEsperada: number) {
    const actual = this.items.get(item.id);
    if (!actual || actual.version !== versionEsperada) return false;
    this.items.set(item.id, copia(item));
    await this.persistir();
    return true;
  }

  async listar(estados?: readonly EstadoCola[]) {
    return [...this.items.values()]
      .filter((i) => !estados || estados.includes(i.estado))
      .map(copia);
  }

  async eliminar(id: string) {
    if (this.items.delete(id)) await this.persistir();
  }

  /** Lo usa `AlmacenArchivo` para escribir a disco después de cada cambio. */
  protected async persistir(): Promise<void> {
    // En memoria no hay nada que guardar.
  }
}
