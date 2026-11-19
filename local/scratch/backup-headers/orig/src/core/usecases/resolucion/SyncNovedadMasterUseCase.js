/**
 * Caso de Uso: Sincronizar datos faltantes de Novedad con Master
 */
export class SyncNovedadMasterUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ idNovedad, dataMaster = {} }) {
        if (!idNovedad) throw new Error('ID de novedad requerido.');
        if (!dataMaster || Object.keys(dataMaster).length === 0) {
            throw new Error('No hay datos de master para sincronizar.');
        }

        if (typeof this.dataService.syncNovedadMaster === 'function') {
            return await this.dataService.syncNovedadMaster({ idNovedad, dataMaster });
        }
        throw new Error('El servicio de datos no implementa syncNovedadMaster');
    }
}
