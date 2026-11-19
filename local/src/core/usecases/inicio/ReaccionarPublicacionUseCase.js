import { Publicacion } from '../../domain/Publicacion.js';

/**
 * Caso de Uso: Reaccionar a una publicación (toggle / cambio).
 */
export class ReaccionarPublicacionUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} param { publicacion_id, tipo }
     * @returns {Promise<{ mi_reaccion: string|null, eliminada: boolean }>}
     */
    async execute({ publicacion_id, tipo } = {}) {
        if (!publicacion_id) throw new Error('Se requiere el id de la publicación.');
        const tipoNorm = String(tipo || '').toLowerCase().trim();
        if (!Publicacion.TIPOS_REACCION.includes(tipoNorm)) {
            throw new Error('Tipo de reacción inválido.');
        }
        return this.dataService.reaccionarPublicacion({ publicacion_id, tipo: tipoNorm });
    }
}
