/**
 * Caso de Uso: Persistir el estado leído de una o varias noticias.
 * El backend (EF /inicio) valida la audiencia antes de guardar.
 */
export class MarcarNoticiaLeidaUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    /**
     * @param {string} publicacion_id
     * @returns {Promise<{ ids: string[], leidas: number, leida_at?: string }>}
     */
    async execute(publicacion_id) {
        const id = String(publicacion_id || '').trim();
        if (!id) throw new Error('Se requiere el id de la noticia.');
        return this.dataService.marcarNoticiaLeida([id]);
    }

    /**
     * @param {string[]} ids
     * @returns {Promise<{ ids: string[], leidas: number, leida_at?: string }>}
     */
    async executeLote(ids = []) {
        const limpios = [...new Set(
            (Array.isArray(ids) ? ids : [])
                .map(id => String(id || '').trim())
                .filter(Boolean)
        )];
        if (limpios.length === 0) return { ids: [], leidas: 0 };
        return this.dataService.marcarNoticiaLeida(limpios);
    }
}
