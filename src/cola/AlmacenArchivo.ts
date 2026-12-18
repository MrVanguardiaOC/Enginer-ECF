import { promises as fs } from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { AlmacenMemoria } from './AlmacenMemoria';
import type { ItemCola } from './tipos';

/**
 * Almacén en un archivo JSON. Cada cambio se escribe a un archivo temporal y
 * luego se renombra encima del original, así un corte de luz no deja el
 * archivo a medias. Las escrituras van una detrás de otra.
 *
 * Sirve para un solo proceso. El archivo guarda XML firmados con datos de tus
 * clientes: guárdalo en una carpeta privada (se crea con permisos 600).
 */
export class AlmacenArchivo extends AlmacenMemoria {
  private cargado?: Promise<void>;
  private escritura: Promise<void> = Promise.resolve();

  constructor(private readonly ruta: string) {
    super();
  }

  /** Lee el archivo una vez. Las demás operaciones lo llaman solas. */
  cargar(): Promise<void> {
    this.cargado ??= (async () => {
      let texto: string;
      try {
        texto = await fs.readFile(this.ruta, 'utf8');
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw err;
      }
      const datos = JSON.parse(texto) as { version: 1; items: ItemCola[] };
      if (datos?.version !== 1 || !Array.isArray(datos.items)) {
        throw new Error(
          `El archivo de la cola no tiene el formato esperado: ${this.ruta}`
        );
      }
      for (const item of datos.items) this.items.set(item.id, item);
    })();
    return this.cargado;
  }

  override async agregarSiNoExiste(item: ItemCola) {
    await this.cargar();
    return super.agregarSiNoExiste(item);
  }
  override async obtener(id: string) {
    await this.cargar();
    return super.obtener(id);
  }
  override async actualizar(item: ItemCola, versionEsperada: number) {
    await this.cargar();
    return super.actualizar(item, versionEsperada);
  }
  override async listar(estados?: Parameters<AlmacenMemoria['listar']>[0]) {
    await this.cargar();
    return super.listar(estados);
  }
  override async eliminar(id: string) {
    await this.cargar();
    return super.eliminar(id);
  }

  protected override persistir(): Promise<void> {
    const contenido = JSON.stringify(
      { version: 1, items: [...this.items.values()] },
      null,
      2
    );
    const siguiente = this.escritura.then(async () => {
      await fs.mkdir(path.dirname(this.ruta), { recursive: true });
      const temporal = `${this.ruta}.${randomBytes(4).toString('hex')}.tmp`;
      await fs.writeFile(temporal, contenido, { mode: 0o600 });
      await fs.rename(temporal, this.ruta);
    });
    // Un error de disco no debe trabar las escrituras que vienen detrás.
    this.escritura = siguiente.catch(() => undefined);
    return siguiente;
  }
}
