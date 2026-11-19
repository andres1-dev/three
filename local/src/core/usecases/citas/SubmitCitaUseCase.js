import { Cita } from '../../domain/Cita.js';

/**
 * Caso de Uso: Validar y Enviar Cita de Pedido
 */
export class SubmitCitaUseCase {
    /**
     * @param {import('../../ports/IDataService.js').IDataService} dataService
     */
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * Crea una nueva cita.
     * @param {Object} data - Datos del formulario de cita
     * @returns {Promise<{ success: boolean, id: string, url_pedido: string, message: string }>}
     */
    async execute(data) {
        const cita = new Cita(data);
        cita.validate();

        if (typeof this.dataService.submitCita !== 'function') {
            throw new Error('El servicio de datos no tiene implementado el envío de citas.');
        }

        return await this.dataService.submitCita(cita);
    }
}
