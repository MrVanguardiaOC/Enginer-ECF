import type { AlmacenCola, EstadoCola, ItemCola } from './tipos';
/** Almacén en memoria. Se pierde al cerrar el proceso: úsalo en pruebas. */
export declare class AlmacenMemoria implements AlmacenCola {
    protected readonly items: Map<string, ItemCola>;
    agregarSiNoExiste(item: ItemCola): Promise<{
        creado: boolean;
        item: ItemCola;
    }>;
    obtener(id: string): Promise<ItemCola | undefined>;
    actualizar(item: ItemCola, versionEsperada: number): Promise<boolean>;
    listar(estados?: readonly EstadoCola[]): Promise<ItemCola[]>;
    eliminar(id: string): Promise<void>;
    /** Lo usa `AlmacenArchivo` para escribir a disco después de cada cambio. */
    protected persistir(): Promise<void>;
}
