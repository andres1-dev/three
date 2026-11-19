import { NovedadResolucion } from '../../domain/NovedadResolucion.js';

/**
 * Caso de Uso: Listar Novedades para Resolución
 */
export class GetResolucionNovedadesUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ soloFinalizados = false, fecha = '', productora = '', rol = '' } = {}) {
        if (typeof this.dataService.getNovedadesResolucion === 'function') {
            const raw = await this.dataService.getNovedadesResolucion({ soloFinalizados, fecha, productora, rol });
            const list = Array.isArray(raw) ? raw : (raw?.data || []);
            return list.map(item => new NovedadResolucion(item));
        }
        throw new Error('El servicio de datos no implementa getNovedadesResolucion');
    }
}
