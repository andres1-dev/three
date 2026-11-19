/**
 * Puerto de Salida: Servicio de Acceso a Datos
 * Define el contrato de persistencia y lectura de entidades.
 */
export class IDataService {
    async getUsers(options = {}) {
        throw new Error('Method not implemented: getUsers');
    }

    async getPlants(options = {}) {
        throw new Error('Method not implemented: getPlants');
    }

    async getUserByCedula(cedula) {
        throw new Error('Method not implemented: getUserByCedula');
    }

    async updateUser(cedula, updates) {
        throw new Error('Method not implemented: updateUser');
    }

    async updatePersonaUser(payload) {
        throw new Error('Method not implemented: updatePersonaUser');
    }

    async updatePersonaPlant(payload) {
        throw new Error('Method not implemented: updatePersonaPlant');
    }

    async createPersonaUser(payload) {
        throw new Error('Method not implemented: createPersonaUser');
    }

    async createPersonaPlant(payload) {
        throw new Error('Method not implemented: createPersonaPlant');
    }

    async getMasterLotes(options = {}) {
        throw new Error('Method not implemented: getMasterLotes');
    }

    // ─ Archivo (EF /archivo) ──────────────────────────────────────────────

    /**
     * Reportes del módulo Archivo.
     * @param {Object} [options]
     * @param {string} [options.fecha]  - Día exacto 'YYYY-MM-DD'
     * @param {number} [options.mes]
     * @param {number} [options.anio]
     * @param {string} [options.desde]  - Inicio del rango 'YYYY-MM-DD' (inclusive)
     * @param {string} [options.hasta]  - Fin del rango 'YYYY-MM-DD' (inclusive)
     * @param {string} [options.productora] - id_productora
     */
    async listarReportes(options = {}) {
        throw new Error('Method not implemented: listarReportes');
    }

    async listarLiquidaciones(options = {}) {
        throw new Error('Method not implemented: listarLiquidaciones');
    }

    /**
     * Guarda los metadatos de una liquidación de rodamiento (por productora).
     */
    async guardarLiquidacion(payload = {}) {
        throw new Error('Method not implemented: guardarLiquidacion');
    }

    /**
     * Actualiza el estado de una liquidación de rodamiento.
     */
    async actualizarEstadoLiquidacion(payload = {}) {
        throw new Error('Method not implemented: actualizarEstadoLiquidacion');
    }

    /**
     * Catálogo de productoras (id_productora, nit, productora, nombre_corto).
     */
    async listarProductoras() {
        throw new Error('Method not implemented: listarProductoras');
    }

    // ─ Formularios (EF /formularios) ──────────────────────────────────────

    /**
     * Registra la Aprobación de un establecimiento (planta / taller anexo).
     * @param {Object} aprobacion Entidad de dominio `Aprobacion` (o su `toPayload()`)
     * @returns {Promise<{ success: boolean, message: string, id_aprobacion?: string }>}
     */
    async submitAprobacion(aprobacion) {
        throw new Error('Method not implemented: submitAprobacion');
    }

    /**
     * Actualiza una Aprobación de establecimiento existente.
     * @param {Object} payload Datos con id_aprobacion
     */
    async actualizarAprobacion(payload) {
        throw new Error('Method not implemented: actualizarAprobacion');
    }

    // ─ Resolución & Chat ──────────────────────────────────────────────────

    /**
     * Obtiene novedades para el módulo de resolución.
     */
    async getNovedadesResolucion(options = {}) {
        throw new Error('Method not implemented: getNovedadesResolucion');
    }

    /**
     * Actualiza el estado de una novedad (PENDIENTE, ELABORACION, FINALIZADO).
     */
    async updateNovedadEstado(payload = {}) {
        throw new Error('Method not implemented: updateNovedadEstado');
    }

    /**
     * Sincroniza campos técnicos de una novedad con el lote Master.
     */
    async syncNovedadMaster(payload = {}) {
        throw new Error('Method not implemented: syncNovedadMaster');
    }

    /**
     * Obtiene mensajes de chat por novedad.
     */
    async getChatMessages(idNovedad, productora = '') {
        throw new Error('Method not implemented: getChatMessages');
    }

    /**
     * Envía un mensaje al chat de una novedad.
     */
    async sendChatMessage(payload = {}) {
        throw new Error('Method not implemented: sendChatMessage');
    }

    /**
     * Marca mensajes de chat como leídos.
     */
    async markChatRead({ idNovedad, rol = 'ADMIN', destinatario_id = null }) {
        throw new Error('Method not implemented: markChatRead');
    }

    /**
     * Obtiene mensajes recientes de chat para listar conversaciones activas.
     * @param {string} [userId] - Identificador opcional para filtrar chats directos del usuario.
     */
    async getActiveChats(userId = null) {
        throw new Error('Method not implemented: getActiveChats');
    }

    /**
     * Obtiene la configuración de activación de los fallbacks externos.
     */
    async getConfigFallbacks() {
        throw new Error('Method not implemented: getConfigFallbacks');
    }

    /**
     * Guarda la configuración de activación de los fallbacks externos.
     */
    async setConfigFallbacks(config) {
        throw new Error('Method not implemented: setConfigFallbacks');
    }

    /**
     * Lista usuarios del sistema con estado, biometría y sesiones para auditoría.
     */
    async listarUsuariosSeguridad() {
        throw new Error('Method not implemented: listarUsuariosSeguridad');
    }

    /**
     * Cierra la sesión activa de un usuario de forma remota.
     */
    async cerrarSesionUsuario(target_user_id) {
        throw new Error('Method not implemented: cerrarSesionUsuario');
    }

    /**
     * Cierra todas las sesiones activas en el sistema.
     */
    async cerrarTodasSesiones() {
        throw new Error('Method not implemented: cerrarTodasSesiones');
    }

    /**
     * Valida si la sesión actual sigue activa o fue revocada.
     */
    async validarSesion(loginTimestamp) {
        throw new Error('Method not implemented: validarSesion');
    }

    /**
     * Suspende o reactiva el acceso de un usuario.
     */
    async banearUsuario(target_user_id, banear) {
        throw new Error('Method not implemented: banearUsuario');
    }

    /**
     * Elimina definitivamente a un usuario (auth + biometría + perfil).
     */
    async eliminarUsuarioTotal(target_user_id, target_email) {
        throw new Error('Method not implemented: eliminarUsuarioTotal');
    }

    async proxyImagen(url) {
        throw new Error('Method not implemented: proxyImagen');
    }

    // ─ Inicio / Muro (EF /inicio) ────────────────────────────────────────

    /**
     * Lista las publicaciones con reacciones agregadas y los últimos comentarios.
     * @param {Object} [options] { limit, offset, canal: 'muro'|'noticias' }
     */
    async getPublicaciones(options = {}) {
        throw new Error('Method not implemented: getPublicaciones');
    }

    /**
     * Lista noticias dirigidas/privadas visibles y sin leer (capa de alertas).
     * @param {Object} [options] { limit }
     */
    async getNoticiasNoLeidas(options = {}) {
        throw new Error('Method not implemented: getNoticiasNoLeidas');
    }

    /**
     * Persiste el estado leído de una o varias noticias para el usuario actual.
     * @param {string[]} ids
     */
    async marcarNoticiaLeida(ids = []) {
        throw new Error('Method not implemented: marcarNoticiaLeida');
    }

    /**
     * Crea una nueva publicación (solo ADMIN/MODERATOR; validado en la EF).
     * @param {Object} payload { contenido, imagen, imagen_url, visibilidad, roles_destino }
     */
    async crearPublicacion(payload = {}) {
        throw new Error('Method not implemented: crearPublicacion');
    }

    /**
     * Toggle / cambio de reacción sobre una publicación.
     * @param {Object} payload { publicacion_id, tipo }
     */
    async reaccionarPublicacion(payload = {}) {
        throw new Error('Method not implemented: reaccionarPublicacion');
    }

    /**
     * Agrega un comentario a una publicación.
     * @param {Object} payload { publicacion_id, contenido }
     */
    async comentarPublicacion(payload = {}) {
        throw new Error('Method not implemented: comentarPublicacion');
    }

    /**
     * Elimina una publicación (autor o admin).
     */
    async eliminarPublicacion(publicacion_id) {
        throw new Error('Method not implemented: eliminarPublicacion');
    }

    /**
     * Elimina un comentario (autor o admin).
     */
    async eliminarComentario(comentario_id) {
        throw new Error('Method not implemented: eliminarComentario');
    }

    /**
     * Lista todos los comentarios de una publicación.
     */
    async getComentarios(publicacion_id, options = {}) {
        throw new Error('Method not implemented: getComentarios');
    }

    /**
     * Detalle de usuarios que reaccionaron a una publicación.
     * @param {string} publicacion_id
     * @returns {Promise<Array<{tipo:string,usuario_id:string,usuario_email:string,usuario_nombre:string}>>}
     */
    async getReaccionesPublicacion(publicacion_id) {
        throw new Error('Method not implemented: getReaccionesPublicacion');
    }

    /**
     * Edita contenido y/o audiencia de una publicación propia.
     * @param {Object} payload { publicacion_id, contenido?, visibilidad?, roles_destino? }
     */
    async editarPublicacion(payload = {}) {
        throw new Error('Method not implemented: editarPublicacion');
    }
}
