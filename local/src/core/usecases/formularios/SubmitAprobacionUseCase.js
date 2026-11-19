import { Aprobacion } from '../../domain/Aprobacion.js';

/**
 * Caso de Uso: Validar y Registrar la Aprobación de un Establecimiento
 * (planta / taller anexo evaluado en una visita de aprobación).
 */
export class SubmitAprobacionUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {Object} data Datos crudos del formulario de Aprobaciones
     * @returns {Promise<{ success: boolean, message: string, id_aprobacion?: string }>}
     */
    async execute(data) {
        const aprobacion = new Aprobacion(data);

        const errores = aprobacion.validar();
        if (errores.length > 0) {
            throw new Error(errores[0]);
        }

        if (typeof this.dataService.submitAprobacion === 'function') {
            return await this.dataService.submitAprobacion(aprobacion);
        }

        throw new Error('El servicio de datos no tiene implementado el envío de aprobaciones.');
    }

    /**
     * Actualiza una aprobación existente sin crear un nuevo consecutivo.
     * @param {Object} data Datos editados incluyendo id_aprobacion
     */
    async actualizar(data) {
        const aprobacion = new Aprobacion(data);

        const errores = aprobacion.validar();
        if (errores.length > 0) {
            throw new Error(errores[0]);
        }

        if (typeof this.dataService.actualizarAprobacion === 'function') {
            return await this.dataService.actualizarAprobacion({
                ...aprobacion.toPayload(),
                id_aprobacion: data.id_aprobacion || data.idAprobacion || data.id
            });
        }

        throw new Error('El servicio de datos no tiene implementada la actualización de aprobaciones.');
    }
}
