/**
 * MarkChatReadUseCase.js
 * Marca como leídos (read_at) los mensajes del chat de una novedad
 * que pertenecen al otro rol (no al usuario actual).
 */
export class MarkChatReadUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ idNovedad, rol, destinatario_id = null }) {
        if (!idNovedad) return;
        if (typeof this.dataService.markChatRead === 'function') {
            return this.dataService.markChatRead({ idNovedad, rol, destinatario_id });
        }
    }
}
