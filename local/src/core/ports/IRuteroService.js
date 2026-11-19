/**
 * Puerto de Salida: Servicio del Módulo Rutero
 */
export class IRuteroService {
    /**
     * Carga visitas del rango con cumplimiento calculado.
     * @param {{ desde: string, hasta: string }} filtros
     * @returns {Promise<{ visitas: Array }>}
     */
    async getAgenda(filtros) {
        throw new Error('Method not implemented: getAgenda');
    }

    /**
     * Crea una nueva visita.
     * @param {{ planta, fecha_visita, auditor, observaciones, items: Array }} visita
     * @returns {Promise<{ success, message, id_visita, data }>}
     */
    async insertVisita(visita) {
        throw new Error('Method not implemented: insertVisita');
    }

    /**
     * Reemplaza el array completo de ítems (reorden o edición).
     * @param {{ id_visita: string, items: Array, observaciones?: string }} params
     */
    async updateItems(params) {
        throw new Error('Method not implemented: updateItems');
    }

    /**
     * Elimina una visita.
     * @param {string} id_visita
     */
    async deleteVisita(id_visita) {
        throw new Error('Method not implemented: deleteVisita');
    }
}
