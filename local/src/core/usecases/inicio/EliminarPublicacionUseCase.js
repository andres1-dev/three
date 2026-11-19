/**
 * Caso de Uso: Eliminar una publicación (autor o admin).
 */
export class EliminarPublicacionUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute(publicacion_id) {
        if (!publicacion_id) throw new Error('Se requiere el id de la publicación.');
        return this.dataService.eliminarPublicacion(publicacion_id);
    }
}
