import { Novedad } from '../../domain/Novedad.js';

/**
 * Caso de Uso: Validar y Enviar Reporte de Novedad
 */
export class SubmitNovedadUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} data
     * @returns {Promise<{ success: boolean, message: string }>}
     */
    async execute(data) {
        const novedad = new Novedad(data);

        if (!novedad.lote) {
            throw new Error('Debe especificar o seleccionar un Lote / OP válido.');
        }
        if (!novedad.planta) {
            throw new Error('Debe especificar la planta correspondiente.');
        }
        if (!novedad.tipoNovedad) {
            throw new Error('Debe seleccionar el tipo de novedad.');
        }

        if (typeof this.dataService.submitNovedad === 'function') {
            return await this.dataService.submitNovedad(novedad);
        }

        throw new Error('El servicio de datos no tiene implementado el envío de novedades.');
    }

    /**
     * @param {Object} data
     * @returns {Promise<{ success: boolean, message: string }>}
     */
    async actualizar(data) {
        const idNovedad = data.id_novedad || data.idNovedad || data.id;
        if (!idNovedad) {
            throw new Error('Se requiere el ID de la novedad a actualizar.');
        }

        const novedad = new Novedad(data);

        if (!novedad.lote) {
            throw new Error('Debe especificar o seleccionar un Lote / OP válido.');
        }
        if (!novedad.planta) {
            throw new Error('Debe especificar la planta correspondiente.');
        }
        if (!novedad.tipoNovedad) {
            throw new Error('Debe seleccionar el tipo de novedad.');
        }

        if (typeof this.dataService.actualizarNovedad === 'function') {
            return await this.dataService.actualizarNovedad({
                ...data,
                id_novedad: idNovedad,
                idNovedad: idNovedad
            });
        }

        if (typeof this.dataService.submitNovedad === 'function') {
            return await this.dataService.submitNovedad({
                ...novedad,
                id_novedad: idNovedad,
                idNovedad: idNovedad
            });
        }

        throw new Error('El servicio de datos no tiene implementada la actualización de novedades.');
    }
}
