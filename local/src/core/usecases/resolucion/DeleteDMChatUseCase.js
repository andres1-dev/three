/**
 * DeleteDMChatUseCase.js
 * Eliminación suave de un chat directo (DM) por el usuario actual.
 *
 * - Si solo este usuario elimina → soft delete (deleted_by += userId).
 * - Si el otro usuario ya había eliminado → borrado físico en BD.
 * - Retorna { action: 'soft_deleted' | 'deleted_permanently' | 'already_deleted' | 'already_empty' }
 */
export class DeleteDMChatUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ idNovedad, userId }) {
        if (!idNovedad || !userId) throw new Error('Faltan parámetros requeridos.');
        if (!String(idNovedad).toUpperCase().startsWith('DM_')) {
            throw new Error('Solo se pueden eliminar chats directos.');
        }
        return await this.dataService.deleteDMChat({ idNovedad, userId });
    }
}
