import { ChatMessage } from '../../domain/ChatMessage.js';

/**
 * Caso de Uso: Enviar mensaje de chat
 */
export class SendChatMessageUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute(payload) {
        if (!payload.idNovedad && !payload.id_novedad) {
            throw new Error('ID de novedad requerido para enviar el mensaje.');
        }

        const hasText = Boolean(payload.mensaje && String(payload.mensaje).trim());
        const hasImage = Boolean(payload.imagen || payload.imagen_url || payload.imagenFile);
        const hasAudio = Boolean(payload.audio);

        if (!hasText && !hasImage && !hasAudio) {
            throw new Error('Debes enviar al menos un mensaje o una imagen.');
        }

        if (typeof this.dataService.sendChatMessage === 'function') {
            const res = await this.dataService.sendChatMessage(payload);
            return res ? new ChatMessage(res) : null;
        }
        throw new Error('El servicio de datos no implementa sendChatMessage');
    }
}
