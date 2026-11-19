/**
 * ChatMessage.js
 * Entidad de dominio para mensajes del Chat de Novedades.
 */

export class ChatMessage {
    constructor(data = {}) {
        this.id = data.id || data.ID || data.id_mensaje || data.id_msg || '';
        this.id_msg = data.id_msg || data.ID_MSG || data.id || '';
        this.idNovedad = String(data.id_novedad || data.ID_NOVEDAD || data.idNovedad || '').trim();
        this.lote = data.lote || data.LOTE || data.op || data.OP || '';
        this.planta = data.planta || data.PLANTA || '';
        this.productora = data.productora || data.PRODUCTORA || 1;
        this.emisor = data.emisor || data.EMISOR || data.autor || data.AUTOR || data.usuario || data.nombre || 'Usuario';
        this.rol = (data.rol || data.ROL || 'GUEST').toUpperCase();
        this.mensaje = data.mensaje || data.MENSAJE || data.texto || '';
        this.imagen = data.imagen || data.imagen_url || data.IMAGEN || data.IMAGEN_URL || data.foto || '';
        this.audio = data.audio || data.AUDIO || '';
        this.timestamp = data.timestamp || data.TIMESTAMP || data.created_at || new Date().toISOString();
        this.created_at = data.created_at || data.CREATED_AT || data.timestamp || null;
        this.read_at = data.read_at || data.READ_AT || null;
        this.leido = Boolean(data.leido || data.LEIDO || this.read_at);
        this.tipo = data.tipo || data.TIPO || (this.idNovedad.startsWith('DM_') ? 'DIRECTO' : 'NOVEDAD');
        this.emisorId = data.emisor_id || data.EMISOR_ID || data.emisorId || '';
        this.destinatarioId = data.destinatario_id || data.DESTINATARIO_ID || data.destinatarioId || '';
        this.emisor_id = this.emisorId;
        this.destinatario_id = this.destinatarioId;
    }
}
