/**
 * Caso de Uso: Eliminar un comentario (autor o admin).
 */
export class EliminarComentarioUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute(comentario_id) {
        if (!comentario_id) throw new Error('Se requiere el id del comentario.');
        return this.dataService.eliminarComentario(comentario_id);
    }
}
