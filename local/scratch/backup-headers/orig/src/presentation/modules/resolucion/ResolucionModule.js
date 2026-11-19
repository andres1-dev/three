import { Toast } from '../../components/Toast.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { ResolucionCard } from './components/ResolucionCard.js';
import { SyncMasterModal } from './components/SyncMasterModal.js';
import { NovedadesSubForm } from '../formularios/forms/NovedadesSubForm.js';
import { ResolucionCobroModal } from './components/ResolucionCobroModal.js';
import { getSupabaseClient } from '../../../infrastructure/supabase/SupabaseClient.js';
import { NotificationService } from '../../../core/services/NotificationService.js';
import { generarNovedadHtmlStatico, generarMensajeWhatsAppNovedad } from '../archivo/utils/generarNovedadHtmlStatico.js';
import { compartirODescargarPdf } from '../archivo/utils/generarPdfCliente.js';

export class ResolucionModule {
    /**
     * @param {Object} deps
     * @param {HTMLElement} deps.container
     * @param {Object} deps.currentUser
     * @param {Object} deps.dataService
     * @param {import('../../core/usecases/resolucion/GetResolucionNovedadesUseCase.js').GetResolucionNovedadesUseCase} deps.getResolucionNovedadesUseCase
     * @param {import('../../core/usecases/resolucion/UpdateNovedadEstadoUseCase.js').UpdateNovedadEstadoUseCase} deps.updateNovedadEstadoUseCase
     * @param {import('../../core/usecases/resolucion/SyncNovedadMasterUseCase.js').SyncNovedadMasterUseCase} deps.syncNovedadMasterUseCase
     * @param {import('../../core/usecases/resolucion/GetChatMessagesUseCase.js').GetChatMessagesUseCase} deps.getChatMessagesUseCase
     * @param {import('../../core/usecases/resolucion/SendChatMessageUseCase.js').SendChatMessageUseCase} deps.sendChatMessageUseCase
     * @param {Object} [deps.submitNovedadUseCase]
     * @param {Object} [deps.getLotesUseCase]
     * @param {import('../../core/services/SoundService.js').SoundService} [deps.soundService]
     * @param {Function} [deps.onBack]
     */
    constructor({
        container,
        currentUser,
        dataService,
        getResolucionNovedadesUseCase,
        updateNovedadEstadoUseCase,
        syncNovedadMasterUseCase,
        getChatMessagesUseCase,
        sendChatMessageUseCase,
        listarMasterUseCase = null,
        submitNovedadUseCase = null,
        getLotesUseCase = null,
        soundService = null,
        hapticService = null,
        initialNovedadId = null,
        initialOpenChat = false,
        router = null,
        onBack = null
    }) {
        this.container = container;
        this.router = router;
        this.currentUser = currentUser;
        this.dataService = dataService;
        this.getResolucionNovedadesUseCase = getResolucionNovedadesUseCase;
        this.updateNovedadEstadoUseCase = updateNovedadEstadoUseCase;
        this.syncNovedadMasterUseCase = syncNovedadMasterUseCase;
        this.getChatMessagesUseCase = getChatMessagesUseCase;
        this.sendChatMessageUseCase = sendChatMessageUseCase;
        this.listarMasterUseCase = listarMasterUseCase;
        this.submitNovedadUseCase = submitNovedadUseCase;
        this.getLotesUseCase = getLotesUseCase;
        this.soundService = soundService;
        this.hapticService = hapticService;
        this.initialNovedadId = initialNovedadId ? String(initialNovedadId).trim() : null;
        this.initialOpenChat = Boolean(initialOpenChat);
        this.onBack = onBack;

        this.novedades = [];
        this.masterLots = [];
        this.loading = false;
        this._novedadEditorInstance = null;

        // Búsqueda
        this.searchTerm = '';

        // Modales
        this.chatModal = null;
        this.syncModal = null;
        this.cobroModal = null;

        // Notificaciones de chat no leídos (por idNovedad)
        this._unreadMap = {};         // { [idNovedad]: number }
        this._chatOpenId = null;      // idNovedad del modal actualmente abierto
        this._notifyChannel = null;   // canal Realtime global de novedades

        this._render();
    }

    async mount() {
        await this._cargarDatos();
    }

    _render() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="res-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Resolución</h1>
                <div class="header-actions">
                    <button class="icon-btn" id="res-btn-refresh" title="Recargar novedades" aria-label="Recargar novedades">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="23 4 23 10 17 10"></polyline>
                            <polyline points="1 20 1 14 7 14"></polyline>
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                        </svg>
                    </button>
                </div>
            </div>

            <!-- Loader global (SVG animado) -->
            <div id="res-loader" style="display:none;">
                ${appLoaderHtml()}
            </div>

            <!-- Estado Vacío -->
            <div class="res-empty" id="res-empty" style="display:none;">
                <div class="res-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                        <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                </div>
                <p class="res-empty-title">Sin novedades activas</p>
                <p class="res-empty-sub">Las novedades pendientes aparecerán aquí.</p>
            </div>

            <div class="res-container">

                <!-- Búsqueda -->
                <div class="res-search-wrap" id="res-search-wrap" style="display:none;">
                    <svg class="res-search-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <input type="text" class="res-search-input" id="res-search-input" placeholder="Buscar por OP, Lote, Planta, Referencia o ID..." autocomplete="off" />
                    <button type="button" class="res-search-clear" id="res-search-clear" style="display:none;" title="Limpiar">✕</button>
                </div>

                <!-- Feed de Novedades -->
                <div class="res-feed" id="res-feed"></div>
            </div>

            <!-- Lightbox de Imágenes -->
            <div class="res-lightbox" id="res-lightbox">
                <img id="res-lightbox-img" src="" alt="Vista previa" />
            </div>
        `;

        this._initModals();
        this._bindEvents();
    }

    _initModals() {
        this.syncModal = new SyncMasterModal({
            container: this.container,
            syncNovedadMasterUseCase: this.syncNovedadMasterUseCase,
            onSuccess: () => this._cargarDatos()
        });

        this._startNotifyChannel();
    }

    // ── Canal Realtime para notificaciones (modal cerrado) ────────────────────

    _startNotifyChannel() {
        // Limpiar canal previo si existe para evitar error de doble subscribe
        this._stopNotifyChannel();

        const client = getSupabaseClient();
        if (!client) return;

        // Canal sin filtro de novedad — escucha todos los INSERTs de chat
        // para las novedades que el ADMIN tiene visibles.
        this._notifyChannel = client
            .channel('resolucion-chat-notify')
            .on('postgres_changes', {
                event:  'INSERT',
                schema: 'public',
                table:  'chat'
            }, (payload) => {
                const row = payload.new;
                if (!row) return;

                const idNov = String(row.id_novedad || '').trim().toUpperCase();
                const rol   = String(row.rol || '').toUpperCase();

                // Solo notificar mensajes del GUEST (el externo) y solo si el
                // modal de esa novedad está cerrado en este momento
                if (rol === 'GUEST' && idNov && idNov !== (this._chatOpenId || '').toUpperCase()) {
                    this._unreadMap[idNov] = (this._unreadMap[idNov] || 0) + 1;
                    this._updateChatBadge(idNov, this._unreadMap[idNov]);
                    // Reproducir sonido de chat
                    if (this.soundService) this.soundService.playChat();
                }
            })
            .subscribe();
    }

    _stopNotifyChannel() {
        if (this._notifyChannel) {
            try {
                const client = getSupabaseClient();
                client?.removeChannel(this._notifyChannel);
            } catch (_) {}
            this._notifyChannel = null;
        }
    }

    /**
     * Actualiza el badge del botón de chat en el DOM sin re-renderizar la tarjeta.
     * @param {string} idNovedad
     * @param {number} count
     */
    _updateChatBadge(idNovedad, count) {
        const btn = this.container.querySelector(`#btn-chat-${idNovedad}`);
        if (!btn) return;
        let badge = btn.querySelector('.rc-badge');
        if (count > 0) {
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'rc-badge';
                btn.appendChild(badge);
            }
            badge.textContent = count > 9 ? '9+' : String(count);
        } else {
            badge?.remove();
        }
    }

    _bindEvents() {
        this.container.querySelector('#res-btn-back')?.addEventListener('click', () => {
            if (typeof this.onBack === 'function') this.onBack();
        });

        this.container.querySelector('#res-btn-refresh')?.addEventListener('click', () => {
            this._cargarDatos();
        });

        // Búsqueda
        const searchInput = this.container.querySelector('#res-search-input');
        const clearBtn = this.container.querySelector('#res-search-clear');

        searchInput?.addEventListener('input', (e) => {
            this.searchTerm = (e.target.value || '').toLowerCase().trim();
            if (clearBtn) clearBtn.style.display = this.searchTerm ? 'flex' : 'none';
            this._renderFeed();
        });

        clearBtn?.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            this.searchTerm = '';
            clearBtn.style.display = 'none';
            this._renderFeed();
        });

        // Lightbox close
        const lightbox = this.container.querySelector('#res-lightbox');
        lightbox?.addEventListener('click', () => {
            lightbox.classList.remove('active');
        });
    }

    async _cargarDatos() {
        if (this.loading) return;
        this.loading = true;
        this._showLoader(true);

        const btnRefresh = this.container.querySelector('#res-btn-refresh');
        if (btnRefresh) btnRefresh.classList.add('is-loading');

        try {
            const prod = this.currentUser?.idProductora || this.currentUser?.id_productora || this.currentUser?.productora || '';
            const userRol = this.currentUser?.rol || this.currentUser?.ROL || this.currentUser?.role || '';

            const [novedades, lotesMaster] = await Promise.all([
                this.getResolucionNovedadesUseCase.execute({
                    soloFinalizados: 'TODOS',
                    productora: prod,
                    rol: userRol
                }),
                this.listarMasterUseCase 
                    ? this.listarMasterUseCase.execute().catch(() => []) 
                    : []
            ]);

            this.novedades = novedades || [];
            this.masterLots = lotesMaster || [];
            this._renderFeed();
            this._checkInitialDirectAccess();
        } catch (err) {
            console.error('[ResolucionModule] Error cargando datos:', err);
            Toast.error('Error al sincronizar novedades: ' + err.message);
        } finally {
            this.loading = false;
            this._showLoader(false);
            if (btnRefresh) btnRefresh.classList.remove('is-loading');
        }
    }

    _showLoader(show) {
        const loader = this.container.querySelector('#res-loader');
        const feed = this.container.querySelector('#res-feed');
        const empty = this.container.querySelector('#res-empty');
        const searchWrap = this.container.querySelector('#res-search-wrap');
        if (loader) loader.style.display = show ? 'flex' : 'none';
        if (show) {
            if (feed) feed.style.display = 'none';
            if (empty) empty.style.display = 'none';
            if (searchWrap && !this.searchTerm) searchWrap.style.display = 'none';
        }
    }

    _renderFeed() {
        const feed = this.container.querySelector('#res-feed');
        const empty = this.container.querySelector('#res-empty');
        const searchWrap = this.container.querySelector('#res-search-wrap');
        if (!feed) return;

        // Ocultar buscador si no hay novedades activas (igual que en el módulo de chats)
        const hasActivas = this.novedades && this.novedades.some(n => n.estado !== 'FINALIZADO');
        if (searchWrap) {
            searchWrap.style.display = (hasActivas || this.searchTerm) ? '' : 'none';
        }

        // Filtrar datos
        const filtradas = this.novedades.filter(n => {
            if (!this.searchTerm && n.estado === 'FINALIZADO') {
                return false;
            }

            // Filtro Búsqueda
            if (this.searchTerm) {
                const term = this.searchTerm;
                const matchOp = String(n.op || n.lote || '').toLowerCase().includes(term);
                const matchPlanta = String(n.planta || '').toLowerCase().includes(term);
                const matchRef = String(n.referencia || '').toLowerCase().includes(term);
                const matchId = String(n.idNovedad || '').toLowerCase().includes(term);
                const matchDesc = String(n.descripcion || '').toLowerCase().includes(term);
                if (!matchOp && !matchPlanta && !matchRef && !matchId && !matchDesc) return false;
            }

            return true;
        });

        feed.innerHTML = '';

        if (!filtradas.length) {
            feed.style.display = 'none';
            if (empty) {
                empty.style.display = 'flex';
                const titleEl = empty.querySelector('.ar-empty-title');
                const subEl = empty.querySelector('.ar-empty-sub');
                if (titleEl) {
                    titleEl.textContent = this.searchTerm ? 'Sin resultados' : 'Sin novedades activas';
                }
                if (subEl) {
                    subEl.textContent = this.searchTerm
                        ? 'No hay novedades que coincidan con la búsqueda.'
                        : 'Las novedades pendientes aparecerán aquí.';
                }
            }
            return;
        }

        if (empty) empty.style.display = 'none';
        feed.style.display = 'flex';

        // Mapeo de lotes master
        const masterMap = new Map();
        this.masterLots.forEach(m => {
            const key = String(m.id_master || m.lote || m.op || '').trim();
            if (key) masterMap.set(key, m);
        });

        filtradas.forEach(n => {
            const masterRec = masterMap.get(String(n.lote || n.op).trim()) || null;
            const cardComp = new ResolucionCard({
                novedad: n,
                currentUser: this.currentUser,
                masterRecord: masterRec,
                unreadCount: this._unreadMap[n.idNovedad] || 0,
                onStatusChange: (nov, nuevo, selEl) => this._handleStatusChange(nov, nuevo, selEl),
                onOpenChat: (nov) => {
                    const idNov = nov.idNovedad || nov.id;
                    if (this.router) {
                        this.router.navigate('chats', {
                            params: { novedadId: idNov, returnTo: 'resolucion' }
                        });
                    }
                },
                onSyncMaster: (nov, missing) => this.syncModal?.open(nov, missing),
                onPreviewImage: (url) => this._openLightbox(url),
                onEdit: (nov) => this._editarNovedad(nov),
                onViewReport: (nov) => this._verPlantillaNovedad(nov),
                onShare: (nov) => this._compartirNovedad(nov),
                onArchiveChat: (nov) => this._archivarChatNovedad(nov)
            });
            feed.appendChild(cardComp.render());
        });
    }

    _editarNovedad(novedad) {
        if (!this.submitNovedadUseCase) {
            Toast.error('No se puede editar: falta el caso de uso de novedades.');
            return;
        }

        if (this._novedadEditorInstance?.unmount) {
            try { this._novedadEditorInstance.unmount(); } catch (_) {}
            this._novedadEditorInstance = null;
        }

        this.container.innerHTML = `<div id="subform-viewport-nov" class="f-subform-viewport"></div>`;
        const subViewport = this.container.querySelector('#subform-viewport-nov');

        const restaurarVista = () => {
            if (this._novedadEditorInstance?.unmount) {
                try { this._novedadEditorInstance.unmount(); } catch (_) {}
            }
            this._novedadEditorInstance = null;
            this._render();
            this._cargarDatos();
        };

        const opKey = String(novedad.op || novedad.lote || '').trim();
        const masterRec = (this.masterLots || []).find(m => String(m.id_master || m.lote || m.op || '').trim() === opKey) || null;
        const prendaReal = String(novedad.prenda || novedad.tipoPrenda || masterRec?.descripcion || masterRec?.tipoPrenda || masterRec?.prenda || masterRec?.tipo_prenda || '').trim();

        const loteActivo = {
            id_master:        opKey,
            lote:             opKey,
            op:               opKey,
            planta:           novedad.planta      || masterRec?.nombre_planta || masterRec?.planta || '',
            nombre_planta:    novedad.planta      || masterRec?.nombre_planta || masterRec?.planta || '',
            modulo:           novedad.modulo      || masterRec?.cuento || masterRec?.modulo || masterRec?.linea || '',
            linea:            novedad.modulo      || masterRec?.cuento || masterRec?.linea || masterRec?.modulo || '',
            cuento:           novedad.modulo      || masterRec?.cuento || masterRec?.modulo || masterRec?.linea || '',
            referencia:       novedad.referencia  || masterRec?.referencia || '',
            prenda:           prendaReal,
            tipoPrenda:       prendaReal,
            descripcion:      prendaReal,
            proceso:          novedad.proceso     || masterRec?.proceso || 'CONFECCION',
            genero:           novedad.genero      || masterRec?.genero || '',
            tejido:           novedad.tejido      || masterRec?.tejido || '',
            salida:           novedad.salida      || masterRec?.fecha_salida || masterRec?.salida || '',
            fecha_salida:     novedad.salida      || masterRec?.fecha_salida || masterRec?.salida || '',
            idProductora:     novedad.productora  || masterRec?.productora || masterRec?.id_productora || 1,
            productora:       novedad.productora  || masterRec?.productora || masterRec?.id_productora || 1,
            nombreProductora: novedad.nombreProductora || masterRec?.nombre_productora || masterRec?.productora_nombre || '',
            cantidad:         Number(novedad.cantidad || masterRec?.cantidad || 0),
            cantidadTotal:    Number(novedad.cantidad || masterRec?.cantidad || 0)
        };

        let productorasPrecargadas = [];
        try {
            const c1 = localStorage.getItem('cache_productoras_catalogo');
            if (c1) productorasPrecargadas = JSON.parse(c1);
            if (!productorasPrecargadas?.length) {
                const c2 = localStorage.getItem('busint_productoras_cache');
                if (c2) productorasPrecargadas = JSON.parse(c2);
            }
        } catch (_) {}

        const onSearchLotes = async ({ query, productora, searchConfig }) => {
            if (!this.getLotesUseCase) return [];
            try {
                return await this.getLotesUseCase.execute({
                    query,
                    productora: productora || novedad.productora,
                    planta: this.currentUser?.planta || '',
                    limit: 30,
                    searchConfig
                }) || [];
            } catch (_) { return []; }
        };

        const onFetchExtensiones = async ({ op, idProductora }) => {
            try {
                const pid = String(idProductora || novedad.productora || this.currentUser?.idProductora || '').trim();
                const opNum = Number(op) || 0;
                if (!opNum || !pid) return [];
                return await this.dataService.getCurvaOP({ op: opNum, idProductora: pid });
            } catch (_) { return []; }
        };

        this._novedadEditorInstance = new NovedadesSubForm({
            container: subViewport,
            activeLote: loteActivo,
            productoras: Array.isArray(productorasPrecargadas) ? productorasPrecargadas : [],
            selectedProductora: novedad.productora || '',
            onSearchLotes,
            onFetchExtensiones,
            submitUseCase: this.submitNovedadUseCase,
            currentUser: this.currentUser,
            initialData: novedad,
            isEdit: true,
            onBack: restaurarVista,
            onSuccess: () => {
                restaurarVista();
            }
        });
    }

    async _handleStatusChange(novedad, nuevoEstado, selectEl) {
        // Regla: no se puede regresar a PENDIENTE si ya está en ELABORACION o FINALIZADO
        if (nuevoEstado === 'PENDIENTE' && (novedad.estado === 'ELABORACION' || novedad.estado === 'FINALIZADO')) {
            Toast.warning('Una novedad en elaboración o finalizada no puede regresar a estado pendiente.');
            if (selectEl) selectEl.value = novedad.estado;
            return;
        }

        if (nuevoEstado === 'FINALIZADO') {
            // Revertir de inmediato el select al estado actual para que no cambie la interfaz antes de confirmar y guardar
            if (selectEl) selectEl.value = novedad.estado;

            if (!this.cobroModal) {
                this.cobroModal = new ResolucionCobroModal({
                    container: this.container,
                    onConfirm: async ({ novedad: nov, cobro, comentarios, selectEl: sel }) => {
                        await this._finalizarNovedadConCobro(nov, cobro, comentarios, sel || selectEl);
                    },
                    onCancel: ({ novedad: nov, selectEl: sel }) => {
                        const targetSel = sel || selectEl;
                        if (targetSel && nov) targetSel.value = nov.estado;
                    }
                });
            } else {
                this.cobroModal.onConfirm = async ({ novedad: nov, cobro, comentarios, selectEl: sel }) => {
                    await this._finalizarNovedadConCobro(nov, cobro, comentarios, sel || selectEl);
                };
                this.cobroModal.onCancel = ({ novedad: nov, selectEl: sel }) => {
                    const targetSel = sel || selectEl;
                    if (targetSel && nov) targetSel.value = nov.estado;
                };
            }
            this.cobroModal.open(novedad, selectEl);
            return;
        }

        if (selectEl) selectEl.disabled = true;

        try {
            await this.updateNovedadEstadoUseCase.execute({
                idNovedad: novedad.idNovedad,
                estado: nuevoEstado,
                auditor: this.currentUser?.displayName || this.currentUser?.nombre || 'Auditor'
            });

            novedad.estado = nuevoEstado;
            if (this.soundService) this.soundService.playState();
            Toast.success(`Novedad ${novedad.idNovedad} actualizada a ${nuevoEstado}.`);
            this._renderFeed();
        } catch (err) {
            console.error('[ResolucionModule] Error actualizando estado:', err);
            Toast.error(err.message || 'Error al cambiar estado.');
            if (selectEl) selectEl.value = novedad.estado;
        } finally {
            if (selectEl) selectEl.disabled = false;
        }
    }

    async _finalizarNovedadConCobro(novedad, cobro, comentarios, selectEl) {
        if (selectEl) selectEl.disabled = true;

        try {
            await this.updateNovedadEstadoUseCase.execute({
                idNovedad: novedad.idNovedad,
                estado: 'FINALIZADO',
                auditor: this.currentUser?.displayName || this.currentUser?.nombre || 'Auditor',
                metadata: {
                    cobro,
                    comentarios
                }
            });

            novedad.estado = 'FINALIZADO';
            novedad.cobro = cobro;
            novedad.comentarios = comentarios;
            if (this.soundService) this.soundService.playState();

            // Archivar chat automáticamente al finalizar la novedad
            let totalArchivados = 0;
            try {
                if (typeof this.dataService?.archiveChat === 'function') {
                    const idNov = novedad.idNovedad || novedad.id;
                    const resArchive = await this.dataService.archiveChat({ idNovedad: idNov });
                    if (resArchive?.chat) {
                        novedad.chat = resArchive.chat;
                    } else {
                        novedad.chat = JSON.stringify({ archived: true, fecha: new Date().toISOString() });
                    }
                    totalArchivados = resArchive?.count || 0;
                }
            } catch (archErr) {
                console.warn('[ResolucionModule] Advertencia al archivar chat automáticamente:', archErr);
            }

            const msgChat = totalArchivados > 0 ? ` y ${totalArchivados} mensajes de chat archivados` : '';
            Toast.success(`Novedad ${novedad.idNovedad} finalizada con cobro (${cobro})${msgChat}.`);
            this._renderFeed();
        } catch (err) {
            console.error('[ResolucionModule] Error finalizando novedad con cobro:', err);
            Toast.error(err.message || 'Error al finalizar novedad.');
            if (selectEl) selectEl.value = novedad.estado;
            throw err;
        } finally {
            if (selectEl) selectEl.disabled = false;
        }
    }

    _verPlantillaNovedad(novedad) {
        if (novedad.estado !== 'ELABORACION') {
            Toast.warning(`Solo se puede ver e imprimir la plantilla si el estado de la novedad es ELABORACIÓN (actual: ${novedad.estado || 'PENDIENTE'}).`);
            return;
        }
        try {
            // Enriquecer con datos del master si faltan en la novedad
            const opKey = String(novedad.op || novedad.lote || '').trim();
            const masterRec = (this.masterLots || []).find(m => String(m.id_master || m.lote || m.op || '').trim() === opKey) || null;
            if (masterRec) {
                if (!novedad.prenda && (masterRec.descripcion || masterRec.tipoPrenda || masterRec.prenda)) {
                    novedad.prenda = masterRec.descripcion || masterRec.tipoPrenda || masterRec.prenda;
                }
                if (!novedad.referencia && (masterRec.referencia || masterRec.ref)) {
                    novedad.referencia = masterRec.referencia || masterRec.ref;
                }
                if (!novedad.planta && (masterRec.planta || masterRec.productora)) {
                    novedad.planta = masterRec.planta || masterRec.productora;
                }
            }

            localStorage.setItem('printNovedad', JSON.stringify(novedad));
            if (novedad.planta) {
                const infoP = typeof novedad.planta === 'object' ? novedad.planta : { PLANTA: novedad.planta, nombre: novedad.planta };
                localStorage.setItem('printPlanta', JSON.stringify(infoP));
            }
            const pathname = window.location.pathname.replace(/\/[^/]*\.html$/, '/').replace(/\/$/, '');
            const url = `${window.location.origin}${pathname}/reports/novedad.html`;
            window.open(url, '_blank');
        } catch (err) {
            console.error('[ResolucionModule] Error abriendo plantilla de novedad:', err);
            Toast.error('Error al abrir plantilla: ' + err.message);
        }
    }

    async _compartirNovedad(novedad) {
        if (novedad.estado !== 'ELABORACION') {
            Toast.warning(`Solo se puede compartir o enviar el reporte si el estado de la novedad es ELABORACIÓN (actual: ${novedad.estado || 'PENDIENTE'}).`);
            return;
        }
        try {
            Toast.info('Preparando plantilla de novedad...');

            // Enriquecer con datos del master si faltan en la novedad
            const opKey = String(novedad.op || novedad.lote || '').trim();
            const masterRec = (this.masterLots || []).find(m => String(m.id_master || m.lote || m.op || '').trim() === opKey) || null;
            if (masterRec) {
                if (!novedad.prenda && (masterRec.descripcion || masterRec.tipoPrenda || masterRec.prenda)) {
                    novedad.prenda = masterRec.descripcion || masterRec.tipoPrenda || masterRec.prenda;
                }
                if (!novedad.referencia && (masterRec.referencia || masterRec.ref)) {
                    novedad.referencia = masterRec.referencia || masterRec.ref;
                }
                if (!novedad.planta && (masterRec.planta || masterRec.productora)) {
                    novedad.planta = masterRec.planta || masterRec.productora;
                }
            }

            // Sincronizar printPlanta y printNovedad en localStorage igual que en la vista previa
            try {
                localStorage.setItem('printNovedad', JSON.stringify(novedad));
                if (novedad.planta) {
                    const infoP = typeof novedad.planta === 'object' ? novedad.planta : { PLANTA: novedad.planta, nombre: novedad.planta };
                    localStorage.setItem('printPlanta', JSON.stringify(infoP));
                }
            } catch (_) {}

            const html = await generarNovedadHtmlStatico(novedad);
            const idNov = novedad.idNovedad || novedad.id || 'NOV';
            const filename = `${idNov}.pdf`;
            const mensajeWhatsApp = generarMensajeWhatsAppNovedad(novedad);

            const result = await compartirODescargarPdf({
                html,
                filename,
                title: `Novedad #${idNov}`,
                text: mensajeWhatsApp
            });

            if (result.shared) {
                Toast.success('¡Novedad y PDF compartidos exitosamente!');
            } else if (result.downloaded) {
                Toast.success(`PDF descargado como ${filename}`);
            }
        } catch (err) {
            console.error('[ResolucionModule] Error al compartir novedad:', err);
            Toast.error('Error al generar PDF: ' + err.message);
        }
    }

    async _archivarChatNovedad(novedad) {
        const idNov = novedad.idNovedad || novedad.id;
        if (!idNov) return;

        if (typeof Swal !== 'undefined') {
            const confirm = await Swal.fire({
                title: '¿Archivar chat?',
                text: `Se archivará el chat de la novedad ${idNov}. La conversación se guardará como historial permanente y se liberará el canal activo.`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#3f51b5',
                cancelButtonColor: '#64748b',
                confirmButtonText: 'Sí, archivar',
                cancelButtonText: 'Cancelar'
            });
            if (!confirm.isConfirmed) return;
        }

        try {
            Toast.info('Archivando chat...');
            const res = await this.dataService.archiveChat({ idNovedad: idNov });
            novedad.chat = res?.chat || JSON.stringify({ archived: true, fecha: new Date().toISOString() });
            Toast.success(`Chat archivado correctamente (${res?.count || 0} mensajes guardados en novedades.chat).`);
            this._renderFeed();
        } catch (err) {
            console.error('[ResolucionModule] Error archivando chat:', err);
            Toast.error('Error al archivar chat: ' + err.message);
        }
    }

    _openLightbox(url) {
        const lightbox = this.container.querySelector('#res-lightbox');
        const img = this.container.querySelector('#res-lightbox-img');
        if (lightbox && img && url) {
            img.src = url;
            lightbox.classList.add('active');
        }
    }

    _actualizarBadgesChat() {
        // Re-render feed para refrescar conteo visual de badges
        this._renderFeed();
    }

    _checkInitialDirectAccess() {
        if (!this.initialNovedadId) return;

        const targetId = this.initialNovedadId.toUpperCase();
        const found = (this.novedades || []).find(n =>
            String(n.idNovedad || n.id || '').toUpperCase() === targetId ||
            String(n.op || n.lote || '').toUpperCase() === targetId
        );

        if (found) {
            // Si el estado de la novedad no está en el filtro actual, ajustar a TODOS
            if (this.filtroEstado !== 'TODOS' && found.estado !== this.filtroEstado) {
                this.filtroEstado = 'TODOS';
                this.container.querySelectorAll('.res-filter-tab').forEach(b => {
                    b.classList.toggle('active', b.dataset.filter === 'TODOS');
                });
                this._renderFeed();
            }

            const cardEl = this.container.querySelector(`#rc-card-${found.idNovedad}`);
            if (cardEl) {
                setTimeout(() => {
                    cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    cardEl.classList.add('rc-card--direct-highlight');
                    setTimeout(() => cardEl.classList.remove('rc-card--direct-highlight'), 3000);
                }, 120);
            }

            if (this.initialOpenChat) {
                const idNov = found.idNovedad || found.id;
                if (this.router) {
                    this.router.navigate('chats', {
                        params: { novedadId: idNov, returnTo: 'resolucion' }
                    });
                }
            }
        }

        this.initialNovedadId = null;
        this.initialOpenChat = false;
    }

    highlightNovedad(targetId) {
        if (!targetId) return;
        const normalized = String(targetId).trim().toUpperCase();
        const found = this.novedades.find(n =>
            String(n.idNovedad || n.id || '').toUpperCase() === normalized ||
            String(n.op || n.lote || '').toUpperCase() === normalized
        );
        if (found) {
            if (this.filtroEstado !== 'TODOS' && found.estado !== this.filtroEstado) {
                this.filtroEstado = 'TODOS';
                this.container.querySelectorAll('.res-filter-tab').forEach(b => {
                    b.classList.toggle('active', b.dataset.filter === 'TODOS');
                });
                this._renderFeed();
            }
            const cardEl = this.container.querySelector(`#rc-card-${found.idNovedad}`);
            if (cardEl) {
                setTimeout(() => {
                    cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    cardEl.classList.add('rc-card--direct-highlight');
                    setTimeout(() => cardEl.classList.remove('rc-card--direct-highlight'), 3000);
                }, 120);
            }
        }
    }

    unmount() {
        NotificationService.getInstance().setActiveChatIdInResolucion(null);
        this._stopNotifyChannel();
        if (this.cobroModal?.close) {
            try { this.cobroModal.close(); } catch (_) {}
            this.cobroModal = null;
        }
        document.querySelectorAll('#nov-sec-modal-datos, #nov-curva-modal-backdrop, #nov-modal-config-dialog, #res-cobro-backdrop').forEach(el => el.remove());
    }
}
