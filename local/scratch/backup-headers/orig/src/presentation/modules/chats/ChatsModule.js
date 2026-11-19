/**
 * ChatsModule.js
 * Módulo de chats activos y mensajería en tiempo real por Novedad.
 *
 * Funcionalidad:
 * 1. Lista de Chats Activos:
 *    - Vista principal al ingresar desde el bottom-nav (#nav-chats) o Apps.
 *    - Muestra las conversaciones activas ordenadas por el último mensaje.
 *    - Buscador rápido por taller, OP, novedad o mensaje.
 *    - Botón volver navega a Apps.
 *
 * 2. Conversación Individual (Pantalla Completa · NO en modal):
 *    - Al seleccionar una conversación o al ingresar directamente desde una novedad en Resolución.
 *    - Botón volver: regresa a la novedad en Resolución si vino de ahí, a Notificaciones si vino de ahí,
 *      o a la lista de chats activos si se ingresó desde el bottom-nav.
 *    - Mensajes en tiempo real con Supabase Realtime (INSERTs en tabla `chat`).
 *    - Envío de mensajes de texto y fotos adjuntas.
 *    - Visualizador de imágenes (Lightbox).
 */

import { Toast } from '../../components/Toast.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { getSupabaseClient } from '../../../infrastructure/supabase/SupabaseClient.js';
import { NotificationService } from '../../../core/services/NotificationService.js';
import { Store } from '../../state/Store.js';
import { ENV } from '../../../infrastructure/config/env.js';

export class ChatsModule {
    /**
     * @param {Object} options
     * @param {Object} options.router
     * @param {Object} [options.params]
     * @param {Object} options.currentUser
     * @param {Object} options.dataService
     * @param {Object} options.getChatMessagesUseCase
     * @param {Object} options.sendChatMessageUseCase
     * @param {Object} [options.markChatReadUseCase]
     * @param {Object} [options.getResolucionNovedadesUseCase]
     */
    constructor({
        router,
        params = {},
        currentUser = null,
        dataService,
        getChatMessagesUseCase,
        sendChatMessageUseCase,
        markChatReadUseCase = null,
        deleteDMChatUseCase = null,
        getResolucionNovedadesUseCase = null,
        soundService = null,
        hapticService = null
    }) {
        this.router = router;
        this.params = params || {};
        this.currentUser = currentUser || Store.getState().currentUser;
        this.dataService = dataService;
        this.getChatMessagesUseCase = getChatMessagesUseCase;
        this.sendChatMessageUseCase = sendChatMessageUseCase;
        this.markChatReadUseCase = markChatReadUseCase;
        this.deleteDMChatUseCase = deleteDMChatUseCase;
        this.getResolucionNovedadesUseCase = getResolucionNovedadesUseCase;
        this.soundService = soundService;
        this.hapticService = hapticService;

        this.viewport = null;

        // Estado de navegación interna
        this.currentNovedadId = this.params?.novedadId ? String(this.params.novedadId).trim() : null;
        this.returnTo = this.params?.returnTo || null;

        // Estado de la lista de conversaciones
        this.conversations = [];
        this.novedadesMap = new Map();
        this.usersMap = new Map();
        this.allUsersList = [];
        this.searchQuery = '';
        this._listChannel = null;

        // Estado de la conversación activa
        this.currentNovedad = null;
        this.messages = [];
        this.pendingImageFile = null;
        this._convChannel = null;
        this._convToken = 0;
        this._listToken = 0;   // protección anti-duplicados en canal de lista
    }

    async mount(viewport) {
        this.viewport = viewport;

        if (this.currentNovedadId) {
            await this._mountConversation(this.currentNovedadId);
        } else {
            await this._mountActiveChatsList();
        }
    }

    async updateParams(params = {}) {
        this.params = params || {};
        const newNovedadId = this.params?.novedadId ? String(this.params.novedadId).trim() : null;
        // Siempre actualizar returnTo desde los params entrantes
        this.returnTo = this.params?.returnTo || null;

        if (newNovedadId) {
            this.currentNovedadId = newNovedadId;
            await this._mountConversation(newNovedadId);
        } else {
            // Sin novedadId: limpiar estado de conversación y mostrar la lista
            this.currentNovedadId = null;
            this.returnTo = null;
            await this._mountActiveChatsList();
        }
    }

    /** Indica al Router si el módulo está mostrando una sub-vista (conversación). */
    isInSubView() {
        return Boolean(this.currentNovedadId);
    }

    unmount() {
        this._stopConversationRealtime();
        this._stopListRealtime();
        NotificationService.getInstance().setActiveChatIdInResolucion(null);
        document.querySelector('#chat-profile-modal')?.remove();
        document.querySelector('#chats-modal-overlay')?.remove();
        this.viewport = null;
    }

    /* ══════════════════════════════════════════════════════════════════════
       DOM-PRESERVING LIFECYCLE HOOKS
       Llamados por el Router cuando el módulo se oculta/re-muestra sin
       destruir su DOM. Esto permite navegación instantánea entre tabs.
       ══════════════════════════════════════════════════════════════════════ */

    /**
     * Llamado cuando el DOM se mueve a un ghost container oculto.
     * Pausa realtime para no acumular callbacks con viewport invisible.
     */
    onDetach() {
        this._stopConversationRealtime();
        this._stopListRealtime();
        NotificationService.getInstance().setActiveChatIdInResolucion(null);
    }

    /**
     * Llamado cuando el DOM se mueve de vuelta al viewport visible.
     * Re-activa realtime y hace un refresh silencioso de la lista.
     */
    onReattach() {
        // Al hacer reattach sin params explícitos, siempre volver a la lista.
        // Si el usuario llegó aquí por el nav (sin novedadId), no debe heredar
        // el estado de una conversación previa.
        if (this.currentNovedadId) {
            // Venía de una conversación — limpiar y mostrar lista
            this._stopConversationRealtime();
            this.currentNovedadId = null;
            this.returnTo = null;
            this.messages = [];
            this.currentNovedad = null;
            NotificationService.getInstance().setActiveChatIdInResolucion(null);
            this._loadActiveChatsData().catch(() => { });
            this._startListRealtime();
            // Re-renderizar la lista en el DOM preservado
            this._mountActiveChatsList().catch(() => { });
        } else {
            // Ya estaba en la lista — refresh silencioso
            this._loadActiveChatsData().catch(() => { });
            this._startListRealtime();
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       VISTA 1: LISTA DE CHATS ACTIVOS
       ══════════════════════════════════════════════════════════════════════ */

    async _mountActiveChatsList() {
        this._stopConversationRealtime();
        // Limpiar siempre el estado de conversación activa al mostrar la lista
        this.currentNovedadId = null;
        this.returnTo = null;
        this.messages = [];
        this.currentNovedad = null;
        NotificationService.getInstance().setActiveChatIdInResolucion(null);

        if (!this.viewport) return;

        this.viewport.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="chats-btn-back" aria-label="Volver a Apps">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Chats</h1>
                <div class="header-actions">
                    <button class="icon-btn" id="chats-btn-new" title="Nueva conversación" aria-label="Nueva conversación">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                    </button>
                </div>
            </div>

            <div class="chats-container">
                <div class="chats-search-wrap" id="chats-search-wrap" style="display: none;">
                    <div class="chats-search-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"></circle>
                            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                        </svg>
                    </div>
                    <input type="text" class="chats-search-input" id="chats-search-input"
                           placeholder="Buscar por taller, OP, novedad o mensaje..." value="${this._escape(this.searchQuery)}" />
                </div>

                <div class="chats-conv-list" id="chats-conv-list">
                    ${appLoaderHtml()}
                </div>
            </div>
        `;

        this._bindListEvents();
        await this._loadActiveChatsData();
        this._startListRealtime();
    }

    _bindListEvents() {
        if (!this.viewport) return;

        this.viewport.querySelector('#chats-btn-back')?.addEventListener('click', () => {
            this.router?.navigate('apps');
        });

        this.viewport.querySelector('#chats-btn-new')?.addEventListener('click', () => {
            this._showNewChatModal();
        });

        const searchInput = this.viewport.querySelector('#chats-search-input');
        searchInput?.addEventListener('input', (e) => {
            this.searchQuery = (e.target.value || '').trim().toLowerCase();
            this._renderConversationCards();
        });
    }

    async _loadActiveChatsData() {
        try {
            // 1. Cargar novedades de resolución para cruzar metadata de talleres
            if (this.getResolucionNovedadesUseCase && this.novedadesMap.size === 0) {
                try {
                    const novs = await this.getResolucionNovedadesUseCase.execute();
                    (novs || []).forEach(n => {
                        const id = String(n.idNovedad || n.id || '').trim().toUpperCase();
                        if (id) this.novedadesMap.set(id, n);
                    });
                } catch (_) { }
            }

            // 1.1 Cargar directorio de usuarios para chats directos entre usuarios
            if (this.dataService && typeof this.dataService.getUsers === 'function' && this.allUsersList.length === 0) {
                try {
                    const users = await this.dataService.getUsers();
                    this.allUsersList = users || [];
                    this.allUsersList.forEach(u => {
                        const k = this._getUserChatKey(u);
                        if (k) this.usersMap.set(k, u);
                        if (u.cedula) this.usersMap.set(String(u.cedula).trim().toUpperCase(), u);
                        if (u.nombre) this.usersMap.set(String(u.nombre).trim().toUpperCase(), u);
                    });
                } catch (_) { }
            }

            // 2. Cargar mensajes recientes de chat filtrados de forma segura por usuario
            let rawMessages = [];
            const myKey = this._getUserChatKey(this.currentUser);
            const myName = String(this.currentUser?.displayName || this.currentUser?.nombre || '').trim().toUpperCase();

            if (typeof this.dataService?.getActiveChats === 'function') {
                rawMessages = await this.dataService.getActiveChats(myKey);
            }

            // 3. Agrupar por id_novedad para consolidar conversaciones
            const convMap = new Map();

            (rawMessages || []).forEach(msg => {
                const idNov = String(msg.id_novedad || msg.ID_NOVEDAD || '').trim().toUpperCase();
                if (!idNov) return;

                const isDM = idNov.startsWith('DM_') || String(msg.tipo || '').toUpperCase() === 'DIRECTO';
                let targetUser = null;

                if (isDM) {
                    const destId = String(msg.destinatario_id || '').trim().toUpperCase();
                    const emisorId = String(msg.emisor_id || '').trim().toUpperCase();

                    // Si trae campos específicos de usuario, validar pertenencia estricta
                    if (destId || emisorId) {
                        if (destId !== myKey && emisorId !== myKey) return; // Mensaje de otra conversación privada
                    } else {
                        // Verificación por convención en idNov
                        const isPart = (myKey && idNov.includes(myKey)) || (myName && idNov.includes(myName.replace(/[^A-Z0-9]/gi, '')));
                        if (!isPart) return; // Mensaje entre otros usuarios, ignorar
                    }

                    // Determinar el otro usuario
                    const parts = idNov.replace('DM_', '').split('_');
                    const otherKey = (destId && destId !== myKey) ? destId : ((emisorId && emisorId !== myKey) ? emisorId : (parts.find(p => p !== myKey) || parts[0]));
                    targetUser = this.usersMap.get(otherKey);
                    if (!targetUser) {
                        const emisor = String(msg.emisor || msg.autor || '').trim();
                        if (emisor && emisor.toUpperCase() !== myName) {
                            targetUser = { nombre: emisor, cargo: 'Colega' };
                        } else {
                            targetUser = { nombre: otherKey, cargo: 'Colega' };
                        }
                    }
                }

                if (!convMap.has(idNov)) {
                    // Filtrar DMs que este usuario ya eliminó (deleted_by contiene myKey)
                    if (isDM && Array.isArray(msg.deleted_by) && msg.deleted_by.includes(myKey)) return;

                    convMap.set(idNov, {
                        idNovedad: idNov,
                        isUserChat: isDM,
                        targetUser: targetUser,
                        lastMsg: msg.mensaje || (msg.imagen || msg.imagen_url ? '📷 Foto adjunta' : ''),
                        lastSender: msg.emisor || msg.autor || msg.usuario || (isDM ? 'Colega' : 'Taller'),
                        lastRol: (msg.rol || (isDM ? 'USUARIO' : 'GUEST')).toUpperCase(),
                        timestamp: msg.created_at || msg.timestamp || new Date().toISOString(),
                        unreadCount: 0,
                        productora: msg.productora || msg.planta || ''
                    });
                }

                // Contabilizar no leídos enviados por la otra persona hacia mí
                const c = convMap.get(idNov);
                const msgSender = String(msg.emisor || msg.autor || '').trim().toUpperCase();
                const destId = String(msg.destinatario_id || '').trim().toUpperCase();

                let isFromOther = false;
                if (isDM) {
                    if (destId) {
                        isFromOther = (destId === myKey);
                    } else {
                        isFromOther = (msgSender && msgSender !== myName);
                    }
                } else {
                    isFromOther = (msg.rol === 'GUEST');
                }

                const isUnread = !msg.leido && !msg.read_at && isFromOther;
                if (isUnread) {
                    c.unreadCount++;
                }
            });

            // Convertir a arreglo y ordenar por timestamp descendente
            this.conversations = Array.from(convMap.values()).sort((a, b) => {
                const tA = new Date(a.timestamp).getTime() || 0;
                const tB = new Date(b.timestamp).getTime() || 0;
                return tB - tA;
            });

            this._renderConversationCards();
        } catch (err) {
            console.error('[ChatsModule] Error al cargar conversaciones:', err);
            const container = this.viewport?.querySelector('#chats-conv-list');
            if (container) {
                container.innerHTML = `
                    <div class="chats-empty">
                        <div class="chats-empty-icon">
                            <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="10"></circle>
                                <line x1="12" y1="8" x2="12" y2="12"></line>
                                <line x1="12" y1="16" x2="12.01" y2="16"></line>
                            </svg>
                        </div>
                        <p class="chats-empty-title">No se pudieron cargar los chats</p>
                        <p class="chats-empty-sub">Intenta recargar la página o verifica tu conexión.</p>
                    </div>
                `;
            }
        }
    }

    _getUserChatKey(user) {
        if (!user) return '';
        const raw = String(user.cedula || user.id || user.nombre || '').trim().toUpperCase();
        return raw.replace(/[^A-Z0-9]/gi, '');
    }

    _getPlantaName(nov, productoraHint = null) {
        // 1. Nombre explícito en la novedad
        const direct = nov?.planta || nov?.nombre_planta || nov?.nombreProductora || nov?.nombre_productora;
        if (typeof direct === 'string' && direct.trim() && direct.trim().toLowerCase() !== 'taller') {
            return direct.trim();
        }

        // 2. Buscar en catálogo por ID de productora o hint
        const pId = nov?.productora || nov?.idProductora || nov?.id_productora || productoraHint;
        if (pId !== undefined && pId !== null && pId !== '') {
            try {
                const raw = localStorage.getItem('cache_productoras_catalogo') || localStorage.getItem('busint_productoras_cache');
                if (raw) {
                    const list = JSON.parse(raw);
                    if (Array.isArray(list)) {
                        const found = list.find(p =>
                            String(p.id || p.id_productora || p.productora_id || p.codigo || '') === String(pId) ||
                            String(p.productora || '').trim().toLowerCase() === String(pId).trim().toLowerCase()
                        );
                        if (found) {
                            const n = found.nombre || found.nombre_completo || found.nombre_corto || found.productora || '';
                            if (n && n.trim().toLowerCase() !== 'taller') return n.trim();
                        }
                    }
                }
            } catch (_) { }

            if (typeof pId === 'string' && isNaN(Number(pId)) && pId.trim().toLowerCase() !== 'taller') {
                return pId.trim();
            }
        }

        return 'Planta';
    }

    _getTallerName(nov, fallback = 'Planta') {
        return this._getPlantaName(nov, fallback);
    }

    _renderConversationCards() {
        const searchWrap = this.viewport?.querySelector('#chats-search-wrap');
        const chatsContainer = this.viewport?.querySelector('.chats-container');
        const container = this.viewport?.querySelector('#chats-conv-list');
        if (!container) return;

        // Gestionar empty state como hermano del chats-container (no dentro del padding)
        let emptyEl = this.viewport?.querySelector('#chats-empty');
        if (!emptyEl) {
            emptyEl = document.createElement('div');
            emptyEl.id = 'chats-empty';
            emptyEl.className = 'chats-empty';
            emptyEl.style.display = 'none';
            emptyEl.innerHTML = `
                <div class="chats-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                    </svg>
                </div>
                <p class="chats-empty-title">Sin conversaciones activas</p>
                <p class="chats-empty-sub" id="chats-empty-sub">Tus conversaciones aparecerán aquí.</p>
            `;
            // Insertar después del chats-container
            if (chatsContainer) {
                chatsContainer.parentNode.insertBefore(emptyEl, chatsContainer.nextSibling);
            } else {
                this.viewport.appendChild(emptyEl);
            }
        }

        let filtered = this.conversations;
        if (this.searchQuery) {
            const q = this.searchQuery;
            filtered = filtered.filter(c => {
                const nov = this.novedadesMap.get(c.idNovedad);
                const taller = this._getTallerName(nov, String(c.productora || '')).toLowerCase();
                const op = String(nov?.op || nov?.lote || '').toLowerCase();
                const idNov = String(c.idNovedad || '').toLowerCase();
                const msg = String(c.lastMsg || '').toLowerCase();
                const sender = String(c.lastSender || '').toLowerCase();
                return taller.includes(q) || op.includes(q) || idNov.includes(q) || msg.includes(q) || sender.includes(q);
            });
        }

        if (filtered.length === 0) {
            // Ocultar contenedor, mostrar empty fuera del padding
            if (chatsContainer) chatsContainer.style.display = 'none';
            if (searchWrap) searchWrap.style.display = 'none';
            const subEl = emptyEl.querySelector('#chats-empty-sub');
            if (subEl) subEl.textContent = this.searchQuery ? 'No hay resultados para la búsqueda.' : 'Tus conversaciones aparecerán aquí.';
            emptyEl.style.display = 'flex';
            container.innerHTML = '';
            return;
        }

        // Hay conversaciones: ocultar empty, mostrar contenedor
        emptyEl.style.display = 'none';
        if (chatsContainer) chatsContainer.style.display = '';
        if (searchWrap) searchWrap.style.display = (this.conversations && this.conversations.length > 0) ? '' : 'none';
        // Limpiar skeleton inicial y renders previos antes de pintar (evita esqueleto pegado y duplicados por realtime)
        container.innerHTML = '';
        filtered.forEach(c => {
            const isDM = Boolean(c.isUserChat);
            let title = '';
            let initials = 'US';
            let photoUrl = '';

            if (isDM) {
                const targetName = c.targetUser?.nombre || c.idNovedad;
                title = targetName;
                photoUrl = c.targetUser?.fotoUrl || c.targetUser?.foto_url || '';
                const parts = String(targetName).trim().split(/\s+/);
                initials = parts.length >= 2
                    ? (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase()
                    : (targetName.charAt(0) + (targetName.charAt(1) || '')).toUpperCase();
            } else {
                const nov = this.novedadesMap.get(c.idNovedad);
                const tallerName = this._getTallerName(nov, (typeof c.productora === 'string' && c.productora) ? c.productora : 'Taller');
                title = tallerName;
                const parts = String(tallerName).trim().split(/\s+/);
                initials = parts.length >= 2
                    ? (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase()
                    : (tallerName.charAt(0) + (tallerName.charAt(1) || '')).toUpperCase();
            }

            const timeStr = this._formatRelativeTime(c.timestamp);
            const card = document.createElement('div');
            card.className = 'chats-conv-card';
            card.innerHTML = `
                <div class="chats-conv-avatar" style="${isDM && !photoUrl ? 'background:#e0edff;color:#2563eb;' : ''}">
                    ${photoUrl ? `<img src="${this._escape(photoUrl)}" alt="${this._escape(title)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;" />` : initials}
                </div>
                <div class="chats-conv-info">
                    <div class="chats-conv-top">
                        <h2 class="chats-conv-title">${this._escape(title)}</h2>
                        <span class="chats-conv-time">${timeStr}</span>
                    </div>
                    <div class="chats-conv-bottom">
                        <span class="chats-conv-last-msg ${c.unreadCount > 0 ? 'has-unread' : ''}">
                            ${this._escape(c.lastMsg || '')}
                        </span>
                        ${c.unreadCount > 0 ? `<span class="chats-conv-badge">${c.unreadCount > 9 ? '9+' : c.unreadCount}</span>` : ''}
                    </div>
                </div>
            `;

            card.addEventListener('click', () => {
                this._openConversation(c.idNovedad, 'chats');
            });

            // Swipe-to-delete solo en DMs
            if (isDM && this.deleteDMChatUseCase) {
                // Crear el wrapper ANTES de insertar al DOM
                const wrap = document.createElement('div');
                wrap.className = 'chats-swipe-wrap';
                const bg = document.createElement('div');
                bg.className = 'chats-swipe-bg';
                bg.innerHTML = `
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6"/><path d="M14 11v6"/>
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                    </svg>
                    <span>Eliminar</span>
                `;
                wrap.appendChild(bg);
                wrap.appendChild(card);
                container.appendChild(wrap);
                this._bindSwipeDelete(card, bg, c);
            } else {
                container.appendChild(card);
            }
        });
    }

    async _showNewChatModal() {
        if (this.allUsersList.length === 0 && this.dataService && typeof this.dataService.getUsers === 'function') {
            try {
                const users = await this.dataService.getUsers();
                this.allUsersList = users || [];
                this.allUsersList.forEach(u => {
                    const k = this._getUserChatKey(u);
                    if (k) this.usersMap.set(k, u);
                    if (u.cedula) this.usersMap.set(String(u.cedula).trim().toUpperCase(), u);
                    if (u.nombre) this.usersMap.set(String(u.nombre).trim().toUpperCase(), u);
                });
            } catch (_) { }
        }

        let overlay = this.viewport?.querySelector('#chats-modal-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'chats-modal-overlay';
            overlay.id = 'chats-modal-overlay';
            overlay.innerHTML = `
                <div class="chats-modal">
                    <div class="chats-modal-header">
                        <h3 class="chats-modal-title">Nuevo mensaje</h3>
                        <button type="button" class="chats-modal-close" id="chats-modal-btn-close">✕</button>
                    </div>
                    <div class="chats-modal-search">
                        <input type="text" class="chats-search-input" id="chats-modal-input-search"
                               placeholder="Buscar compañero por nombre o cargo..." />
                    </div>
                    <div class="chats-modal-list" id="chats-modal-list"></div>
                </div>
            `;
            this.viewport?.appendChild(overlay);

            overlay.querySelector('#chats-modal-btn-close')?.addEventListener('click', () => {
                overlay.classList.remove('active');
            });

            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) overlay.classList.remove('active');
            });

            const searchInput = overlay.querySelector('#chats-modal-input-search');
            searchInput?.addEventListener('input', (e) => {
                this._renderNewUserChatList(e.target.value || '');
            });
        }

        const input = overlay.querySelector('#chats-modal-input-search');
        if (input) input.value = '';
        this._renderNewUserChatList('');
        overlay.classList.add('active');
    }

    _renderNewUserChatList(query = '') {
        const listEl = this.viewport?.querySelector('#chats-modal-list');
        if (!listEl) return;

        const q = String(query).trim().toLowerCase();
        const myKey = this._getUserChatKey(this.currentUser);
        const myName = String(this.currentUser?.nombre || this.currentUser?.displayName || '').trim().toLowerCase();

        // Filtrar usuarios excluyendo al usuario actual
        const filtered = this.allUsersList.filter(u => {
            const uKey = this._getUserChatKey(u);
            const uName = String(u.nombre || '').trim().toLowerCase();
            if (uKey && uKey === myKey) return false;
            if (uName && uName === myName) return false;

            if (!q) return true;
            const cargo = String(u.cargo || u.rol || '').toLowerCase();
            const email = String(u.email || '').toLowerCase();
            const planta = String(u.planta || '').toLowerCase();
            return uName.includes(q) || cargo.includes(q) || email.includes(q) || planta.includes(q);
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div style="text-align:center;padding:30px 10px;color:#94a3b8;font-size:0.85rem;">
                    ${q ? 'No se encontraron usuarios coincidentes.' : 'No hay otros usuarios disponibles.'}
                </div>
            `;
            return;
        }

        listEl.innerHTML = '';
        filtered.forEach(u => {
            const nombre = u.nombre || 'Usuario';
            const cargo = u.cargo || u.rol || 'Colega';
            const initial = (nombre.charAt(0) || 'U').toUpperCase();
            const imagen = u.fotoUrl || '';

            const item = document.createElement('div');
            item.className = 'chats-modal-item';

            // Si tiene imagen, mostrarla; si no, mostrar iniciales
            const avatarHTML = imagen
                ? `<img src="${this._escape(imagen)}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;" alt="${this._escape(nombre)}" />`
                : `<div class="chats-conv-avatar" style="width:38px;height:38px;font-size:0.9rem;background:#e0edff;color:#2563eb;">${initial}</div>`;

            item.innerHTML = `
                ${avatarHTML}
                <div class="chats-modal-item-info">
                    <div class="chats-modal-item-taller">${this._escape(nombre)}</div>
                    <div class="chats-modal-item-sub">${this._escape(cargo)}${u.planta ? ` · ${this._escape(u.planta)}` : ''}</div>
                </div>
            `;

            item.addEventListener('click', () => {
                const overlay = this.viewport?.querySelector('#chats-modal-overlay');
                if (overlay) overlay.classList.remove('active');

                const myK = this._getUserChatKey(this.currentUser);
                const targetK = this._getUserChatKey(u);
                const convId = 'DM_' + [myK, targetK].sort().join('_');

                // Registrar en el mapa
                this.usersMap.set(targetK, u);

                this._openConversation(convId, 'chats');
            });

            listEl.appendChild(item);
        });
    }

    _startListRealtime() {
        this._listToken++;
        const currentToken = this._listToken;
        this._stopListRealtime();
        const client = getSupabaseClient();
        if (!client) return;

        this._listChannel = client
            .channel('chats-list-changes')
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'chat'
            }, (payload) => {
                if (currentToken !== this._listToken) return; // descarta callbacks de canales obsoletos
                const row = payload.new;
                if (!row) return;
                const idNov = String(row.id_novedad || '').trim().toUpperCase();
                if (!idNov) return;

                const isDM = idNov.startsWith('DM_') || String(row.tipo || '').toUpperCase() === 'DIRECTO';
                const myKey = this._getUserChatKey(this.currentUser);

                // Ignorar mensajes de DMs que este usuario ya eliminó
                if (isDM && Array.isArray(row.deleted_by) && row.deleted_by.includes(myKey)) return;

                let targetUser = null;
                const myNom = String(this.currentUser?.displayName || this.currentUser?.nombre || '').trim().toUpperCase();

                if (isDM) {
                    const destId = String(row.destinatario_id || '').trim().toUpperCase();
                    const emisorId = String(row.emisor_id || '').trim().toUpperCase();

                    // Si trae destinatario_id o emisor_id, validar que involucre al usuario actual
                    if (destId || emisorId) {
                        if (destId !== myKey && emisorId !== myKey) return; // Mensaje entre otros usuarios, omitir
                    } else {
                        const isPart = (myKey && idNov.includes(myKey)) || (myNom && idNov.includes(myNom.replace(/[^A-Z0-9]/gi, '')));
                        if (!isPart) return; // DM entre otros usuarios, omitir
                    }

                    const parts = idNov.replace('DM_', '').split('_');
                    const otherKey = (destId && destId !== myKey) ? destId : ((emisorId && emisorId !== myKey) ? emisorId : (parts.find(p => p !== myKey) || parts[0]));
                    targetUser = this.usersMap.get(otherKey);
                    if (!targetUser) {
                        const emisor = String(row.emisor || row.autor || '').trim();
                        if (emisor && emisor.toUpperCase() !== myNom) {
                            targetUser = { nombre: emisor, cargo: 'Colega' };
                        } else {
                            targetUser = { nombre: otherKey, cargo: 'Colega' };
                        }
                    }
                }

                // Actualizar o añadir conversación
                const existing = this.conversations.find(c => c.idNovedad === idNov);
                const rowSender = String(row.emisor || row.autor || '').trim().toUpperCase();
                const rowDest = String(row.destinatario_id || '').trim().toUpperCase();

                let isFromOther = false;
                if (isDM) {
                    if (rowDest) {
                        isFromOther = (rowDest === myKey);
                    } else {
                        isFromOther = (rowSender && rowSender !== myNom);
                    }
                } else {
                    isFromOther = (row.rol === 'GUEST');
                }

                if (existing) {
                    existing.lastMsg = row.mensaje || (row.imagen || row.imagen_url ? '📷 Foto adjunta' : '');
                    existing.lastSender = row.emisor || row.autor || (isDM ? 'Colega' : 'Taller');
                    existing.lastRol = (row.rol || (isDM ? 'USUARIO' : 'GUEST')).toUpperCase();
                    existing.timestamp = row.created_at || new Date().toISOString();
                    if (isDM && !existing.targetUser && targetUser) existing.targetUser = targetUser;
                    if (isFromOther) existing.unreadCount++;
                    // Mover al inicio
                    this.conversations = [existing, ...this.conversations.filter(c => c.idNovedad !== idNov)];
                } else {
                    this.conversations.unshift({
                        idNovedad: idNov,
                        isUserChat: isDM,
                        targetUser: targetUser,
                        lastMsg: row.mensaje || (row.imagen || row.imagen_url ? '📷 Foto adjunta' : ''),
                        lastSender: row.emisor || row.autor || (isDM ? 'Colega' : 'Taller'),
                        lastRol: (row.rol || (isDM ? 'USUARIO' : 'GUEST')).toUpperCase(),
                        timestamp: row.created_at || new Date().toISOString(),
                        unreadCount: isFromOther ? 1 : 0,
                        productora: row.productora || ''
                    });
                }

                this._renderConversationCards();
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'chat'
            }, (payload) => {
                if (currentToken !== this._listToken) return; // descarta callbacks de canales obsoletos
                const row = payload.new;
                const old = payload.old;
                if (!row) return;

                // Solo nos interesa cuando read_at cambia de null a un valor
                if (!row.read_at || (old && old.read_at)) return;

                const idNov = String(row.id_novedad || '').trim().toUpperCase();
                if (!idNov) return;

                // Verificar si este mensaje era dirigido al usuario actual
                const myKey = this._getUserChatKey(this.currentUser);
                const destId = String(row.destinatario_id || '').trim().toUpperCase();
                if (destId && destId !== myKey) return; // No es para mí

                // Decrementar o resetear unreadCount para esta conversación
                const conv = this.conversations.find(c => c.idNovedad === idNov);
                if (conv && conv.unreadCount > 0) {
                    conv.unreadCount = Math.max(0, conv.unreadCount - 1);
                    this._renderConversationCards();
                }
            })
            .subscribe();
    }

    _stopListRealtime() {
        if (this._listChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._listChannel);
            } catch (_) { }
            this._listChannel = null;
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       VISTA 2: CONVERSACIÓN INDIVIDUAL (PANTALLA COMPLETA · NO EN MODAL)
       ══════════════════════════════════════════════════════════════════════ */

    async _openConversation(idNovedad, returnTo = 'chats') {
        // Usar router.navigate con params en lugar de navegación interna directa.
        // Esto garantiza que el Router siempre provee un viewport fresco, evitando
        // el bug de viewport=null cuando la instancia fue desmontada previamente.
        // El Router detecta que ya estamos en 'chats' y llama updateParams() sin
        // desmontar/remontar, preservando el estado en memoria (conversations, maps).
        this.router?.navigate('chats', {
            params: {
                novedadId: String(idNovedad).trim().toUpperCase(),
                returnTo
            }
        });
    }

    async _mountConversation(idNovedad) {
        this._stopListRealtime();
        if (!this.viewport) return;

        const trimmedId = String(idNovedad).trim().toUpperCase();
        this.currentNovedadId = trimmedId;
        const isDM = trimmedId.startsWith('DM_');

        // Registrar chat activo en NotificationService para evitar sonidos duplicados
        NotificationService.getInstance().setActiveChatIdInResolucion(trimmedId);

        // Precargar catálogo de novedades o usuarios si no están en memoria
        if (!isDM && this.novedadesMap.size === 0 && this.getResolucionNovedadesUseCase) {
            try {
                const novs = await this.getResolucionNovedadesUseCase.execute();
                (novs || []).forEach(n => {
                    const id = String(n.idNovedad || n.id || '').trim().toUpperCase();
                    if (id) this.novedadesMap.set(id, n);
                });
            } catch (_) { }
        }

        if (isDM && this.usersMap.size === 0 && this.dataService && typeof this.dataService.getUsers === 'function') {
            try {
                const users = await this.dataService.getUsers();
                this.allUsersList = users || [];
                this.allUsersList.forEach(u => {
                    const k = this._getUserChatKey(u);
                    if (k) this.usersMap.set(k, u);
                    if (u.cedula) this.usersMap.set(String(u.cedula).trim().toUpperCase(), u);
                    if (u.nombre) this.usersMap.set(String(u.nombre).trim().toUpperCase(), u);
                });
            } catch (_) { }
        }

        let headerTitle = '';
        this._chatOtherUser = null;

        if (isDM) {
            const parts = trimmedId.replace('DM_', '').split('_');
            const myKey = this._getUserChatKey(this.currentUser);
            const otherKey = parts.find(p => p !== myKey) || parts[0];
            const otherUser = this.usersMap.get(otherKey);
            this._chatOtherUser = otherUser || null;
            headerTitle = otherUser?.nombre || otherUser?.displayName || otherKey || 'Usuario';
        } else {
            this.currentNovedad = this.novedadesMap.get(trimmedId) || {
                idNovedad: trimmedId
            };
            headerTitle = this._getPlantaName(this.currentNovedad);
        }

        this.viewport.innerHTML = `
            <div class="chat-view">
                <!-- Cabecera de Conversación -->
                <div class="chat-view-header">
                    <button class="icon-btn back-btn" id="chat-btn-back" aria-label="Volver">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="15 18 9 12 15 6"></polyline>
                        </svg>
                    </button>
                    <div class="chat-view-center">
                        <span class="chat-view-name">${this._escape(headerTitle)}</span>
                    </div>
                    <button class="icon-btn" id="chat-btn-profile" aria-label="Ver perfil" title="Ver perfil">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                            <circle cx="12" cy="7" r="4"></circle>
                        </svg>
                    </button>
                </div>

                <!-- Cuerpo de Mensajes -->
                <div class="chat-view-messages" id="chat-messages-body">
                    <div class="chat-skel-bubbles">
                        ${appLoaderHtml()}
                    </div>
                </div>

                <!-- Preview de Foto Adjunta -->
                <div class="chat-preview-strip" id="chat-preview-strip" style="display: none;">
                    <img id="chat-preview-thumb" class="chat-preview-thumb" src="" alt="Foto adjunta" />
                    <span class="chat-preview-label">Foto adjunta lista para enviar</span>
                    <button type="button" class="chat-preview-remove" id="chat-btn-remove-img">Quitar</button>
                </div>

                <!-- Barra de Entrada Inferior -->
                <form class="chat-view-footer" id="chat-form">
                    <input type="file" id="chat-file-input" accept="image/*" style="display: none;" />
                    <button type="button" class="icon-btn" id="chat-btn-attach" title="Adjuntar foto" aria-label="Adjuntar foto">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                            <circle cx="12" cy="13" r="4"/>
                        </svg>
                    </button>
                    <input type="text" class="chat-view-input" id="chat-input"
                           placeholder="Escribe un mensaje..." autocomplete="off" />
                    <button type="submit" class="chat-btn-send" id="chat-btn-send" aria-label="Enviar">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="22" y1="2" x2="11" y2="13"/>
                            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                        </svg>
                    </button>
                </form>
            </div>
        `;

        this._bindConversationEvents();
        await this._loadConversationMessages();
        this._startConversationRealtime(trimmedId);

        // Marcar mensajes como leídos y resetear badge en memoria
        if (this.markChatReadUseCase) {
            const myKey = this._getUserChatKey(this.currentUser);
            this.markChatReadUseCase.execute({
                idNovedad: trimmedId,
                rol: this.currentUser?.rol || 'ADMIN',
                destinatario_id: myKey
            }).then(() => {
                // Resetear unreadCount en memoria para esta conversación
                const conv = this.conversations.find(c => c.idNovedad === trimmedId);
                if (conv && conv.unreadCount > 0) {
                    conv.unreadCount = 0;
                }
            }).catch((err) => {
                console.warn('[ChatsModule] Error marcando como leído:', err);
            });
        }
    }

    _bindConversationEvents() {
        if (!this.viewport) return;

        // Botón volver con navegación contextual solicitada
        this.viewport.querySelector('#chat-btn-back')?.addEventListener('click', () => {
            this._handleConversationBack();
        });

        // Botón ver perfil del usuario
        this.viewport.querySelector('#chat-btn-profile')?.addEventListener('click', () => {
            this._showUserProfile();
        });

        // Click en la cabecera central para ver perfil del usuario
        this.viewport.querySelector('.chat-view-center')?.addEventListener('click', () => {
            this._showUserProfile();
        });

        // Formulario de envío
        const form = this.viewport.querySelector('#chat-form');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this._handleSendMessage();
        });

        // Adjuntar foto
        const fileInput = this.viewport.querySelector('#chat-file-input');
        const attachBtn = this.viewport.querySelector('#chat-btn-attach');
        const removeImgBtn = this.viewport.querySelector('#chat-btn-remove-img');

        attachBtn?.addEventListener('click', () => fileInput?.click());

        fileInput?.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            this.pendingImageFile = file;
            const previewStrip = this.viewport?.querySelector('#chat-preview-strip');
            const previewThumb = this.viewport?.querySelector('#chat-preview-thumb');

            if (previewThumb && previewStrip) {
                previewThumb.src = URL.createObjectURL(file);
                previewStrip.style.display = 'flex';
            }
        });

        removeImgBtn?.addEventListener('click', () => {
            this._clearPendingImage();
        });
    }

    _handleConversationBack() {
        this._stopConversationRealtime();
        NotificationService.getInstance().setActiveChatIdInResolucion(null);

        if (this.returnTo === 'resolucion') {
            // Regresar a la novedad en Resolución
            this.router?.navigate('resolucion', {
                params: { novedadId: this.currentNovedadId }
            });
        } else if (this.returnTo === 'notificaciones') {
            // Regresar a Notificaciones
            this.router?.navigate('notificaciones');
        } else {
            // Regresar a la lista de chats activos dentro del módulo
            // Resetear el unreadCount de la conversación que acabamos de leer
            const leavingId = this.currentNovedadId;
            if (leavingId) {
                const conv = this.conversations.find(c => c.idNovedad === leavingId);
                if (conv) conv.unreadCount = 0;
            }
            this.currentNovedadId = null;
            this.returnTo = null;
            this._mountActiveChatsList();
        }
    }

    _clearPendingImage() {
        this.pendingImageFile = null;
        const fileInput = this.viewport?.querySelector('#chat-file-input');
        if (fileInput) fileInput.value = '';
        const previewStrip = this.viewport?.querySelector('#chat-preview-strip');
        if (previewStrip) previewStrip.style.display = 'none';
        const previewThumb = this.viewport?.querySelector('#chat-preview-thumb');
        if (previewThumb) previewThumb.src = '';
    }

    async _loadConversationMessages() {
        if (!this.currentNovedadId) return;
        try {
            const list = await this.getChatMessagesUseCase.execute({
                idNovedad: this.currentNovedadId,
                productora: this.currentNovedad?.productora || ''
            });
            this.messages = list || [];

            // Si el header dice 'Planta' genérico, intentar resolver el nombre real con la metadata de los mensajes
            const isDM = String(this.currentNovedadId).startsWith('DM_');
            if (!isDM && this.messages.length > 0) {
                const headerNameEl = this.viewport?.querySelector('.chat-view-name');
                if (headerNameEl && (!headerNameEl.textContent || headerNameEl.textContent.trim() === 'Planta')) {
                    const msgWithPlanta = this.messages.find(m => m.planta || m.productora);
                    if (msgWithPlanta) {
                        const resolved = this._getPlantaName({ planta: msgWithPlanta.planta, productora: msgWithPlanta.productora });
                        if (resolved && resolved !== 'Planta') {
                            headerNameEl.textContent = resolved;
                        }
                    }
                }
            }

            this._renderMessagesList();
        } catch (err) {
            console.error('[ChatsModule] Error cargando mensajes:', err);
            const body = this.viewport?.querySelector('#chat-messages-body');
            if (body) {
                body.innerHTML = `
                    <div style="text-align:center;padding:40px 16px;color:#ef4444;font-size:0.85rem;">
                        No se pudieron cargar los mensajes.
                    </div>
                `;
            }
        }
    }

    _renderMessagesList() {
        const body = this.viewport?.querySelector('#chat-messages-body');
        if (!body) return;

        // Siempre limpiar el skeleton primero, sea cual sea el resultado
        body.querySelector('.chat-skel-bubbles')?.remove();

        if (this.messages.length === 0) {
            body.innerHTML = `
                <div style="margin:auto;text-align:center;color:#94a3b8;font-size:0.85rem;padding:20px;">
                    <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="#cbd5e1" stroke-width="1.5" style="margin-bottom:8px;display:inline-block;">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                    </svg>
                    <p style="margin:0;font-weight:700;color:#64748b;">Sin mensajes previos</p>
                    <p style="margin:4px 0 0;font-size:0.75rem;">Escribe el primer mensaje para iniciar la conversación.</p>
                </div>
            `;
            return;
        }

        const myRole = (this.currentUser?.rol || 'ADMIN').toUpperCase();
        const myName = (this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase().trim();

        body.innerHTML = this.messages.map(m => this._renderBubbleHtml(this._normalizeMsg(m), myRole, myName)).join('');
        this._scrollToBottom();
        this._bindImageLightbox();
        this._bindCheckTaps();
    }

    _renderBubbleHtml(msg, myRole, myName) {
        const emisor = msg.emisor || 'Usuario';
        const isDM = String(this.currentNovedadId || '').startsWith('DM_');

        let isMe = false;
        if (isDM) {
            isMe = (myName && emisor.toUpperCase() === myName) || Boolean(msg._pending);
        } else {
            isMe = (myName && emisor.toUpperCase() === myName) ||
                (msg.rol === myRole && myRole !== 'GUEST');
        }

        const timeStr = this._formatMessageTime(msg.timestamp);
        const isPending = Boolean(msg._pending);
        const pendAttr = isPending ? ` data-pending="true" data-texto="${this._escape(msg.mensaje || '')}" style="opacity:0.65;"` : '';

        // Check marks: solo para mis mensajes
        let checkHtml = '';
        if (isMe) {
            const readAt = msg.read_at || null;
            const createdAt = msg.timestamp || '';
            const readAtFormatted = readAt ? this._formatFullDateTime(readAt) : '';
            const createdAtFormatted = createdAt ? this._formatFullDateTime(createdAt) : '';

            if (isPending) {
                // Pendiente: aún no confirmado por Supabase → reloj
                checkHtml = `<span class="chat-msg-check pending" title="Enviando..."><svg class="chat-check-clock" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.4"/><polyline points="8,4.5 8,8 10.5,9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
            } else if (readAt) {
                // Leído: tiene read_at en BD → doble check verde
                checkHtml = `<span class="chat-msg-check read" data-created="${this._escape(createdAtFormatted)}" data-read="${this._escape(readAtFormatted)}" title="Leído ${readAtFormatted}">✓✓</span>`;
            } else {
                // Enviado: confirmado en BD (created_at existe), sin read_at aún → doble check gris
                checkHtml = `<span class="chat-msg-check sent" data-created="${this._escape(createdAtFormatted)}" data-read="" title="Enviado ${createdAtFormatted}">✓✓</span>`;
            }
        }

        const authorClass = !isMe ? 'chat-msg-author clickable-author' : 'chat-msg-author';
        const authorAttr = !isMe ? ` data-author="${this._escape(emisor)}" title="Ver perfil de ${this._escape(emisor)}"` : '';

        return `
            <div class="chat-msg-bubble ${isMe ? 'is-me' : 'is-other'}" data-msg-id="${this._escape(msg.id_msg || '')}"${pendAttr}>
                <div class="${authorClass}"${authorAttr}>${this._escape(isMe ? 'Tú' : emisor)}</div>
                ${msg.mensaje ? `<div>${this._escape(msg.mensaje)}</div>` : ''}
                ${msg.imagen ? `<img class="chat-msg-img" src="${this._escape(msg.imagen)}" alt="Adjunto" loading="lazy" />` : ''}
                <div class="chat-msg-time">${timeStr} ${checkHtml}</div>
            </div>
        `;
    }

    async _handleSendMessage() {
        const input = this.viewport?.querySelector('#chat-input');
        const text = (input?.value || '').trim();
        const imgFile = this.pendingImageFile;

        if (!text && !imgFile) return;

        const btnSend = this.viewport?.querySelector('#chat-btn-send');
        if (btnSend) btnSend.disabled = true;

        const myName = this.currentUser?.displayName || this.currentUser?.nombre || 'Operador';
        const myRole = (this.currentUser?.rol || 'ADMIN').toUpperCase();

        // Burbuja optimista
        const optimisticMsg = {
            id_msg: `opt_${Date.now()}`,
            emisor: myName,
            rol: myRole,
            mensaje: text,
            imagen: imgFile ? URL.createObjectURL(imgFile) : '',
            timestamp: new Date().toISOString(),
            _pending: true
        };

        this._appendBubble(optimisticMsg);
        if (input) input.value = '';
        this._clearPendingImage();

        if (this.soundService) this.soundService.playRole('ENVIAR_MSG');

        const isDM = String(this.currentNovedadId || '').startsWith('DM_');
        const myKey = this._getUserChatKey(this.currentUser);
        let targetKey = null;

        if (isDM) {
            const parts = String(this.currentNovedadId).replace('DM_', '').split('_');
            targetKey = parts.find(p => p !== myKey) || parts[0];
        }

        try {
            const sent = await this.sendChatMessageUseCase.execute({
                idNovedad: this.currentNovedadId,
                lote: this.currentNovedad?.op || this.currentNovedad?.lote || '',
                planta: this.currentNovedad?.planta || '',
                productora: this.currentNovedad?.productora || '',
                emisor: myName,
                rol: myRole,
                mensaje: text,
                imagen: '',
                imagenFile: imgFile,
                tipo: isDM ? 'DIRECTO' : 'NOVEDAD',
                emisor_id: myKey,
                destinatario_id: targetKey
            });

            // Si se envió y tenemos su id definitivo, consolidar la burbuja optimista
            if (sent && (sent.id_msg || sent.id)) {
                const realId = sent.id_msg || sent.id;
                const body = this.viewport?.querySelector('#chat-messages-body');
                const prov = body?.querySelector(`[data-msg-id="${optimisticMsg.id_msg}"]`)
                    || (text ? body?.querySelector(`[data-pending="true"][data-texto="${CSS.escape(text)}"]`) : null)
                    || body?.querySelector('[data-pending="true"]');
                if (prov) {
                    prov.setAttribute('data-msg-id', realId);
                    prov.removeAttribute('data-pending');
                    prov.removeAttribute('data-texto');
                    prov.style.opacity = '1';

                    // Actualizar el check: reloj → ✓✓ gris (enviado, confirmado en BD)
                    const checkEl = prov.querySelector('.chat-msg-check');
                    if (checkEl && checkEl.classList.contains('pending')) {
                        const createdFormatted = this._formatFullDateTime(sent.created_at || new Date().toISOString());
                        checkEl.classList.remove('pending');
                        checkEl.classList.add('sent');
                        checkEl.innerHTML = '✓✓';
                        checkEl.dataset.created = createdFormatted;
                        checkEl.dataset.read = '';
                        checkEl.title = `Enviado ${createdFormatted}`;
                    }
                }
                if (!this.messages.some(m => (m.id || m.id_msg) === realId)) {
                    this.messages.push(this._normalizeMsg(sent));
                }
            }
        } catch (err) {
            console.error('[ChatsModule] Error enviando mensaje:', err);
            if (this.soundService) this.soundService.playRole('ERROR');
            Toast.error(err?.message || 'Error al enviar el mensaje.');
            // Quitar burbuja en error
            const body = this.viewport?.querySelector('#chat-messages-body');
            body?.querySelector(`[data-msg-id="${optimisticMsg.id_msg}"]`)?.remove();
        } finally {
            if (btnSend) btnSend.disabled = false;
        }
    }

    _appendBubble(msg) {
        const body = this.viewport?.querySelector('#chat-messages-body');
        if (!body) return;

        // Quitar skeleton y estado vacío si existían
        body.querySelector('.chat-skel-bubbles')?.remove();
        body.querySelector('div[style*="margin:auto"]')?.remove();

        const myRole = (this.currentUser?.rol || 'ADMIN').toUpperCase();
        const myName = (this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase().trim();

        const temp = document.createElement('div');
        temp.innerHTML = this._renderBubbleHtml(msg, myRole, myName);
        const el = temp.firstElementChild;
        if (el) {
            body.appendChild(el);
            this._scrollToBottom();
            this._bindImageLightbox();
            this._bindCheckTaps();
        }
    }

    _startConversationRealtime(idNovedad) {
        this._convToken++;
        const currentToken = this._convToken;
        this._stopConversationRealtime();

        const client = getSupabaseClient();
        if (!client) return;

        this._convChannel = client
            .channel(`chats-conv:${idNovedad}`)
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'chat',
                filter: `id_novedad=eq.${idNovedad}`
            }, (payload) => {
                if (currentToken !== this._convToken) return;
                const raw = payload.new;
                if (!raw) return;

                const msgId = raw.id_msg || raw.id || null;
                if (msgId && this.messages.some(m => (m.id || m.id_msg) === msgId)) return;

                const body = this.viewport?.querySelector('#chat-messages-body');
                if (msgId && body?.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`)) return;

                // Si hay una burbuja pendiente (optimista), removerla antes de insertar la confirmada
                const rawText = String(raw.mensaje || '').trim();
                const provisional = (rawText ? body?.querySelector(`[data-pending="true"][data-texto="${CSS.escape(rawText)}"]`) : null)
                    || body?.querySelector('[data-pending="true"]');
                if (provisional) {
                    provisional.remove();
                }

                const normalized = this._normalizeMsg(raw);
                this.messages.push(normalized);
                this._appendBubble(normalized);

                // Marcar como leído si no es propio
                if (this.markChatReadUseCase) {
                    const isDM = String(idNovedad).startsWith('DM_') || String(raw.tipo || '').toUpperCase() === 'DIRECTO';
                    const myKey = this._getUserChatKey(this.currentUser);
                    const myName = String(this.currentUser?.displayName || this.currentUser?.nombre || '').toUpperCase().trim();
                    const sender = String(raw.emisor || raw.autor || '').toUpperCase().trim();
                    const dest = String(raw.destinatario_id || '').toUpperCase().trim();

                    const isFromOther = isDM ? (dest ? dest === myKey : sender !== myName) : (raw.rol === 'GUEST');

                    if (isFromOther) {
                        if (this.soundService) this.soundService.playChat();
                        this.markChatReadUseCase.execute({
                            idNovedad: idNovedad,
                            rol: this.currentUser?.rol || 'ADMIN',
                            destinatario_id: myKey
                        }).catch(() => { });
                    }
                }
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'chat',
                filter: `id_novedad=eq.${idNovedad}`
            }, (payload) => {
                if (currentToken !== this._convToken) return;
                const row = payload.new;
                if (!row || !row.read_at) return;

                const msgId = row.id_msg || row.id || null;
                if (!msgId) return;

                // Actualizar en memoria
                const memMsg = this.messages.find(m => (m.id || m.id_msg) === msgId);
                if (memMsg) memMsg.read_at = row.read_at;

                // Actualizar el check mark en el DOM
                const body = this.viewport?.querySelector('#chat-messages-body');
                const bubbleEl = body?.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
                if (bubbleEl) {
                    const checkEl = bubbleEl.querySelector('.chat-msg-check');
                    if (checkEl && !checkEl.classList.contains('read')) {
                        const readFormatted = this._formatFullDateTime(row.read_at);
                        checkEl.classList.remove('sent', 'delivered', 'pending');
                        checkEl.classList.add('read');
                        checkEl.textContent = '✓✓';
                        checkEl.dataset.read = readFormatted;
                        checkEl.title = `Leído ${readFormatted}`;
                    }
                }
            })
            .subscribe();
    }

    _stopConversationRealtime() {
        if (this._convChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._convChannel);
            } catch (_) { }
            this._convChannel = null;
        }
    }

    _scrollToBottom() {
        const body = this.viewport?.querySelector('#chat-messages-body');
        if (body) {
            body.scrollTop = body.scrollHeight;
        }
    }

    _bindImageLightbox() {
        const imgs = this.viewport?.querySelectorAll('.chat-msg-img') || [];
        imgs.forEach(img => {
            img.onclick = () => {
                const src = img.getAttribute('src');
                if (!src) return;

                const lightbox = document.createElement('div');
                lightbox.className = 'chat-lightbox';
                lightbox.innerHTML = `<img src="${src}" alt="Foto ampliada" />`;
                lightbox.onclick = () => lightbox.remove();
                document.body.appendChild(lightbox);
            };
        });
    }

    /* ══════════════════════════════════════════════════════════════════════
       Utilidades de Normalización y Tiempo
       ══════════════════════════════════════════════════════════════════════ */

    _normalizeMsg(m) {
        return {
            id: m.id || null,
            id_msg: m.id_msg || m.ID_MSG || m.id || null,
            emisor: m.emisor || m.autor || m.usuario || 'Usuario',
            rol: (m.rol || 'GUEST').toUpperCase(),
            mensaje: m.mensaje || m.MENSAJE || '',
            imagen: m.imagen || m.imagen_url || '',
            timestamp: m.timestamp || m.created_at || new Date().toISOString(),
            read_at: m.read_at || null,
            emisor_id: m.emisor_id || m.emisorId || null,
            destinatario_id: m.destinatario_id || m.destinatarioId || null,
            _pending: m._pending || false
        };
    }

    _formatRelativeTime(iso) {
        if (!iso) return '';
        try {
            const date = new Date(iso);
            if (isNaN(date.getTime())) return '';
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffMin = Math.floor(diffMs / (1000 * 60));
            const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

            if (diffMin < 1) return 'Ahora';
            if (diffMin < 60) return `${diffMin}m`;
            if (diffHours < 24) return `${diffHours}h`;

            const d = date.getDate().toString().padStart(2, '0');
            const m = (date.getMonth() + 1).toString().padStart(2, '0');
            return `${d}/${m}`;
        } catch (_) {
            return '';
        }
    }

    _formatMessageTime(iso) {
        if (!iso) return '';
        try {
            let normalized = String(iso).trim();
            if (!normalized.includes('T')) normalized = normalized.replace(' ', 'T');
            normalized = normalized.replace(/([+-]\d{2})$/, '$1:00');
            const date = new Date(normalized);
            if (isNaN(date.getTime())) return '';
            const h = date.getHours().toString().padStart(2, '0');
            const m = date.getMinutes().toString().padStart(2, '0');
            return `${h}:${m}`;
        } catch (_) {
            return '';
        }
    }

    _formatFullDateTime(iso) {
        if (!iso) return '';
        try {
            // Normalizar formato Supabase: "2026-11-05 11:23:11.519-05" → "2026-11-05T11:23:11.519-05:00"
            let normalized = String(iso).trim();
            if (!normalized.includes('T')) {
                normalized = normalized.replace(' ', 'T');
            }
            normalized = normalized.replace(/([+-]\d{2})$/, '$1:00');

            const date = new Date(normalized);
            if (isNaN(date.getTime())) return '';
            const d = date.getDate().toString().padStart(2, '0');
            const mo = (date.getMonth() + 1).toString().padStart(2, '0');
            const y = date.getFullYear();
            const h = date.getHours().toString().padStart(2, '0');
            const mi = date.getMinutes().toString().padStart(2, '0');
            return `${d}/${mo}/${y} ${h}:${mi}`;
        } catch (_) {
            return '';
        }
    }

    _bindCheckTaps() {
        const checks = this.viewport?.querySelectorAll('.chat-msg-check') || [];
        checks.forEach(el => {
            if (el._boundCheck) return;
            el._boundCheck = true;
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const existing = this.viewport?.querySelector('.chat-check-tooltip');
                if (existing) existing.remove();

                const created = el.dataset.created || '';
                const readAt = el.dataset.read || '';
                const isRead = el.classList.contains('read');
                const isPending = el.classList.contains('pending');

                const tooltip = document.createElement('div');
                tooltip.className = 'chat-check-tooltip';

                if (isPending) {
                    tooltip.innerHTML = `
                        <div class="chat-check-tooltip-row">
                            <svg class="chat-check-tooltip-clock" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.4"/><polyline points="8,4.5 8,8 10.5,9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            <span>Enviando…</span>
                        </div>
                    `;
                } else {
                    const isSent = el.classList.contains('sent');
                    tooltip.innerHTML = `
                        <div class="chat-check-tooltip-row">
                            <span class="chat-check-tooltip-icon ${isRead ? 'sent' : 'sent'}">✓</span>
                            <div class="chat-check-tooltip-text">
                                <span class="chat-check-tooltip-label">Enviado</span>
                                <span>${created || '—'}</span>
                            </div>
                        </div>
                        <div class="chat-check-tooltip-row">
                            <span class="chat-check-tooltip-icon ${isRead ? 'read' : ''}">✓✓</span>
                            <div class="chat-check-tooltip-text">
                                <span class="chat-check-tooltip-label">Leído</span>
                                <span>${isRead && readAt ? readAt : 'Pendiente de lectura'}</span>
                            </div>
                        </div>
                    `;
                }

                const bubble = el.closest('.chat-msg-bubble');
                if (bubble) {
                    // Montar en el scroll container para no quedar cortado por overflow:hidden de la burbuja
                    const messagesBody = this.viewport?.querySelector('#chat-messages-body') || document.body;
                    messagesBody.style.position = 'relative';
                    messagesBody.appendChild(tooltip);

                    // Posicionar: calcular coordenadas del check relativas al scroll container
                    const checkRect = el.getBoundingClientRect();
                    const containerRect = messagesBody.getBoundingClientRect();
                    const scrollTop = messagesBody.scrollTop;

                    // Altura del header sticky para no quedar tapado
                    const header = this.viewport?.querySelector('.chat-view-header');
                    const headerBottom = header ? header.getBoundingClientRect().bottom : containerRect.top;

                    // Primero renderizar para conocer el alto real del tooltip
                    tooltip.style.visibility = 'hidden';
                    tooltip.style.position = 'absolute';
                    tooltip.style.right = `${containerRect.right - checkRect.right}px`;

                    // Calcular posición vertical: preferir encima del check
                    const tooltipHeight = tooltip.offsetHeight || 80;
                    const spaceAbove = checkRect.top - headerBottom;
                    const fitsAbove = spaceAbove >= tooltipHeight + 10;

                    const topAbove = (checkRect.top - containerRect.top + scrollTop) - tooltipHeight - 8;
                    const topBelow = (checkRect.bottom - containerRect.top + scrollTop) + 8;

                    tooltip.style.top = fitsAbove
                        ? `${Math.max(scrollTop + (headerBottom - containerRect.top) + 6, topAbove)}px`
                        : `${topBelow}px`;

                    tooltip.style.right = `${containerRect.right - checkRect.right + 4}px`;
                    tooltip.style.visibility = 'visible';

                    const close = () => { tooltip.remove(); document.removeEventListener('click', close); };
                    setTimeout(() => document.addEventListener('click', close), 50);
                }
            });
        });

        // Click en autor de mensaje para consultar su perfil
        const authorEls = this.viewport?.querySelectorAll('.chat-msg-author.clickable-author') || [];
        authorEls.forEach(el => {
            if (el._boundAuthor) return;
            el._boundAuthor = true;
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const author = el.getAttribute('data-author');
                if (author) this._showUserProfile(author);
            });
        });
    }

    /* ══════════════════════════════════════════════════════════════════════
       ELIMINACIÓN DE CHAT DM (swipe-to-delete)
       ══════════════════════════════════════════════════════════════════════ */

    _bindSwipeDelete(card, bg, conv) {
        let startX = 0;
        let startY = 0;
        let dragging = false;
        let lockedAxis = null; // 'h' | 'v'
        const THRESHOLD = 80;

        const applyMove = (dx) => {
            const clamped = Math.min(0, dx);
            const pct = Math.min(Math.abs(clamped) / THRESHOLD, 1);
            card.style.transform = `translateX(${clamped}px)`;
            // El fondo emerge desde la derecha — su ancho crece con el desplazamiento
            bg.style.opacity = String(pct);
            bg.style.width = `${Math.max(0, Math.abs(clamped))}px`;
        };

        const reset = () => {
            const wrap = card.closest('.chats-swipe-wrap');
            wrap?.classList.remove('swiping');
            card.style.transition = 'transform 0.25s ease';
            card.style.transform = 'translateX(0)';
            bg.style.opacity = '0';
            bg.style.width = '0';
            setTimeout(() => { card.style.transition = ''; }, 260);
        };

        card.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            dragging = true;
            lockedAxis = null;
            card.style.transition = '';
        }, { passive: true });

        card.addEventListener('touchmove', (e) => {
            if (!dragging) return;
            const dx = e.touches[0].clientX - startX;
            const dy = e.touches[0].clientY - startY;
            if (!lockedAxis) {
                if (Math.abs(dx) > Math.abs(dy) + 5) lockedAxis = 'h';
                else if (Math.abs(dy) > Math.abs(dx) + 5) lockedAxis = 'v';
                else return;
            }
            if (lockedAxis === 'v') return;
            if (dx > 4) { reset(); dragging = false; return; }
            e.preventDefault();
            card.closest('.chats-swipe-wrap')?.classList.add('swiping');
            applyMove(dx);
        }, { passive: false });

        card.addEventListener('touchend', (e) => {
            if (!dragging) return;
            dragging = false;
            const wrap = card.closest('.chats-swipe-wrap');
            wrap?.classList.remove('swiping');
            if (lockedAxis !== 'h') return;
            const dx = e.changedTouches[0].clientX - startX;
            if (dx < 0 && Math.abs(dx) >= THRESHOLD) {
                card.style.transition = 'transform 0.2s ease';
                card.style.transform = 'translateX(-100%)';
                setTimeout(() => this._confirmDeleteDM(conv, wrap), 200);
            } else {
                reset();
            }
        });
    }

    async _confirmDeleteDM(conv, wrapEl) {
        // Bottom sheet estilo Telegram/WhatsApp — sin jerga técnica
        const nombre = this._escape(conv.targetUser?.nombre || 'este contacto');

        // Avatar
        const photoUrl = conv.targetUser?.fotoUrl || conv.targetUser?.foto_url || '';
        const nameParts = String(conv.targetUser?.nombre || '').trim().split(/\s+/);
        const initials = nameParts.length >= 2
            ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
            : String(conv.targetUser?.nombre || '?').slice(0, 2).toUpperCase();
        const avatarHtml = photoUrl
            ? `<img src="${this._escape(photoUrl)}" style="width:52px;height:52px;border-radius:50%;object-fit:cover;display:block;" />`
            : `<div style="width:52px;height:52px;border-radius:50%;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1rem;">${initials}</div>`;

        const sheet = document.createElement('div');
        sheet.className = 'chats-del-overlay';
        sheet.innerHTML = `
            <div class="chats-del-sheet" role="dialog" aria-modal="true" aria-label="Eliminar conversación">
                <div class="chat-profile-pill"></div>
                <div class="chats-del-avatar">${avatarHtml}</div>
                <p class="chats-del-title">Eliminar conversación con<br><strong>${nombre}</strong></p>
                <p class="chats-del-sub">Los mensajes desaparecerán de tu cuenta. El otro participante no será notificado.</p>
                <div class="chats-del-actions">
                    <button class="chats-del-btn-cancel" id="dm-del-cancel">Cancelar</button>
                    <button class="chats-del-btn-confirm" id="dm-del-confirm">Eliminar para mí</button>
                </div>
            </div>
        `;

        document.body.appendChild(sheet);
        requestAnimationFrame(() => sheet.classList.add('open'));

        const restoreCard = () => {
            if (wrapEl) {
                const c = wrapEl.querySelector('.chats-conv-card');
                if (c) { c.style.transition = 'transform 0.25s ease'; c.style.transform = 'translateX(0)'; }
                const bg = wrapEl.querySelector('.chats-swipe-bg');
                if (bg) { bg.style.opacity = '0'; bg.style.width = '0'; }
            }
        };

        const closeSheet = (andRestore = false) => {
            sheet.classList.remove('open');
            setTimeout(() => { sheet.remove(); if (andRestore) restoreCard(); }, 280);
        };

        sheet.querySelector('#dm-del-cancel').addEventListener('click', () => closeSheet(true));
        sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(true); });

        sheet.querySelector('#dm-del-confirm').addEventListener('click', async () => {
            closeSheet(false);
            await this._executeDMDelete(conv, wrapEl);
        });
    }

    async _executeDMDelete(conv, wrapEl) {
        const myKey = this._getUserChatKey(this.currentUser);
        try {
            const result = await this.deleteDMChatUseCase.execute({
                idNovedad: conv.idNovedad,
                userId: myKey
            });

            // Quitar de la lista en memoria
            this.conversations = this.conversations.filter(c => c.idNovedad !== conv.idNovedad);

            // Animar salida del wrapper
            if (wrapEl) {
                wrapEl.style.transition = 'max-height 0.3s ease, opacity 0.3s ease';
                wrapEl.style.overflow = 'hidden';
                wrapEl.style.maxHeight = wrapEl.offsetHeight + 'px';
                requestAnimationFrame(() => {
                    wrapEl.style.maxHeight = '0';
                    wrapEl.style.opacity = '0';
                    setTimeout(() => wrapEl.remove(), 300);
                });
            }

            if (result.action === 'deleted_permanently') {
                Toast.success('Conversación eliminada.');
            } else {
                Toast.success('Conversación eliminada.');
            }
        } catch (err) {
            Toast.error('No se pudo eliminar: ' + (err.message || 'Error desconocido'));
            // Restaurar card en caso de error
            if (wrapEl) {
                const c = wrapEl.querySelector('.chats-conv-card');
                if (c) { c.style.transition = 'transform 0.25s ease'; c.style.transform = 'translateX(0)'; }
            }
        }
    }

    _escape(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    _formatBirthdayText(dateStr) {
        if (!dateStr || dateStr === '—') return '';
        const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const clean = String(dateStr).trim().split('T')[0];
        const parts = clean.split('-');
        if (parts.length >= 3) {
            const dia = parseInt(parts[2], 10);
            const mesIdx = parseInt(parts[1], 10) - 1;
            if (!isNaN(dia) && mesIdx >= 0 && mesIdx < 12) {
                return `${dia} de ${MESES_ES[mesIdx]}`;
            }
        }
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
            return `${d.getUTCDate()} de ${MESES_ES[d.getUTCMonth()]}`;
        }
        return String(dateStr);
    }

    _formatDateText(dateStr) {
        if (!dateStr || dateStr === '—') return '';
        const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const clean = String(dateStr).trim().split('T')[0];
        const parts = clean.split('-');
        if (parts.length >= 3) {
            const anio = parts[0];
            const dia = parseInt(parts[2], 10);
            const mesIdx = parseInt(parts[1], 10) - 1;
            if (!isNaN(dia) && mesIdx >= 0 && mesIdx < 12) {
                return `${dia} de ${MESES_ES[mesIdx]} de ${anio}`;
            }
        }
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
            return `${d.getUTCDate()} de ${MESES_ES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
        }
        return String(dateStr);
    }

    _calcularAntiguedad(fechaStr) {
        if (!fechaStr || fechaStr === '—') return '';
        const clean = String(fechaStr).trim().split('T')[0];
        const parts = clean.split('-');
        let inicio;
        if (parts.length >= 3) {
            inicio = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        } else {
            inicio = new Date(fechaStr);
        }
        if (isNaN(inicio.getTime())) return '';
        const hoy = new Date();
        if (inicio > hoy) return '0 días';

        let anos = hoy.getFullYear() - inicio.getFullYear();
        let meses = hoy.getMonth() - inicio.getMonth();
        let dias = hoy.getDate() - inicio.getDate();

        if (dias < 0) {
            meses--;
            const prevMonthLastDay = new Date(hoy.getFullYear(), hoy.getMonth(), 0).getDate();
            dias += prevMonthLastDay;
        }
        if (meses < 0) {
            anos--;
            meses += 12;
        }

        const segmentos = [];
        if (anos > 0) segmentos.push(`${anos} ${anos === 1 ? 'año' : 'años'}`);
        if (meses > 0) segmentos.push(`${meses} ${meses === 1 ? 'mes' : 'meses'}`);
        if (dias > 0 || segmentos.length === 0) segmentos.push(`${dias} ${dias === 1 ? 'día' : 'días'}`);

        return segmentos.join(', ');
    }

    /* ══════════════════════════════════════════════════════════════════════
       PERFIL DE USUARIO — Modal bottom-sheet desde la conversación
       ══════════════════════════════════════════════════════════════════════ */

    async _showUserProfile(targetParam = null) {
        // Remover modal anterior si existe
        document.querySelector('#chat-profile-modal')?.remove();

        const isDM = String(this.currentNovedadId || '').startsWith('DM_');
        let profileData = null;

        // Asegurar que el catálogo de usuarios esté cargado en memoria para obtener datos completos
        if (this.usersMap.size === 0 && this.dataService && typeof this.dataService.getUsers === 'function') {
            try {
                const users = await this.dataService.getUsers();
                (users || []).forEach(u => {
                    const k = this._getUserChatKey(u);
                    if (k) this.usersMap.set(k, u);
                    if (u.cedula) this.usersMap.set(String(u.cedula).trim().toUpperCase(), u);
                    if (u.nombre) this.usersMap.set(String(u.nombre).trim().toUpperCase(), u);
                });
            } catch (e) {
                console.warn('[ChatsModule] No se pudieron precargar usuarios para perfil:', e);
            }
        }

        if (targetParam && typeof targetParam === 'object') {
            profileData = targetParam;
        } else if (typeof targetParam === 'string' && targetParam.trim()) {
            const key = targetParam.trim().toUpperCase();
            profileData = this.usersMap.get(key);
            if (!profileData) {
                // Búsqueda flexible por nombre
                for (const [, u] of this.usersMap) {
                    const uNom = String(u.nombre || u.displayName || '').trim().toUpperCase();
                    if (uNom === key || uNom.includes(key) || key.includes(uNom)) {
                        profileData = u;
                        break;
                    }
                }
            }
            if (!profileData) {
                profileData = { nombre: targetParam.trim(), _isFromMsg: true };
            }
        } else if (isDM && this._chatOtherUser) {
            profileData = this._chatOtherUser;
        } else if (isDM) {
            const parts = String(this.currentNovedadId).replace('DM_', '').split('_');
            const myKey = this._getUserChatKey(this.currentUser);
            const otherKey = parts.find(p => p !== myKey) || parts[0];
            profileData = this.usersMap.get(otherKey) || null;
        } else {
            // Chat de novedad / planta
            const nov = this.novedadesMap.get(this.currentNovedadId);
            if (nov) {
                profileData = {
                    nombre: nov.planta || nov.nombre_planta || nov.nombreProductora || this._getPlantaName(nov),
                    productora: nov.productora || nov.nombreProductora || '',
                    email: nov.correo || nov.email || '',
                    telefono: nov.telefono || '',
                    cargo: nov.cargo || '',
                    rol: nov.rol || 'GUEST',
                    planta: nov.planta || nov.nombre_planta || '',
                    ciudad: nov.ciudad || '',
                    descripcion: nov.descripcion || nov.profile_descripcion || '',
                    _isNovedad: true
                };
            }
        }

        // Si tenemos un usuario parcial, enriquecerlo con usersMap preservando campos ricos
        if (profileData) {
            let fullUser = null;
            const keysToTry = [
                profileData.cedula,
                profileData.id,
                profileData.nombre,
                profileData.displayName,
                profileData.email,
                profileData.correo
            ].filter(Boolean);

            for (const k of keysToTry) {
                const normK = String(k).trim().toUpperCase();
                fullUser = this.usersMap.get(normK);
                if (fullUser) break;
            }

            if (!fullUser) {
                const cleanName = String(profileData.nombre || profileData.displayName || '').trim().toUpperCase();
                if (cleanName) {
                    for (const [, u] of this.usersMap) {
                        const uNom = String(u.nombre || u.displayName || '').trim().toUpperCase();
                        if (uNom === cleanName || uNom.includes(cleanName) || cleanName.includes(uNom)) {
                            fullUser = u;
                            break;
                        }
                    }
                }
            }

            if (fullUser && fullUser !== profileData) {
                // Clonar fullUser para NO mutar el objeto almacenado en usersMap
                const fullUserClone = { ...fullUser };
                const definedOverrides = {};
                for (const [k, v] of Object.entries(profileData)) {
                    // Solo sobreescribir con valores reales (no null/undefined/vacío)
                    // EXCEPCIÓN: si el campo es 'descripcion', solo incluirlo si es un string no-vacío
                    if (k === 'descripcion' || k === 'DESCRIPCION') {
                        if (typeof v === 'string' && v.trim() !== '' && v.trim().toLowerCase() !== 'null') {
                            definedOverrides[k] = v;
                        }
                        // Si es null/undefined/'null'/vacío, no incluir → fullUserClone.descripcion queda, pero...
                        // También limpiar descripcion en el clone si el profileData original trae null explícito
                        if (v === null || v === undefined || (typeof v === 'string' && (v.trim() === '' || v.trim().toLowerCase() === 'null'))) {
                            delete fullUserClone[k];
                        }
                    } else if (v !== '' && v !== null && v !== undefined) {
                        definedOverrides[k] = v;
                    }
                }
                profileData = { ...fullUserClone, ...definedOverrides };
            }
        }

        if (!profileData) {
            profileData = { nombre: 'Usuario', _empty: true };
        }

        const nombre = profileData.nombre || profileData.displayName || profileData.USUARIO || 'Usuario';
        const nameParts = nombre.trim().split(/\s+/);
        const initials = nameParts.length >= 2
            ? (nameParts[0].charAt(0) + nameParts[1].charAt(0)).toUpperCase()
            : nombre.slice(0, 2).toUpperCase();

        const rolRaw = String(profileData.rol || profileData.ROL || 'GUEST').toUpperCase();
        const rolLabels = {
            'ADMIN': 'Administrador',
            'MODERATOR': 'Moderador',
            'USER-P': 'Producción',
            'USER-C': 'Calidad',
            'USER-I': 'Ingreso',
            'GUEST': 'Taller',
            'PENDIENTE': 'Pendiente',
            'DESHABILITADO': 'Inactivo'
        };
        const rolLabel = rolLabels[rolRaw] || rolRaw || 'Colaborador';

        const rolColors = {
            'ADMIN': '#6366f1',
            'MODERATOR': '#3b82f6',
            'USER-P': '#10b981',
            'USER-C': '#06b6d4',
            'USER-I': '#22c55e',
            'GUEST': '#f59e0b',
            'PENDIENTE': '#f97316',
            'DESHABILITADO': '#94a3b8'
        };
        const rolColor = rolColors[rolRaw] || '#64748b';

        // Cargo o Rol en el badge principal
        const cargo = String(profileData.cargo || profileData.CARGO || '').trim();
        const badgeLabel = cargo || rolLabel;

        // Descripción y Verificación de Perfil: asegurar resolución de todos los alias posibles
        // _resolveDesc filtra null, undefined y la cadena literal "null"
        const _resolveDesc = (val) => {
            if (val === null || val === undefined) return '';
            const s = String(val).trim();
            return (s === '' || s.toLowerCase() === 'null') ? '' : s;
        };
        let descripcion = _resolveDesc(profileData.descripcion) ||
            _resolveDesc(profileData.DESCRIPCION) ||
            _resolveDesc(profileData.estado_personalizado) ||
            _resolveDesc(profileData.estadoPersonalizado) ||
            _resolveDesc(profileData.profile_descripcion) ||
            _resolveDesc(profileData.profileDescripcion) ||
            _resolveDesc(profileData.bio) ||
            _resolveDesc(profileData.descripcion_perfil) ||
            '';

        // Si no la tenemos y coincide exactamente con el usuario logueado, consultar Store / currentUser
        const cur = this.currentUser || Store.getState()?.currentUser || Store.getState()?.user || window.currentUser;
        if (!descripcion && cur) {
            // Requerir coincidencia por cédula o id (campos únicos); evitar falsos positivos por nombre/correo
            const isCur = (profileData.cedula && cur.cedula && String(profileData.cedula).trim() === String(cur.cedula).trim()) ||
                (profileData.id && cur.id && String(profileData.id).trim() === String(cur.id).trim());
            if (isCur) {
                // Solo leer, NO mutar profileData (que puede ser referencia al usersMap)
                descripcion = _resolveDesc(cur.descripcion) || _resolveDesc(cur.estadoPersonalizado) || '';
            }
        }

        const hasDesc = descripcion.length > 0;
        // Mismo criterio que en PerfilModule: verificado si tiene descripción diligenciada en su perfil
        const isVerified = hasDesc;

        const email = profileData.email || profileData.correo || profileData.EMAIL || '';
        const telefono = profileData.telefono || profileData.celular || profileData.TELEFONO || '';
        const cleanPhone = String(telefono).trim().replace(/[^0-9+]/g, '');

        const area = profileData.area || profileData.AREA || '';
        const productora = profileData.productora || profileData.PRODUCTORA || '';
        const planta = profileData.planta || profileData.PLANTA || profileData.nombrePlanta || '';
        const sede = profileData.sede || profileData.SEDE || '';
        const departamento = profileData.departamento || profileData.DEPARTAMENTO || '';
        const ciudad = profileData.ciudad || profileData.CIUDAD || '';
        const cumpleanosRaw = profileData.cumpleanos || profileData.cumpleaños || profileData.CUMPLEAÑOS || profileData.fecha_nacimiento || '';
        const cumpleanos = this._formatBirthdayText(cumpleanosRaw);
        const fechaIngresoRaw = profileData.fechaIngreso || profileData.fecha_ingreso || profileData.FECHA_INGRESO || profileData.fecha_contratacion || '';
        const antiguedad = this._calcularAntiguedad(fechaIngresoRaw) || (profileData.antiguedad && profileData.antiguedad !== '—' ? profileData.antiguedad : '');
        const fotoUrl = profileData.fotoUrl || profileData.foto_url || profileData.FOTO_URL || profileData.avatar_url || '';
        const portadaUrl = profileData.portadaUrl || profileData.portada_url || profileData.PORTADA_URL || '';

        const avatarHtml = fotoUrl
            ? `<img src="${this._escape(fotoUrl)}" alt="${this._escape(nombre)}" class="chat-profile-avatar-img" />`
            : `<span>${initials}</span>`;

        // Construir filas de información: sin teléfono ni correo explícito (ya están en botones de acción)
        let infoRows = '';

        if (cargo) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Cargo</div>
                        <div class="chat-profile-row-value">${this._escape(cargo)}</div>
                    </div>
                </div>`;
        } else if (rolLabel) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Rol</div>
                        <div class="chat-profile-row-value">${this._escape(rolLabel)}</div>
                    </div>
                </div>`;
        }

        if (area) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Área</div>
                        <div class="chat-profile-row-value">${this._escape(area)}</div>
                    </div>
                </div>`;
        }

        if (productora) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Empresa</div>
                        <div class="chat-profile-row-value">${this._escape(productora)}</div>
                    </div>
                </div>`;
        }

        if (planta || sede) {
            const sedeValor = sede || planta;
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h20"/><path d="M5 20V8l7-5 7 5v12"/><path d="M9 20v-4h6v4"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Sede</div>
                        <div class="chat-profile-row-value">${this._escape(sedeValor)}</div>
                    </div>
                </div>`;
        }

        if (antiguedad) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Antigüedad</div>
                        <div class="chat-profile-row-value">${this._escape(antiguedad)}</div>
                    </div>
                </div>`;
        }

        if (cumpleanos) {
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><line x1="12" y1="7" x2="12" y2="11"/><circle cx="12" cy="4" r="1" fill="currentColor"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Cumpleaños</div>
                        <div class="chat-profile-row-value">${this._escape(cumpleanos)}</div>
                    </div>
                </div>`;
        }

        if (ciudad || departamento) {
            const locStr = [ciudad, departamento].filter(Boolean).join(', ');
            infoRows += `
                <div class="chat-profile-row">
                    <div class="chat-profile-row-icon">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    </div>
                    <div class="chat-profile-row-content">
                        <div class="chat-profile-row-label">Ubicación</div>
                        <div class="chat-profile-row-value">${this._escape(locStr)}</div>
                    </div>
                </div>`;
        }

        if (!infoRows) {
            infoRows = `
                <div style="text-align:center;padding:24px 0;color:#94a3b8;font-size:0.84rem;">
                    No hay información adicional registrada para este usuario.
                </div>`;
        }

        const modal = document.createElement('div');
        modal.id = 'chat-profile-modal';
        modal.className = 'chat-profile-modal';
        modal.innerHTML = `
            <div class="chat-profile-sheet">
                <div class="chat-profile-cover-wrap">
                    ${portadaUrl ? `
                        <img src="${this._escape(portadaUrl)}" alt="Portada de ${this._escape(nombre)}" class="chat-profile-cover-img" />
                    ` : `
                        <div class="chat-profile-cover-default" style="background: linear-gradient(135deg, ${rolColor}44 0%, #0f172a 100%);"></div>
                    `}
                    <div class="chat-profile-pill"></div>
                    <button type="button" class="chat-profile-cover-close" id="chat-profile-cover-close" aria-label="Cerrar modal" title="Cerrar">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </div>

                <div class="chat-profile-header">
                    <div class="chat-profile-avatar" style="${fotoUrl ? 'background:transparent;' : `background:${rolColor};`}">
                        ${avatarHtml}
                    </div>

                    <div class="chat-profile-name-wrap">
                        <div class="chat-profile-name">${this._escape(nombre)}</div>
                        ${isVerified ? `
                            <span class="profile-verified-badge chat-profile-verified-badge" title="Perfil verificado" aria-label="Perfil verificado">
                                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                                    <path fill="#1d9bf0" d="m8.6 22.5-1.9-3.2-3.6-.8.4-3.7-2.5-2.8 2.5-2.8-.4-3.7 3.6-.8 1.9-3.2 3.4 1.5 3.4-1.5 1.9 3.2 3.6.8-.4 3.7 2.5 2.8-2.5 2.8.4 3.7-3.6.8-1.9 3.2-3.4-1.5-3.4 1.5z"/>
                                    <path fill="#ffffff" d="m10.2 16.2-3.5-3.5 1.4-1.4 2.1 2.1 5.3-5.3 1.4 1.4-6.7 6.7z"/>
                                </svg>
                            </span>
                        ` : ''}
                    </div>

                    <p class="profile-descripcion chat-profile-descripcion" id="chat-profile-desc" style="${hasDesc ? '' : 'display: none;'}">
                        ${this._escape(descripcion)}
                    </p>
                </div>

                <div class="chat-profile-body">
                    ${infoRows}
                </div>

                <div class="chat-profile-footer">
                    <div class="chat-profile-actions">
                        ${cleanPhone ? `
                            <a href="tel:${this._escape(cleanPhone)}" class="chat-profile-action-btn chat-profile-btn-call" aria-label="Llamar a ${this._escape(nombre)}">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                                </svg>
                                <span>Llamar</span>
                            </a>
                        ` : `
                            <button type="button" class="chat-profile-action-btn chat-profile-btn-call is-disabled" disabled title="Sin teléfono registrado" aria-label="Sin teléfono registrado">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
                                </svg>
                                <span>Llamar</span>
                            </button>
                        `}
                        ${email ? `
                            <a href="mailto:${this._escape(email)}" class="chat-profile-action-btn chat-profile-btn-mail" aria-label="Enviar correo a ${this._escape(email)}">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                                    <polyline points="22,6 12,13 2,6"/>
                                </svg>
                                <span>Enviar correo</span>
                            </a>
                        ` : `
                            <button type="button" class="chat-profile-action-btn chat-profile-btn-mail is-disabled" disabled title="Sin correo registrado" aria-label="Sin correo registrado">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                                    <polyline points="22,6 12,13 2,6"/>
                                </svg>
                                <span>Enviar correo</span>
                            </button>
                        `}
                    </div>
                </div>
            </div>
        `;

        const targetParent = document.querySelector('.app-shell') || document.querySelector('.app-container') || document.body;
        targetParent.appendChild(modal);

        // Animar entrada
        requestAnimationFrame(() => {
            modal.classList.add('visible');
        });

        // Cerrar al tocar fuera
        modal.addEventListener('click', (e) => {
            if (e.target === modal) this._closeUserProfile();
        });

        modal.querySelector('#chat-profile-cover-close')?.addEventListener('click', () => {
            this._closeUserProfile();
        });

        // NOTA: No se hace fetch a /perfiles para enriquecer el perfil de otros usuarios
        // porque esa EF siempre retorna el perfil del usuario LOGUEADO (ignora cedula/userId del body).
        // Los datos del usersMap ya contienen el perfil completo incluyendo descripcion.
    }

    _closeUserProfile() {
        const modal = document.querySelector('#chat-profile-modal');
        if (!modal) return;
        modal.classList.remove('visible');
        setTimeout(() => modal.remove(), 250);
    }

    async _getAccessToken() {
        try {
            const client = getSupabaseClient();
            if (client?.auth?.getSession) {
                const { data } = await client.auth.getSession();
                if (data?.session?.access_token) return data.session.access_token;
            }
        } catch (_) { }
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.includes('-auth-token')) {
                    const s = JSON.parse(localStorage.getItem(k) || 'null');
                    if (s?.access_token) return s.access_token;
                }
            }
        } catch (_) { }
        return ENV.SUPABASE_KEY;
    }
}
