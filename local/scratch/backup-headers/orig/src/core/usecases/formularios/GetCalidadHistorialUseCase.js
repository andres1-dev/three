/**
 * GetCalidadHistorialUseCase
 * Obtiene el historial de reportes de calidad asociados a una OP específica,
 * ordenados cronológicamente de más reciente a más antiguo.
 */
export class GetCalidadHistorialUseCase {
    /**
     * @param {import('../../ports/IDataService.js').IDataService} dataService
     */
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} params
     * @param {number|string} params.op     — Número de OP
     * @param {string}        params.idProductora — ID de la productora (para scoping de seguridad)
     * @returns {Promise<Array<{
     *   id_reporte: string,
     *   fecha: string,
     *   auditor: string,
     *   conclusion: string,
     *   tipo_visita: string,
     *   sin_confeccionar: Array
     * }>>}
     */
    async execute({ op, idProductora = '' }) {
        const opNum = Number(op) || 0;
        if (!opNum) return [];
        return this.dataService.getReportesPorOP({ op: opNum, idProductora: String(idProductora || '') });
    }
}
