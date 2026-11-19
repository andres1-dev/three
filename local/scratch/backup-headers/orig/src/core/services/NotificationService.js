/**
 * NotificationService.js
 * Servicio global para notificaciones en tiempo real del módulo de Resolución.
 *
 * Funcionalidades:
 * - Escucha en segundo plano eventos Realtime de Supabase (tablas `chat`, `novedades` e `inicio_publicaciones`).
 * - Se activa únicamente si el usuario tiene permiso para acceder a 'resolucion'.
 * - Las noticias dirigidas/privadas funcionan solo como ALERTAS con enlace a Inicio → Noticias.
 * - Gestiona el contador y badge visual en el botón de navegación (#nav-dynamic / data-nav="notificaciones").
 * - Reproduce sonidos mediante SoundService (playChat para mensajes, playState para novedades).
 * - Persiste las notificaciones en localStorage para mantener el historial.
 * - Proporciona acceso directo para abrir Resolución y activar la novedad o su chat.
 */

import { getSupabaseClient } from '../../infrastructure/supabase/SupabaseClient.js';
import { AccessConfig } from '../domain/constants/AccessConfig.js';

export class NotificationService {
    /** @type {NotificationService|null} */
    static _instance = null;

    /**
     * Singleton accessor
     * @returns {NotificationService}
     */
    static getInstance() {
        if (!NotificationService._instance) {
            NotificationService._instance = new NotificationService();
        }
        return NotificationService._instance;
    }

    constructor() {
        this.currentUser = null;
        this.soundService = null;
        this.hapticService = null;
        this.router = null;
        this.dataService = null;

        this._channel = null;
        this._inicioChannel = null;
        this._dmChannel = null;         // Canal exclusivo para chats DM (siempre activo)
        this._subscribers = new Set();
        this._storageKey = 'calidad_notifications';
        this._notifications = [];
        this._isListening = false;
        this._activeChatIdInResolucion = null;
    }

    /**
     * Inicializa el servicio de notificaciones.
     * @param {Object} options
     * @param {Object} options.currentUser
     * @param {Object} options.dataService
     * @param {Object} options.soundService
     * @param {Object} [options.hapticService]
     * @param {Object} options.router
     */
    async init({ currentUser, dataService, soundService, hapticService = null, router }) {
        this.currentUser = currentUser;
        this.dataService = dataService;
        this.soundService = soundService;
        this.hapticService = hapticService;
        this.router = router;

        if (!this.currentUser) return;

        // Si hay un re-init (cambio de usuario), limpiar canales anteriores
        this.stopDMRealtime();

        this._storageKey = `calidad_notifications_${this.currentUser.id || this.currentUser.uid || 'usr'}`;
        this._loadFromStorage();
        this.updateNavBadge();

        // Las noticias dirigidas/privadas son alertas, no almacén de contenido.
        // Se sincronizan una vez al iniciar y luego por Realtime.
        this._syncNoticiasAlerts().catch(() => {});
        this.startInicioRealtime();

        // Canal DM siempre activo: todos los usuarios autenticados deben recibir
        // notificaciones de mensajes directos independientemente de su rol.
        this.startDMRealtime();

        // Canal de Resolución condicionado al permiso del rol
        try {
            const config = this.dataService
                ? await AccessConfig.get(this.dataService)
                : AccessConfig.fromDefaults();

            const rol = this.currentUser.rol || 'GUEST';
            const hasResolucionAccess = config.canAccess(rol, 'resolucion');

            if (hasResolucionAccess) {
                this.startRealtime();
            } else {
                this.stopRealtime();
            }
        } catch (err) {
            console.warn('[NotificationService] Error validando permisos de resolución:', err);
        }
    }

    /**
     * Informa al servicio qué chat está abierto actualmente en el módulo de Resolución
     * para evitar sonidos o alertas duplicadas en primer plano.
     * @param {string|null} idNovedad
     */
    setActiveChatIdInResolucion(idNovedad) {
        this._activeChatIdInResolucion = idNovedad ? String(idNovedad).trim().toUpperCase() : null;
    }

    /* ══════════════════════════════════════════════════════════════════════
       Realtime Subscription
       ══════════════════════════════════════════════════════════════════════ */

    startRealtime() {
        if (this._isListening && this._channel) return;

        const client = getSupabaseClient();
        if (!client) {
            console.warn('[NotificationService] Supabase client no disponible para realtime');
            return;
        }

        this.stopRealtime();

        try {
            this._channel = client
                .channel('global-resolucion-notifications')
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'chat'
                }, (payload) => {
                    const row = payload.new;
                    if (!row) return;
                    // Los DMs los gestiona el canal startDMRealtime(); aquí solo novedades de resolución
                    const idNov = String(row.id_novedad || '').trim().toUpperCase();
                    const isDM = idNov.startsWith('DM_') || String(row.tipo || '').toUpperCase() === 'DIRECTO';
                    if (isDM) return;
                    this._handleChatInsert(row);
                })
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'novedades'
                }, (payload) => {
                    this._handleNovedadInsert(payload.new);
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        this._isListening = true;
                    }
                });
        } catch (err) {
            console.error('[NotificationService] Error al suscribir a Realtime:', err);
        }
    }

    stopRealtime() {
        if (this._channel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._channel);
            } catch (_) {}
            this._channel = null;
        }
        this._isListening = false;
    }

    /* ── Realtime de Inicio (Noticias dirigidas/privadas) ─────────── */
    startInicioRealtime() {
        if (this._inicioChannel) return;

        const client = getSupabaseClient();
        if (!client) return;

        try {
            this._inicioChannel = client
                .channel('global-inicio-notifications')
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'inicio_publicaciones'
                }, (payload) => {
                    this._handleInicioInsert(payload.new);
                })
                .subscribe();
        } catch (err) {
            console.error('[NotificationService] Error al suscribir Inicio:', err);
        }
    }

    stopInicioRealtime() {
        if (this._inicioChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._inicioChannel);
            } catch (_) {}
            this._inicioChannel = null;
        }
    }

    /* ── Realtime de Chats DM (mensajes directos entre usuarios) ─── */
    /**
     * Canal siempre activo para todos los usuarios autenticados.
     * Recibe INSERTs en la tabla `chat` que sean mensajes directos (tipo DIRECTO o id DM_...)
     * dirigidos al usuario actual. No depende de permisos de 'resolucion'.
     */
    startDMRealtime() {
        if (this._dmChannel) return;

        const client = getSupabaseClient();
        if (!client) return;

        try {
            this._dmChannel = client
                .channel('global-dm-notifications')
                .on('postgres_changes', {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'chat'
                }, (payload) => {
                    const row = payload.new;
                    if (!row) return;
                    const idNov = String(row.id_novedad || '').trim().toUpperCase();
                    const isDM = idNov.startsWith('DM_') || String(row.tipo || '').toUpperCase() === 'DIRECTO';
                    // Solo procesar mensajes directos; los de resolución los maneja startRealtime()
                    if (!isDM) return;
                    this._handleChatInsert(row);
                })
                .subscribe((status) => {
                    if (status === 'SUBSCRIBED') {
                        console.debug('[NotificationService] Canal DM activo.');
                    }
                });
        } catch (err) {
            console.error('[NotificationService] Error al suscribir canal DM:', err);
        }
    }

    stopDMRealtime() {
        if (this._dmChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._dmChannel);
            } catch (_) {}
            this._dmChannel = null;
        }
    }

    /** Sincroniza alertas de noticias no leídas al iniciar la app. */
    async _syncNoticiasAlerts() {
        if (!this.dataService?.getNoticiasNoLeidas || !this.currentUser) return;
        const items = await this.dataService.getNoticiasNoLeidas({ limit: 20 });
        for (const item of (items || [])) {
            this.addNotification(this._noticiaNotif(item));
        }
    }

    /** Construye la alerta (no el contenido completo) de una noticia. */
    _noticiaNotif(row) {
        const visibilidad = String(row.visibilidad || 'publico').toLowerCase();
        const autor = row.autor_nombre || row.autor_email || 'Noticias';
        const extracto = String(row.contenido || '').replace(/\s+/g, ' ').trim();
        const message = extracto
            ? (extracto.length > 120 ? `${extracto.slice(0, 120)}…` : extracto)
            : '📷 Nueva noticia con imagen';

        return {
            id: `noticia_${row.id}`,
            type: 'noticia',
            noticiaId: row.id,
            title: autor,
            subtitle: visibilidad === 'dirigido' ? 'Noticia dirigida' : 'Noticia privada',
            message,
            remitente: autor,
            rol: row.autor_rol || '',
            timestamp: row.created_at || new Date().toISOString(),
            read: false,
            route: 'inicio',
            params: { tab: 'noticias', noticiaId: row.id }
        };
    }

    /** ¿La fila insertada es una noticia visible para este usuario? */
    _inicioVisibleParaMi(row) {
        if (!row) return false;
        const me = this.currentUser;
        if (!me) return false;

        const visibilidad = String(row.visibilidad || 'publico').toLowerCase();
        if (visibilidad === 'publico') return false; // El Muro no genera alertas

        const myId = String(me.id || '');
        const myEmail = String(me.email || '').toLowerCase().trim();
        if ((row.autor_id && myId && row.autor_id === myId) ||
            (row.autor_email && myEmail && String(row.autor_email).toLowerCase().trim() === myEmail)) {
            return false; // No alertar al autor
        }

        if (visibilidad === 'privado') return false; // Solo el autor la ve

        const myRol = String(me.rol || '').toUpperCase().trim();
        if (['ADMIN', 'MODERATOR', 'MODERADOR'].includes(myRol)) return true;
        const roles = Array.isArray(row.roles_destino)
            ? row.roles_destino.map(r => String(r || '').toUpperCase().trim())
            : String(row.roles_destino || '')
                .replace(/[{}"]/g, '')
                .split(',')
                .map(r => r.toUpperCase().trim())
                .filter(Boolean);
        return roles.includes(myRol);
    }

    _handleInicioInsert(row) {
        if (!this._inicioVisibleParaMi(row)) return;
        const notif = this._noticiaNotif(row);
        this.addNotification(notif);
        if (this.soundService) this.soundService.playState();
    }

    /* ══════════════════════════════════════════════════════════════════════
       Manejadores de Eventos Realtime
       ══════════════════════════════════════════════════════════════════════ */

    _handleChatInsert(row) {
        if (!row) return;

        const idNov = String(row.id_novedad || row.ID_NOVEDAD || '').trim().toUpperCase();
        if (!idNov) return;

        // Comprobar si el mensaje fue enviado por el propio usuario actual
        const myName = String(this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase().trim();
        const emisor = String(row.emisor || row.autor || row.nombre_remitente || row.usuario || '').toUpperCase().trim();
        const rowRol = String(row.rol || 'GUEST').toUpperCase().trim();
        const myRol  = String(this.currentUser?.rol || '').toUpperCase().trim();

        // Si es el mismo usuario, omitir
        if (myName && emisor && myName === emisor) return;
        if (myRol && rowRol === myRol && myRol !== 'GUEST' && emisor === myName) return;

        // Comprobar si el usuario está actualmente en chats o resolución viendo este mismo chat
        const currentRoute = this.router?.getCurrentRoute?.();
        if ((currentRoute === 'chats' || currentRoute === 'resolucion') && this._activeChatIdInResolucion === idNov) {
            // Ya está visible activamente en el chat
            return;
        }

        // Si es un chat directo entre usuarios (DM_... o tipo='DIRECTO'), solo notificar si va dirigido al usuario actual
        const isDM = idNov.startsWith('DM_') || String(row.tipo || '').toUpperCase() === 'DIRECTO';
        if (isDM) {
            const myCedula = String(this.currentUser?.cedula || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const myNombre = String(this.currentUser?.nombre || this.currentUser?.displayName || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const myId = String(this.currentUser?.id || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const rowDest = String(row.destinatario_id || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

            // Si viene con destinatario_id explícito
            if (rowDest) {
                if (rowDest !== myCedula && rowDest !== myId && rowDest !== myNombre) {
                    return; // No va dirigido al usuario actual
                }
            } else {
                // Fallback por convención de idNov (DM_USERA_USERB)
                const isMeInId = (myCedula && idNov.includes(myCedula)) || (myNombre && idNov.includes(myNombre)) || (myId && idNov.includes(myId));
                if (!isMeInId) {
                    return; // Mensaje entre otros dos usuarios
                }
            }
        }

        const msgTexto = row.mensaje || row.MENSAJE || (row.imagen_url || row.imagen ? '📷 Foto adjunta' : 'Nuevo mensaje');
        const remitente = row.nombre_remitente || row.emisor || row.autor || row.usuario || 'Colega';

        const notif = {
            id: `chat_${row.id || row.id_msg || Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
            type: 'chat',
            idNovedad: idNov,
            title: remitente,
            subtitle: isDM ? `Mensaje de ${remitente}` : `Chat Novedad #${idNov}`,
            message: msgTexto,
            remitente: remitente,
            rol: rowRol,
            timestamp: row.created_at || row.timestamp || new Date().toISOString(),
            read: false,
            route: 'chats',
            params: { novedadId: idNov, returnTo: 'chats' }
        };

        this.addNotification(notif);

        // Reproducir sonido de chat
        if (this.soundService) {
            this.soundService.playChat();
        }
    }

    _handleNovedadInsert(row) {
        if (!row) return;

        const idNov = String(row.id_novedad || row.id || '').trim().toUpperCase();
        if (!idNov) return;

        // Si la novedad fue registrada por el propio usuario actual, no alertar
        const auditor = String(row.auditor || row.usuario || '').toUpperCase().trim();
        const myName  = String(this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase().trim();
        if (myName && auditor && myName === auditor) return;

        const op = row.op || row.lote || 'S/N';
        const planta = row.planta || row.nombre_planta || row.productora || 'Taller';
        const motivo = row.descripcion || row.motivo || row.tipo_novedad || 'Novedad registrada';
        const sender = auditor || planta || 'Sistema';
        const subContext = op && op !== 'S/N'
            ? `Novedad #${idNov} · OP: ${op} · ${planta}`
            : `Novedad #${idNov} · ${planta}`;

        const notif = {
            id: `nov_${idNov}_${Date.now()}`,
            type: 'novedad',
            idNovedad: idNov,
            title: sender,
            subtitle: subContext,
            message: motivo,
            remitente: sender,
            rol: 'RESOLUCION',
            timestamp: row.fecha || row.created_at || new Date().toISOString(),
            read: false,
            route: 'resolucion',
            params: { novedadId: idNov, openChat: false }
        };

        this.addNotification(notif);

        // Reproducir sonido de estado/notificación
        if (this.soundService) {
            this.soundService.playState();
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Gestión de Notificaciones (CRUD & Estado)
       ══════════════════════════════════════════════════════════════════════ */

    addNotification(notif) {
        // Evitar duplicados por id o mismo mensaje reciente
        const exists = this._notifications.some(n =>
            n.id === notif.id ||
            (n.idNovedad === notif.idNovedad && n.message === notif.message && Math.abs(new Date(n.timestamp) - new Date(notif.timestamp)) < 2000)
        );
        if (exists) return;

        this._notifications.unshift(notif);

        // Limitar tamaño de lista en memoria (máximo 60 notificaciones)
        if (this._notifications.length > 60) {
            this._notifications = this._notifications.slice(0, 60);
        }

        this._saveToStorage();
        this.updateNavBadge();
        this._notifySubscribers();
    }

    getNotifications() {
        return [...this._notifications];
    }

    getUnreadCount() {
        return this._notifications.filter(n => !n.read).length;
    }

    markAsRead(notifId) {
        let changed = false;
        this._notifications = this._notifications.map(n => {
            if (n.id === notifId && !n.read) {
                changed = true;
                return { ...n, read: true };
            }
            return n;
        });

        if (changed) {
            this._saveToStorage();
            this.updateNavBadge();
            this._notifySubscribers();
        }
    }

    markAllAsRead() {
        if (!this._notifications.some(n => !n.read)) return;
        this._notifications = this._notifications.map(n => ({ ...n, read: true }));
        this._saveToStorage();
        this.updateNavBadge();
        this._notifySubscribers();
    }

    /** Marca como leídas las alertas de las noticias indicadas. */
    markNoticiasAsRead(ids = []) {
        const set = new Set((Array.isArray(ids) ? ids : [ids]).map(id => String(id || '').trim()).filter(Boolean));
        if (set.size === 0) return;
        let changed = false;
        this._notifications = this._notifications.map(n => {
            if (!n.read && n.type === 'noticia' && set.has(String(n.noticiaId || ''))) {
                changed = true;
                return { ...n, read: true };
            }
            return n;
        });
        if (changed) {
            this._saveToStorage();
            this.updateNavBadge();
            this._notifySubscribers();
        }
    }

    deleteNotification(notifId) {
        const prevLength = this._notifications.length;
        this._notifications = this._notifications.filter(n => n.id !== notifId);
        if (this._notifications.length !== prevLength) {
            this._saveToStorage();
            this.updateNavBadge();
            this._notifySubscribers();
        }
    }

    deleteNotifications(ids) {
        if (!ids) return;
        const set = new Set(Array.isArray(ids) ? ids : [ids]);
        if (set.size === 0) return;
        const prevLength = this._notifications.length;
        this._notifications = this._notifications.filter(n => !set.has(n.id));
        if (this._notifications.length !== prevLength) {
            this._saveToStorage();
            this.updateNavBadge();
            this._notifySubscribers();
        }
    }

    clearAll() {
        if (this._notifications.length === 0) return;
        this._notifications = [];
        this._saveToStorage();
        this.updateNavBadge();
        this._notifySubscribers();
    }

    /* ══════════════════════════════════════════════════════════════════════
       Acceso Directo
       ══════════════════════════════════════════════════════════════════════ */

    async handleOpenDirect(notif) {
        if (!notif) return;
        this.markAsRead(notif.id);

        if (this.router) {
            if (notif.type === 'noticia') {
                await this.router.navigate('inicio', {
                    params: { tab: 'noticias', noticiaId: notif.noticiaId }
                });
                return;
            }
            const targetRoute = notif.type === 'chat' ? 'chats' : (notif.route || 'resolucion');
            const targetParams = notif.type === 'chat'
                ? { novedadId: notif.idNovedad, returnTo: 'chats', ...(notif.params || {}) }
                : (notif.params || { novedadId: notif.idNovedad });
            await this.router.navigate(targetRoute, { params: targetParams });
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Subscripciones de UI
       ══════════════════════════════════════════════════════════════════════ */

    subscribe(callback) {
        if (typeof callback === 'function') {
            this._subscribers.add(callback);
        }
        return () => this._subscribers.delete(callback);
    }

    _notifySubscribers() {
        for (const cb of this._subscribers) {
            try {
                cb({
                    notifications: this.getNotifications(),
                    unreadCount: this.getUnreadCount()
                });
            } catch (err) {
                console.error('[NotificationService] Error en callback de subscriber:', err);
            }
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Actualizar Badge en Bottom Nav
       ══════════════════════════════════════════════════════════════════════ */

    updateNavBadge() {
        const navBtn = document.querySelector('.nav-btn[data-nav="notificaciones"]') ||
                       document.getElementById('nav-dynamic');
        if (!navBtn) return;

        // Usar .nav-icon-wrap como contenedor posicionado del badge (si existe),
        // de lo contrario caer al propio botón.
        const badgeParent = navBtn.querySelector('.nav-icon-wrap') || navBtn;

        const count = this.getUnreadCount();
        let badge = badgeParent.querySelector('.nav-badge');

        if (count > 0) {
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'nav-badge';
                badgeParent.appendChild(badge);
            }
            badge.style.display = 'flex';
            const display = count > 9 ? '9+' : String(count);
            badge.textContent = display;
            badge.setAttribute('aria-label', `${count} notificaciones`);
        } else {
            if (badge) {
                badge.style.display = 'none';
            }
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Persistencia Local
       ══════════════════════════════════════════════════════════════════════ */

    _saveToStorage() {
        try {
            localStorage.setItem(this._storageKey, JSON.stringify(this._notifications));
        } catch (_) {}
    }

    _loadFromStorage() {
        try {
            const raw = localStorage.getItem(this._storageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    this._notifications = parsed.map(n => {
                        if (n && n.remitente && n.title !== n.remitente) {
                            return {
                                ...n,
                                subtitle: n.title,
                                title: n.remitente
                            };
                        }
                        return n;
                    });
                }
            }
        } catch (_) {
            this._notifications = [];
        }
    }
}
