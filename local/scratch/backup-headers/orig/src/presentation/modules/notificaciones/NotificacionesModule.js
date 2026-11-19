/**
 * NotificacionesModule.js
 * Módulo de presentación para Notificaciones con selección estilo iOS y eliminación.
 */

import { NotificationService } from '../../../core/services/NotificationService.js';

export class NotificacionesModule {
    /**
     * @param {Object} options
     * @param {Object} options.router
     */
    constructor({ router }) {
        this.router = router;
        this.notifService = NotificationService.getInstance();
        this.viewport = null;
        this._unsubscribe = null;

        // Estado de selección estilo iOS
        this._isSelectionMode = false;
        this._selectedIds = new Set();

        // Control de gesto desplazar y seleccionar (drag-to-select)
        this._isDragging = false;
        this._hasDragged = false;
        this._draggedIds = null;
        this._dragTargetSelected = true;

        // Manejadores globales para limpieza en unmount
        this._onPointerMoveBound = (e) => this._onPointerMove(e);
        this._onPointerUpBound   = () => this._onPointerUp();
    }

    async mount(viewport) {
        this.viewport = viewport;
        this._render();
        this._bindEvents();

        this._unsubscribe = this.notifService.subscribe(() => {
            // En modo selección solo actualizamos la barra y el header,
            // no re-renderizamos la lista para no perder el estado visual de selección.
            if (this._isSelectionMode) {
                this._updateHeaderActionButton();
                this._updateSelectionBar();
            } else {
                this._renderList();
                this._updateHeaderActionButton();
            }
        });

        window.addEventListener('pointermove', this._onPointerMoveBound);
        window.addEventListener('pointerup', this._onPointerUpBound);
        window.addEventListener('pointercancel', this._onPointerUpBound);
    }

    unmount() {
        if (this._unsubscribe) {
            this._unsubscribe();
            this._unsubscribe = null;
        }

        window.removeEventListener('pointermove', this._onPointerMoveBound);
        window.removeEventListener('pointerup', this._onPointerUpBound);
        window.removeEventListener('pointercancel', this._onPointerUpBound);

        this._isSelectionMode = false;
        this._selectedIds.clear();
        this.viewport = null;
    }

    /* ══════════════════════════════════════════════════════════════════════
       DOM-PRESERVING LIFECYCLE HOOKS
       Llamados por el Router cuando el módulo se oculta/re-muestra sin
       destruir su DOM. Navegación instantánea entre tabs de bottom-nav.
       ══════════════════════════════════════════════════════════════════════ */

    /**
     * Llamado cuando el DOM se mueve a un ghost container oculto.
     * Pausa la suscripción para no acumular re-renders invisibles.
     */
    onDetach() {
        if (this._unsubscribe) {
            this._unsubscribe();
            this._unsubscribe = null;
        }
    }

    /**
     * Llamado cuando el DOM se mueve de vuelta al viewport visible.
     * Re-suscribe y re-renderiza la lista con datos actuales.
     */
    onReattach() {
        // Re-renderizar lista con datos actuales (sin rebuild completo del DOM)
        this._renderList();
        this._updateHeaderActionButton();
        this._updateSelectionBar();

        // Re-suscribirse a cambios
        if (!this._unsubscribe) {
            this._unsubscribe = this.notifService.subscribe(() => {
                if (this._isSelectionMode) {
                    this._updateHeaderActionButton();
                    this._updateSelectionBar();
                } else {
                    this._renderList();
                    this._updateHeaderActionButton();
                }
            });
        }
    }

    _render() {
        if (!this.viewport) return;

        this.viewport.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="notif-btn-back" aria-label="Volver a Apps">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Notificaciones</h1>
                <div class="header-actions">
                    <button class="icon-btn" id="notif-btn-action" aria-label="Acción"></button>
                </div>
            </div>

            <div class="notif-container ${this._isSelectionMode ? 'notif-container--selecting' : ''}" id="notif-container">
                <div class="notif-list" id="notif-list"></div>
            </div>

            <div id="notif-bar-container"></div>
        `;

        this._updateHeaderActionButton();
        this._renderList();
        this._updateSelectionBar();
    }

    _bindEvents() {
        if (!this.viewport) return;

        this.viewport.querySelector('#notif-btn-back')?.addEventListener('click', () => {
            if (this._isSelectionMode) {
                this._exitSelectionMode();
            } else {
                this.router?.navigate('apps');
            }
        });

        this.viewport.querySelector('#notif-btn-action')?.addEventListener('click', () => {
            this._onHeaderActionClick();
        });
    }

    /* ══════════════════════════════════════════════════════════════════════
       Gestión del Botón de Cabecera (Marcar Leídas / Eliminar / Listo)
       ══════════════════════════════════════════════════════════════════════ */

    _updateHeaderActionButton() {
        const btn = this.viewport?.querySelector('#notif-btn-action');
        if (!btn) return;

        const notifications = this.notifService.getNotifications();
        const unreadCount = this.notifService.getUnreadCount();

        if (notifications.length === 0) {
            btn.style.display = 'none';
            if (this._isSelectionMode) {
                this._exitSelectionMode();
            }
            return;
        }

        btn.style.display = 'inline-flex';

        if (this._isSelectionMode) {
            // Modo selección activo: icono de cancelar / listo
            btn.innerHTML = `
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            `;
            btn.title = 'Cancelar selección';
            btn.setAttribute('aria-label', 'Cancelar selección');
        } else if (unreadCount > 0) {
            // Hay pendientes por leer: icono de marcar todas como leídas
            btn.innerHTML = `
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            `;
            btn.title = 'Marcar todas como leídas';
            btn.setAttribute('aria-label', 'Marcar todas como leídas');
        } else {
            // Todas leídas: icono papelera para entrar a seleccionar y eliminar
            btn.innerHTML = `
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6m5 0V4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v2"></path>
                </svg>
            `;
            btn.title = 'Seleccionar para eliminar';
            btn.setAttribute('aria-label', 'Seleccionar para eliminar');
        }
    }

    _onHeaderActionClick() {
        const unreadCount = this.notifService.getUnreadCount();

        if (this._isSelectionMode) {
            this._exitSelectionMode();
        } else if (unreadCount > 0) {
            this.notifService.markAllAsRead();
            this._updateHeaderActionButton();
        } else {
            this._enterSelectionMode();
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Modo Selección Estilo iOS
       ══════════════════════════════════════════════════════════════════════ */

    _enterSelectionMode() {
        this._isSelectionMode = true;
        this._selectedIds.clear();

        const container = this.viewport?.querySelector('#notif-container');
        if (container) container.classList.add('notif-container--selecting');

        this._updateHeaderActionButton();
        this._renderList();
        this._updateSelectionBar();
    }

    _exitSelectionMode() {
        this._isSelectionMode = false;
        this._selectedIds.clear();

        const container = this.viewport?.querySelector('#notif-container');
        if (container) container.classList.remove('notif-container--selecting');

        this._updateHeaderActionButton();
        this._renderList();
        this._updateSelectionBar();
    }

    _toggleSelectAll() {
        const notifications = this.notifService.getNotifications();
        if (this._selectedIds.size === notifications.length) {
            this._selectedIds.clear();
        } else {
            notifications.forEach(n => this._selectedIds.add(n.id));
        }
        this._updateAllItemsDomState();
        this._updateSelectionBar();
    }

    _deleteSelected() {
        if (this._selectedIds.size === 0) return;
        const ids = Array.from(this._selectedIds);
        this.notifService.deleteNotifications(ids);
        this._selectedIds.clear();

        const remaining = this.notifService.getNotifications();
        if (remaining.length === 0) {
            this._exitSelectionMode();
        } else {
            this._renderList();
            this._updateSelectionBar();
        }
    }

    _updateSelectionBar() {
        const barContainer = this.viewport?.querySelector('#notif-bar-container');
        if (!barContainer) return;

        if (!this._isSelectionMode) {
            barContainer.innerHTML = '';
            return;
        }

        const notifications = this.notifService.getNotifications();
        if (notifications.length === 0) {
            barContainer.innerHTML = '';
            return;
        }

        const selectedCount = this._selectedIds.size;

        barContainer.innerHTML = `
            <button class="notif-fab-delete ${selectedCount === 0 ? 'notif-fab-delete--disabled' : ''}"
                    id="notif-bar-delete"
                    aria-label="Eliminar seleccionadas"
                    ${selectedCount === 0 ? 'disabled' : ''}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6m5 0V4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v2"></path>
                </svg>
            </button>
        `;

        barContainer.querySelector('#notif-bar-delete')?.addEventListener('click', () => {
            this._deleteSelected();
        });
    }

    _updateItemDomState(id) {
        const itemEl = this.viewport?.querySelector(`.notif-item[data-id="${id}"]`);
        if (!itemEl) return;
        const isSelected = this._selectedIds.has(id);
        itemEl.classList.toggle('notif-item--selected', isSelected);
        const circle = itemEl.querySelector('.notif-select-circle');
        if (circle) {
            circle.classList.toggle('is-selected', isSelected);
        }
    }

    _updateAllItemsDomState() {
        const items = this.viewport?.querySelectorAll('.notif-item[data-id]') || [];
        items.forEach(itemEl => {
            const id = itemEl.dataset.id;
            const isSelected = this._selectedIds.has(id);
            itemEl.classList.toggle('notif-item--selected', isSelected);
            const circle = itemEl.querySelector('.notif-select-circle');
            if (circle) {
                circle.classList.toggle('is-selected', isSelected);
            }
        });
    }

    /* ══════════════════════════════════════════════════════════════════════
       Gesto Desplazar y Seleccionar (Drag-To-Select tipo iOS)
       ══════════════════════════════════════════════════════════════════════ */

    _onPointerMove(e) {
        if (!this._isDragging || !this._isSelectionMode) return;
        this._hasDragged = true;

        const el = document.elementFromPoint(e.clientX, e.clientY);
        const itemEl = el?.closest?.('.notif-item[data-id]');
        if (!itemEl) return;

        const id = itemEl.dataset.id;
        if (!id || this._draggedIds.has(id)) return;

        this._draggedIds.add(id);

        if (this._dragTargetSelected) {
            this._selectedIds.add(id);
        } else {
            this._selectedIds.delete(id);
        }

        this._updateItemDomState(id);
        this._updateSelectionBar();
    }

    _onPointerUp() {
        if (!this._isDragging) return;
        this._isDragging = false;
        this._draggedIds = null;
        this._updateSelectionBar();
    }

    /* ══════════════════════════════════════════════════════════════════════
       Renderizado de Lista de Notificaciones
       ══════════════════════════════════════════════════════════════════════ */

    _renderList() {
        const container = this.viewport?.querySelector('#notif-list');
        if (!container) return;

        const notifications = this.notifService.getNotifications();

        // Gestionar empty state como hermano del notif-container (fuera del padding)
        let emptyEl = this.viewport?.querySelector('#notif-empty');
        const notifContainer = this.viewport?.querySelector('#notif-container');
        if (!emptyEl) {
            emptyEl = document.createElement('div');
            emptyEl.id = 'notif-empty';
            emptyEl.className = 'notif-empty';
            emptyEl.style.display = 'none';
            emptyEl.innerHTML = `
                <div class="notif-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                </div>
                <p class="notif-empty-title">Sin notificaciones</p>
                <p class="notif-empty-sub">No tienes notificaciones pendientes.</p>
            `;
            if (notifContainer) {
                notifContainer.parentNode.insertBefore(emptyEl, notifContainer.nextSibling);
            } else {
                this.viewport.appendChild(emptyEl);
            }
        }

        if (notifications.length === 0) {
            if (notifContainer) notifContainer.style.display = 'none';
            emptyEl.style.display = 'flex';
            container.innerHTML = '';
            return;
        }

        emptyEl.style.display = 'none';
        if (notifContainer) notifContainer.style.display = '';
        // ── Limpiar siempre antes de re-renderizar para evitar duplicados ──
        container.innerHTML = '';
        notifications.forEach(notif => {
            const item = document.createElement('div');
            const isSelected = this._selectedIds.has(notif.id);
            item.className = `notif-item ${!notif.read ? 'notif-item--unread' : ''} ${isSelected ? 'notif-item--selected' : ''}`;
            item.dataset.id = notif.id;

            const timeStr = this._formatRelativeTime(notif.timestamp);
            const remitente = notif.remitente || notif.title || 'Remitente';

            const selectCircleHtml = this._isSelectionMode ? `
                <div class="notif-select-circle ${isSelected ? 'is-selected' : ''}" data-id="${notif.id}">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                </div>
            ` : '';

            // Avatar circular con iniciales (tal cual chats-conv-avatar) + distintivo de tipo
            const nameParts = String(remitente || '').trim().split(/\s+/).filter(Boolean);
            const initials = nameParts.length >= 2
                ? (nameParts[0].charAt(0) + nameParts[1].charAt(0)).toUpperCase()
                : ((remitente || '').charAt(0) + ((remitente || '').charAt(1) || '')).toUpperCase() || '•';
            const tipoNotif = String(notif.type || '').toLowerCase();
            const isChatType = tipoNotif === 'chat';
            const isNoticiaType = tipoNotif === 'noticia';
            const badgeSvg = isChatType
                ? `<svg viewBox="0 0 24 24" width="10" height="10" fill="#fff" stroke="none"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`
                : (isNoticiaType
                    ? `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>`
                    : `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`);
            const badgeClass = isChatType ? 'is-chat' : (isNoticiaType ? 'is-noticia' : 'is-news');
            const badgeTitle = isChatType ? 'Mensaje de chat' : (isNoticiaType ? 'Noticia' : 'Notificación');

            item.innerHTML = `
                ${selectCircleHtml}
                <div class="notif-avatar-wrap">
                    <div class="notif-item-avatar">${this._escape(initials)}</div>
                    <span class="notif-type-badge ${badgeClass}" title="${badgeTitle}">${badgeSvg}</span>
                </div>
                <div class="notif-item-body">
                    <div class="notif-item-header">
                        <span class="notif-item-title">${this._escape(remitente)}</span>
                        <span class="notif-item-time">${timeStr}</span>
                    </div>
                    <div class="notif-item-msg">${this._escape(notif.message)}</div>
                </div>
                <div class="notif-item-arrow">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="9 18 15 12 9 6"></polyline>
                    </svg>
                </div>
            `;

            // Interacción táctil / arrastre
            item.addEventListener('pointerdown', (e) => {
                if (!this._isSelectionMode) return;
                if (e.button !== undefined && e.button !== 0) return;

                this._isDragging = true;
                this._hasDragged = false;
                this._draggedIds = new Set([notif.id]);
                this._dragTargetSelected = !this._selectedIds.has(notif.id);

                if (this._dragTargetSelected) {
                    this._selectedIds.add(notif.id);
                } else {
                    this._selectedIds.delete(notif.id);
                }

                this._updateItemDomState(notif.id);
                this._updateSelectionBar();
            });

            // Evitar scroll nativo mientras se arrastra en modo selección
            item.addEventListener('touchmove', (e) => {
                if (this._isSelectionMode && this._isDragging) {
                    e.preventDefault();
                }
            }, { passive: false });

            // Click estándar en modo normal (navegar a resolución)
            item.addEventListener('click', () => {
                if (!this._isSelectionMode) {
                    this.notifService.handleOpenDirect(notif);
                }
            });

            container.appendChild(item);
        });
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

    _escape(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}
