/**
 * Caso de Uso: Obtener Agenda del Rutero
 * Carga visitas del rango solicitado + reportes para cálculo de estados.
 * El rango por defecto es los últimos 7 días + próximos 30 días.
 */
export class GetAgendaRuteroUseCase {
    constructor(ruteroService) {
        this.ruteroService = ruteroService;
    }

    /**
     * @param {{ desde?: string, hasta?: string }} [opciones]
     * @returns {Promise<{ visitas: Array, reportes: Array }>}
     */
    async execute(opciones = {}) {
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);

        const toISO = (d) => d.toISOString().split('T')[0];

        const desde = opciones.desde || (() => {
            const d = new Date(hoy);
            d.setDate(d.getDate() - 7);
            return toISO(d);
        })();

        const hasta = opciones.hasta || (() => {
            const d = new Date(hoy);
            d.setDate(d.getDate() + 30);
            return toISO(d);
        })();

        return await this.ruteroService.getAgenda({ desde, hasta });
    }
}
