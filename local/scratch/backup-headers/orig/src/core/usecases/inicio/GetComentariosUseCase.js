/**
 * Caso de Uso: Listar todos los comentarios de una publicación.
 */
export class GetComentariosUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute(publicacion_id, options = {}) {
        if (!publicacion_id) throw new Error('Se requiere el id de la publicación.');
        return this.dataService.getComentarios(publicacion_id, options);
    }
}
