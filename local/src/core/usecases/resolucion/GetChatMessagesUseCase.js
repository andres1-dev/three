import { ChatMessage } from '../../domain/ChatMessage.js';

/**
 * Caso de Uso: Obtener mensajes de chat por novedad
 */
export class GetChatMessagesUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ idNovedad, productora = '' }) {
        if (!idNovedad) throw new Error('ID de novedad requerido para cargar el chat.');

        if (typeof this.dataService.getChatMessages === 'function') {
            const raw = await this.dataService.getChatMessages(idNovedad, productora);
            const list = Array.isArray(raw) ? raw : (raw?.data || []);
            return list.map(m => new ChatMessage(m));
        }
        throw new Error('El servicio de datos no implementa getChatMessages');
    }
}
