/**
 * Caso de Uso: Crear Visita en el Rutero
 */
export class InsertVisitaRuteroUseCase {
    constructor(ruteroService) {
        this.ruteroService = ruteroService;
    }

    /**
     * @param {Object} data
     * @param {string}   data.planta        — nombre del taller (obligatorio)
     * @param {string}   data.fecha_visita  — YYYY-MM-DD (obligatorio)
     * @param {Array}    data.items         — [{ posicion, lote, cantidad, tipo_visita }] (mín. 1)
     * @param {string}  [data.auditor]
     * @param {string}  [data.observaciones]
     */
    async execute(data) {
        if (!data?.planta?.trim()) {
            throw new Error('Debe especificar el nombre de la planta o taller.');
        }
        if (!data?.fecha_visita) {
            throw new Error('Debe especificar la fecha de la visita.');
        }
        if (!Array.isArray(data.items) || !data.items.length) {
            throw new Error('Debe agregar al menos un ítem (tipo de visita / OP).');
        }

        return await this.ruteroService.insertVisita(data);
    }
}
