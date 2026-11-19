/**
 * Caso de Uso: Actualizar Estado de una Novedad en Resolución
 */
export class UpdateNovedadEstadoUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ idNovedad, estado, auditor = '', metadata = {} }) {
        if (!idNovedad) throw new Error('ID de novedad requerido.');
        if (!estado) throw new Error('Estado requerido.');

        const validos = ['PENDIENTE', 'ELABORACION', 'FINALIZADO'];
        const estadoNorm = String(estado).toUpperCase().trim();
        if (!validos.includes(estadoNorm)) {
            throw new Error(`Estado "${estado}" no es válido. Debe ser PENDIENTE, ELABORACION o FINALIZADO.`);
        }

        if (typeof this.dataService.updateNovedadEstado === 'function') {
            return await this.dataService.updateNovedadEstado({
                idNovedad,
                estado: estadoNorm,
                auditor,
                metadata
            });
        }
        throw new Error('El servicio de datos no implementa updateNovedadEstado');
    }
}
