/**
 * Caso de Uso: Listar publicaciones del muro (feed).
 */
export class GetPublicacionesUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} [options] { limit, offset }
     * @returns {Promise<Array>} publicaciones con reacciones + comentarios
     */
    async execute(options = {}) {
        return this.dataService.getPublicaciones(options);
    }
}
