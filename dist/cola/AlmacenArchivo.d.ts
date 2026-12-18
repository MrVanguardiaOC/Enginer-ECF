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
export declare class AlmacenArchivo extends AlmacenMemoria {
    private readonly ruta;
    private cargado?;
    private escritura;
    constructor(ruta: string);
    /** Lee el archivo una vez. Las demás operaciones lo llaman solas. */
    cargar(): Promise<void>;
    agregarSiNoExiste(item: ItemCola): Promise<{
        creado: boolean;
        item: ItemCola;
    }>;
    obtener(id: string): Promise<ItemCola | undefined>;
    actualizar(item: ItemCola, versionEsperada: number): Promise<boolean>;
    listar(estados?: Parameters<AlmacenMemoria['listar']>[0]): Promise<ItemCola[]>;
    eliminar(id: string): Promise<void>;
    protected persistir(): Promise<void>;
}
