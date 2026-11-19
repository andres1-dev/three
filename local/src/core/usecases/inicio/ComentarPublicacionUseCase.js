/**
 * Caso de Uso: Comentar una publicación.
 */
export class ComentarPublicacionUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} param { publicacion_id, contenido }
     * @returns {Promise<Object>} comentario creado
     */
    async execute({ publicacion_id, contenido } = {}) {
        if (!publicacion_id) throw new Error('Se requiere el id de la publicación.');
        const texto = String(contenido || '').trim();
        if (!texto) throw new Error('El comentario no puede estar vacío.');
        if (texto.length > 1000) throw new Error('El comentario no puede superar 1000 caracteres.');
        return this.dataService.comentarPublicacion({ publicacion_id, contenido: texto });
    }
}
