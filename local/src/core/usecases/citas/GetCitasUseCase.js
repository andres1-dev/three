/**
 * Caso de Uso: Obtener listado de Citas
 */
export class GetCitasUseCase {
    /**
     * @param {import('../../ports/IDataService.js').IDataService} dataService
     */
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * Lista las citas del usuario actual (o todas si es admin).
     * @param {Object} [filters]
     * @param {string} [filters.estado] - 'PENDIENTE' | 'CONFIRMADO' | 'CANCELADO'
     * @param {string} [filters.fecha]  - Fecha ISO (yyyy-MM-dd) para filtrar por día
     * @returns {Promise<Array>}
     */
    async execute(filters = {}) {
        if (typeof this.dataService.getCitas !== 'function') {
            throw new Error('El servicio de datos no tiene implementada la consulta de citas.');
        }
        return await this.dataService.getCitas(filters);
    }

    /**
     * Obtiene una cita específica por su ID (usado por la página pública de pedido).
     * @param {string} id
     * @returns {Promise<Object|null>}
     */
    async getById(id) {
        if (!id) throw new Error('Se requiere el ID de la cita.');
        if (typeof this.dataService.getCitaById !== 'function') {
            throw new Error('El servicio de datos no tiene implementada la consulta de cita por ID.');
        }
        return await this.dataService.getCitaById(id);
    }
}
