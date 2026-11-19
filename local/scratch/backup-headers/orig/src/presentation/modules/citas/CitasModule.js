/**
 * CitasModule
 * Módulo principal de Citas de Pedido.
 * Vistas:
 *   - 'lista'      → listado con tarjetas estilo Mis Reportes (Ver, Editar, Enviar)
 *   - 'nueva-cita' → formulario de nueva cita
 */
import { Toast } from '../../components/Toast.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { Store } from '../../state/Store.js';
import { NuevaCitaView } from './views/NuevaCitaView.js';
import { compartirWhatsApp } from '../archivo/utils/generarMensajeWhatsAppCalidad.js';
import { compartirImagenCita } from './utils/generarImagenCita.js';

// Config de estados (mismo patrón que TIPO_CONFIG de MisReportes)
const ESTADO_CONFIG = {
    PENDIENTE: { color: '#92400e', bg: '#fef3c7', label: 'Pendiente' },
    CONFIRMADO: { color: '#166534', bg: '#dcfce7', label: 'Confirmado' },
    CANCELADO: { color: '#991b1b', bg: '#fee2e2', label: 'Cancelado' },
};

export class CitasModule {
    constructor({ router, submitCitaUseCase, getCitasUseCase, getLotesUseCase, dataService, params = {} }) {
        this.router = router;
        this.submitCitaUseCase = submitCitaUseCase;
        this.getCitasUseCase = getCitasUseCase;
        this.getLotesUseCase = getLotesUseCase;
        this.dataService = dataService;

        // Parámetros de entrada: `nuevaCita` + `lotePrefill` abren el formulario
        // con la OP ya seleccionada (ej: botón "Cita" de Mis Reportes).
        this._initialParams = params || {};

        // Origen al que volver tras guardar/cerrar la cita. Solo se define
        // cuando la cita se abrió desde otra pantalla (ej: Archivo → Mis
        // Reportes); la consulta directa a Citas no lo trae y sigue normal.
        this._returnTo = this._initialParams?.returnTo || null;

        this.container = null;
        this.productoras = this._obtenerProductorasCache();
        this._citas = [];    // cache de citas cargadas
        this._highlightCitaId = '';  // cita recién creada a resaltar
        this._citaRecienCreada = null; // fila devuelta por la EF al crear
    }

    // ── Productoras ──────────────────────────────────────────────

    _obtenerProductorasCache() {
        try {
            const c1 = localStorage.getItem('cache_productoras_catalogo');
            if (c1) { const p = JSON.parse(c1); if (Array.isArray(p) && p.length) return p; }
            const c2 = localStorage.getItem('busint_productoras_cache');
            if (c2) { const p = JSON.parse(c2); if (Array.isArray(p) && p.length) return p; }
        } catch (_) { }
        return [];
    }

    async _cargarProductoras() {
        try {
            const productoras = await this.getLotesUseCase.getProductoras().catch(() => []);
            if (Array.isArray(productoras) && productoras.length) {
                this.productoras = productoras;
                try { localStorage.setItem('cache_productoras_catalogo', JSON.stringify(productoras)); } catch (_) { }
                if (this._nuevaCitaView?.loteSelector?.setProductoras) {
                    this._nuevaCitaView.loteSelector.setProductoras(productoras);
                }
            }
        } catch (_) { }
    }

    // ── Ciclo de vida ─────────────────────────────────────────────

    async mount(viewport) {
        this.container = document.createElement('div');
        this.container.className = 'mod-citas';
        viewport.innerHTML = '';
        viewport.appendChild(this.container);
        this._cargarProductoras();

        // Llegada con datos precargados desde otra pantalla (ej: botón Cita
        // de una tarjeta de Mis Reportes) → abrir directamente Nueva Cita.
        const prefill = this._initialParams?.lotePrefill || this._initialParams?.prefillLote || null;
        if (this._initialParams?.nuevaCita || prefill) {
            this._mostrarNuevaCita(prefill);
            return;
        }

        await this._mostrarLista();
    }

    unmount() {
        this._nuevaCitaView?.unmount();
        this._nuevaCitaView = null;
        this.container = null;
    }

    // ── VISTA: LISTA ──────────────────────────────────────────────

    async _mostrarLista(highlightId = '') {
        this._nuevaCitaView?.unmount();
        this._nuevaCitaView = null;
        if (!this.container) return;

        // ID de la cita recién creada para resaltarla (solo una vez).
        this._highlightCitaId = String(highlightId || '');

        // 1. Renderizar skeleton inmediatamente
        this._renderSkeleton();

        // 2. Cargar citas en background
        await this._cargarCitas();
    }

    _renderSkeleton() {
        if (!this.container) return;
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="citas-btn-back-skeleton" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Citas</h1>
                <button type="button" class="icon-btn" id="citas-btn-nueva-skeleton" aria-label="Nueva cita" title="Nueva cita">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                </button>
            </div>
            <div class="citas-cards-list" id="citas-lista-body">
                ${appLoaderHtml()}
            </div>
        `;

        this.container.querySelector('#citas-btn-back-skeleton')?.addEventListener('click', () => this._volverDesdeLista());
        this.container.querySelector('#citas-btn-nueva-skeleton')?.addEventListener('click', () => this._mostrarNuevaCita());
    }

    async _cargarCitas() {
        if (!this.container) return;

        try {
            const res = await this.getCitasUseCase.execute({});

            // El módulo pudo desmontarse mientras se esperaba la respuesta.
            if (!this.container) return;

            // Parsear respuesta: puede venir como array directo o como { success, data }
            this._citas = [];
            if (Array.isArray(res)) {
                this._citas = res;
            } else if (res && Array.isArray(res.data)) {
                this._citas = res.data;
            } else if (res && res.error) {
                throw new Error(res.error);
            }

            // Si la cita recién creada aún no llega en el listado (caché o
            // réplica), insertarla arriba para poder resaltarla y enviarla.
            if (this._highlightCitaId && this._citaRecienCreada) {
                const yaEsta = this._citas.some(c =>
                    String(c.id_cita || c.id || '') === this._highlightCitaId
                );
                if (!yaEsta) this._citas.unshift(this._citaRecienCreada);
            }

            // Reemplazar skeleton con contenido real
            this._renderListaContent();
        } catch (err) {
            if (!this.container) return;
            console.error('[CitasModule] Error cargando citas:', err?.message || err);
            Toast.warning('No se pudieron cargar las citas: ' + (err?.message || 'Error de conexión'));
            this._renderListaContent();
        }
    }

    _renderListaContent() {
        if (!this.container) return;
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="citas-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Citas</h1>
                <button type="button" class="icon-btn" id="citas-btn-nueva" aria-label="Nueva cita" title="Nueva cita">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                </button>
            </div>
            <div class="citas-lista-body" id="citas-lista-body">
                ${!this._citas.length ? this._emptyStateHtml() : this._listaHtml()}
            </div>
        `;

        this.container.querySelector('#citas-btn-back')?.addEventListener('click', () => this._volverDesdeLista());
        this.container.querySelector('#citas-btn-nueva')?.addEventListener('click', () => this._mostrarNuevaCita());

        if (this._citas.length) {
            this._bindCardActions();
        }

        // Resaltar y llevar a la vista la cita recién creada.
        if (this._highlightCitaId) {
            const hl = this.container.querySelector('.citas-card-highlight');
            if (hl) {
                requestAnimationFrame(() => {
                    try { hl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
                });
            }
            this._highlightCitaId = '';
        }
    }

    _emptyStateHtml() {
        return `
            <div class="citas-empty-state">
                <div class="citas-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8" y1="2" x2="8" y2="6"/>
                        <line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                </div>
                <p class="citas-empty-title">Sin citas registradas</p>
                <p class="citas-empty-desc">Las citas que crees aparecerán aquí.</p>
            </div>
        `;
    }

    _listaHtml() {
        return `
            <div class="citas-cards-list" id="citas-cards-list">
                ${this._citas.map((c, idx) => this._renderCitaCard(c, idx)).join('')}
            </div>
        `;
    }

    _renderCitaCard(c, idx) {
        const idCita = c.id_cita || c.id || '';
        const estado = (c.estado || 'PENDIENTE').toUpperCase();
        const cfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.PENDIENTE;

        const fechaStr = this._formatFecha(c.fecha_cita || c.fechaCita);
        const horaStr = this._formatHora(c.hora_cita || c.horaCita);
        const imgUrl = c.imagen_composite_url || c.imagenCompositeUrl || '';
        const isHighlighted = !!this._highlightCitaId && String(idCita) === this._highlightCitaId;

        return `
            <div class="citas-card ar-card-clickable${isHighlighted ? ' citas-card-highlight' : ''}" data-idx="${idx}" data-id="${idCita}" role="button" tabindex="0">
                <div class="citas-card-top">
                    <span class="citas-tipo-badge" style="background:${cfg.bg};color:${cfg.color};">${cfg.label}</span>
                    <span class="citas-card-fecha">${fechaStr}${horaStr ? ` · ${horaStr}` : ''}</span>
                </div>
                <div class="citas-card-body">
                    <p class="citas-card-lote">OP: <strong>${c.op || c.lote || '—'}</strong></p>
                    <p class="citas-card-ref">Ref: ${c.referencia || '—'}</p>
                    <p class="citas-card-planta">Planta: <strong>${c.planta || '—'}</strong></p>
                    ${c.genero ? `<p class="citas-card-genero">Género: <strong>${c.genero}</strong></p>` : ''}
                </div>
                <div class="citas-card-footer">
                    <div class="citas-card-actions-left">
                        <button class="citas-card-btn citas-card-btn-ver" data-idx="${idx}" data-id="${idCita}" title="Ver cita">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                <circle cx="12" cy="12" r="3"/>
                            </svg>
                            <span>Ver</span>
                        </button>
                    </div>
                    <button class="citas-card-btn citas-card-btn-editar" data-idx="${idx}" data-id="${idCita}" title="Editar cita">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                        <span>Editar</span>
                    </button>
                    <button class="citas-card-btn citas-card-btn-enviar" data-idx="${idx}" data-id="${idCita}" title="Compartir">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                        </svg>
                        <span>Enviar</span>
                    </button>
                </div>
                <div class="ar-card-overlay" id="citas-overlay-${idx}" style="display:none;">
                    <div class="ar-spinner"></div>
                </div>
            </div>
        `;
    }

    _bindCardActions() {
        const listEl = this.container?.querySelector('#citas-cards-list');
        if (!listEl) return;

        // FAB
        listEl.parentElement?.querySelector('#citas-fab-nueva')?.addEventListener('click', () => this._mostrarNuevaCita());

        // Ver
        listEl.querySelectorAll('.citas-card-btn-ver').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                this._verCita(idx, btn.closest('.citas-card'));
            });
        });

        // Editar
        listEl.querySelectorAll('.citas-card-btn-editar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                this._editarCita(idx, btn.closest('.citas-card'));
            });
        });

        // Enviar
        listEl.querySelectorAll('.citas-card-btn-enviar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                this._enviarCita(idx, btn.closest('.citas-card'));
            });
        });

        // Click en card → Ver
        listEl.querySelectorAll('.citas-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('.citas-card-btn-ver') || e.target.closest('.citas-card-btn-editar') || e.target.closest('.citas-card-btn-enviar')) return;
                const idx = parseInt(card.dataset.idx);
                this._verCita(idx, card);
            });
        });
    }

    // ── Acciones de tarjetas ──────────────────────────────────────

    _verCita(idx, cardEl) {
        const c = this._citas[idx];
        if (!c) return;

        const overlay = cardEl?.querySelector(`#citas-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            this._abrirModalVer(c);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    _abrirModalVer(c) {
        const imgUrl = c.imagen_composite_url || c.imagenCompositeUrl || '';
        const fechaStr = this._formatFecha(c.fecha_cita || c.fechaCita);
        const horaStr = this._formatHora(c.hora_cita || c.horaCita);
        const estado = (c.estado || 'PENDIENTE').toUpperCase();
        const cfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.PENDIENTE;
        const urlPedido = c.url_pedido || c.urlPedido || '';

        // Parsear extensiones para la tabla
        let exts = [];
        try {
            exts = typeof c.extensiones === 'string' ? JSON.parse(c.extensiones) : (c.extensiones || []);
        } catch (_) { }

        let curvaHtml = '';
        if (Array.isArray(exts) && exts.length) {
            const tallasSet = new Set();
            exts.forEach(e => tallasSet.add(e.talla));
            const tallas = Array.from(tallasSet);
            const colorMap = new Map();
            exts.forEach(e => {
                const color = (e.color || 'ÚNICO').trim();
                if (!colorMap.has(color)) colorMap.set(color, {});
                colorMap.get(color)[e.talla] = (colorMap.get(color)[e.talla] || 0) + e.cantidad;
            });

            curvaHtml = `
                <div class="citas-modal-curva">
                    <div class="citas-modal-curva-title">Curva de producción</div>
                    <div class="citas-modal-curva-scroll">
                        <table class="citas-modal-curva-table">
                            <thead><tr>
                                <th>Color</th>
                                ${tallas.map(t => `<th>${t}</th>`).join('')}
                                <th>Total</th>
                            </tr></thead>
                            <tbody>
                                ${Array.from(colorMap.entries()).map(([color, cants]) => {
                const total = Object.values(cants).reduce((s, v) => s + v, 0);
                return `<tr><td>${color}</td>${tallas.map(t => `<td>${cants[t] || '—'}</td>`).join('')}<td><strong>${total}</strong></td></tr>`;
            }).join('')}
                                <tr class="citas-modal-curva-total">
                                    <td>TOTAL</td>
                                    ${tallas.map(t => `<td>${Array.from(colorMap.values()).reduce((s, c) => s + (c[t] || 0), 0)}</td>`).join('')}
                                    <td><strong>${exts.reduce((s, e) => s + (e.cantidad || 0), 0)}</strong></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        const backdrop = document.createElement('div');
        backdrop.id = 'citas-modal-ver';
        backdrop.className = 'citas-modal-backdrop';
        backdrop.innerHTML = `
            <div class="citas-modal-sheet">
                <div class="citas-modal-handle"></div>
                <div class="citas-modal-header">
                    <h3>Cita ${c.id_cita || c.id || ''}</h3>
                    <button type="button" class="citas-modal-close" id="citas-modal-close-btn">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>
                <div class="citas-modal-body">
                    ${imgUrl ? `<img src="${imgUrl}" class="citas-modal-img" alt="Imagen de la cita" />` : `
                        <div class="citas-modal-img-placeholder">
                            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">
                                <rect x="3" y="3" width="18" height="18" rx="4"/>
                                <circle cx="8.5" cy="8.5" r="1.5"/>
                                <polyline points="21 15 16 10 5 21"/>
                            </svg>
                        </div>
                    `}
                    <div class="citas-modal-badge-row">
                        <span class="citas-tipo-badge" style="background:${cfg.bg};color:${cfg.color};">${cfg.label}</span>
                        <span class="citas-modal-fecha">${fechaStr}${horaStr ? ` · ${horaStr}` : ''}</span>
                    </div>
                    <div class="citas-modal-data">
                        <p><strong>OP / Lote:</strong> ${c.op || c.lote || '—'}</p>
                        <p><strong>Referencia:</strong> ${c.referencia || '—'}</p>
                        <p><strong>Planta:</strong> ${c.planta || '—'}</p>
                        ${c.proceso ? `<p><strong>Proceso:</strong> ${c.proceso}</p>` : ''}
                        ${c.genero ? `<p><strong>Género:</strong> ${c.genero}</p>` : ''}
                        ${c.cantidad_total ? `<p><strong>Cantidad:</strong> ${Number(c.cantidad_total).toLocaleString()} uds</p>` : ''}
                        ${(c.cuento || c.modulo || c.linea) ? `<p><strong>Cuento:</strong> ${c.cuento || c.modulo || c.linea}</p>` : ''}
                        ${c.nombre_productora ? `<p><strong>Productora:</strong> ${c.nombre_productora}</p>` : ''}
                    </div>
                    ${curvaHtml}
                    <div class="citas-modal-actions">
                        <button type="button" class="citas-modal-btn citas-modal-btn-enviar" id="citas-modal-enviar">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                            Enviar
                        </button>
                        ${urlPedido ? `<a href="${urlPedido}" target="_blank" rel="noopener" class="citas-modal-btn citas-modal-btn-link">Ver pedido →</a>` : ''}
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => backdrop.remove(), 280);
        };

        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
        backdrop.querySelector('#citas-modal-close-btn')?.addEventListener('click', close);
        backdrop.querySelector('.citas-modal-handle')?.addEventListener('click', close);

        // Enviar desde el modal
        backdrop.querySelector('#citas-modal-enviar')?.addEventListener('click', () => {
            close();
            this._enviarCita(this._citas.indexOf(c), null);
        });
    }

    async _enviarCita(idx, cardEl) {
        const c = this._citas[idx];
        if (!c) return;

        const targetCard = cardEl || this.container?.querySelector(`.citas-card[data-idx="${idx}"]`);
        const overlay = targetCard?.querySelector(`#citas-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        if (targetCard) targetCard.style.pointerEvents = 'none';

        try {
            Toast.info('Preparando cita e imagen...');
            const msg = this._buildMensajeCita(c);
            const op = c.op || c.lote || 'SN';
            const titulo = `Cita_OP${op}`;

            // Obtener el blob de la imagen (de Supabase o generada en Canvas)
            const blob = await this._obtenerBlobCita(c);

            if (blob) {
                const result = await compartirImagenCita(blob, titulo, msg);
                if (result.shared) {
                    Toast.success('¡Cita e imagen compartidas exitosamente!');
                } else if (result.downloaded) {
                    Toast.success(`Imagen descargada y mensaje preparado para WhatsApp.`);
                }
            } else {
                console.warn('[CitasModule] No se pudo obtener la imagen composite, enviando texto...');
                const { metodo } = await compartirWhatsApp('', msg);
                Toast.info(metodo === 'share' ? 'Elige WhatsApp para enviar la cita' : 'Mensaje preparado para WhatsApp');
            }
        } catch (err) {
            if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
                console.error('[CitasModule._enviarCita]', err);
                Toast.error('No se pudo enviar la cita: ' + (err?.message || 'Error'));
            }
        } finally {
            if (overlay) overlay.style.display = 'none';
            if (targetCard) targetCard.style.pointerEvents = '';
        }
    }

    async _obtenerBlobCita(c) {
        if (!c) return null;
        if (c._blob instanceof Blob) return c._blob;

        const imgUrl = c.imagen_composite_url || c.imagenCompositeUrl;
        if (!imgUrl) {
            console.warn('[CitasModule] La cita no tiene imagen_composite_url.');
            return null;
        }

        // 1. Data URI directo
        if (typeof imgUrl === 'string' && imgUrl.startsWith('data:')) {
            try {
                const res = await fetch(imgUrl);
                const b = await res.blob();
                if (b && b.size > 0) { c._blob = b; return b; }
            } catch (_) { }
        }

        // 2. Fetch directo del navegador (si CORS está habilitado)
        try {
            const res = await fetch(imgUrl);
            if (res.ok) {
                const b = await res.blob();
                if (b && b.size > 0) {
                    c._blob = b;
                    return b;
                }
            }
        } catch (_) { }

        // 3. Descarga garantizada vía backend (sin bloqueos CORS del navegador)
        try {
            if (typeof this.dataService?.proxyImagen === 'function') {
                const res = await this.dataService.proxyImagen(imgUrl);
                if (res?.base64) {
                    const byteChars = atob(res.base64);
                    const byteNumbers = new Uint8Array(byteChars.length);
                    for (let i = 0; i < byteChars.length; i++) {
                        byteNumbers[i] = byteChars.charCodeAt(i);
                    }
                    const b = new Blob([byteNumbers], { type: res.contentType || 'image/jpeg' });
                    if (b && b.size > 0) {
                        c._blob = b;
                        return b;
                    }
                }
            }
        } catch (proxyErr) {
            console.error('[CitasModule] Error al obtener imagen composite vía proxy:', proxyErr);
        }

        return null;
    }

    _buildMensajeCita(c) {
        const op = c.op || c.lote || '—';
        const referencia = c.referencia || '—';
        const cantidad = Number(c.cantidad_total || c.cantidad || 0);
        const cuento = c.cuento || c.modulo || c.linea || '';
        const taller = c.planta || c.nombre_productora || '—';
        const fechaCita = c.fecha_cita || c.fechaCita || '';
        const horaCita = c.hora_cita || c.horaCita || '';
        const urlPedido = c.url_pedido || c.urlPedido || '';

        let fechaStr = fechaCita;
        if (fechaCita) {
            try {
                const [y, m, d] = fechaCita.split('-').map(Number);
                const dt = new Date(y, m - 1, d);
                const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
                const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
                fechaStr = `${dias[dt.getDay()]}, ${d} de ${meses[m - 1]} de ${y}`;
            } catch (_) { }
        }
        let horaStr = horaCita;
        if (horaCita) {
            try {
                const [h, min] = horaCita.split(':').map(Number);
                horaStr = `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
            } catch (_) { }
        }

        let msg = `*${taller.toUpperCase()}*\n\n`;
        msg += `*Orden:* ${op}\n`;
        msg += `*Referencia:* ${referencia}\n`;
        if (cantidad > 0) msg += `*Cantidad:* ${cantidad.toLocaleString()}\n`;
        if (cuento && cuento !== '—' && cuento !== '-') msg += `*Línea:* ${cuento}\n`;
        msg += '\n';
        msg += `*Fecha de cita:* ${fechaStr}\n`;
        msg += `*Hora:* ${horaStr}\n`;
        if (urlPedido) msg += `\n*Realizar pedido:* ${urlPedido}\n`;
        return msg;
    }

    _editarCita(idx, cardEl) {
        const c = this._citas[idx];
        if (!c) { Toast.warning('No se encontró la cita.'); return; }
        // Por ahora abrir el formulario de nueva cita con datos precargados
        // (el modo edición se puede implementar después)
        Toast.info('Modo edición próximamente.');
    }

    // ── VISTA: NUEVA CITA ─────────────────────────────────────────

    /**
     * Cierra la vista de cita volviendo al origen (si la cita se abrió desde
     * otra pantalla) o a la lista de citas (navegación normal).
     */
    _volverAlOrigen() {
        if (this._returnTo?.route) {
            this._irAOrigen();
            return;
        }
        this._mostrarLista();
    }

    /** Botón atrás de la lista: al origen (ej: Mis Reportes) o a Apps. */
    _volverDesdeLista() {
        if (this._returnTo?.route) {
            this._irAOrigen();
            return;
        }
        this.router.navigate('apps');
    }

    /** Navega a la pantalla que abrió la cita (ej: Mis Reportes). */
    _irAOrigen() {
        const destino = this._returnTo;
        if (!destino?.route) return;
        // Si el usuario ya salió de Citas, no arrastrarlo a otra pantalla.
        if (!this.container) return;
        this._returnTo = null;
        this.router.navigate(destino.route, { params: destino.params || {} });
    }

    _mostrarNuevaCita(prefillLote = null) {
        if (!this.container) return;
        this.container.innerHTML = '';

        const currentUser = Store.getState().currentUser;
        let selectedProductora = '';

        this._nuevaCitaView = new NuevaCitaView({
            container: this.container,
            submitUseCase: this.submitCitaUseCase,
            dataService: this.dataService,
            currentUser,
            productoras: this.productoras,
            initialLote: prefillLote,
            onBack: () => this._volverAlOrigen(),
            onSuccess: (res) => {
                // Siempre volver a la lista de Citas y resaltar la cita creada
                // (allí se puede enviar). Si la cita se abrió desde Mis
                // Reportes, `_returnTo` se conserva para que el botón atrás de
                // la lista regrese a esa pantalla.
                const idNueva = res?.id_cita || res?.id
                    || res?.data?.id_cita || res?.data?.id || '';
                this._citaRecienCreada = res?.data && (res.data.id_cita || res.data.id)
                    ? res.data
                    : null;
                setTimeout(() => {
                    if (!this.container) return;
                    this._mostrarLista(idNueva);
                }, 600);
            },
            onSearchLotes: async ({ query, productora, searchConfig }) => {
                if (typeof this.getLotesUseCase?.execute !== 'function') return [];
                try {
                    return await this.getLotesUseCase.execute({
                        query,
                        productora: productora || selectedProductora,
                        limit: 30,
                        searchConfig
                    });
                } catch (_) { return []; }
            },
            onFetchExtensiones: async ({ op, idProductora }) => {
                try {
                    let pid = String(idProductora || selectedProductora || currentUser?.idProductora || '').trim();
                    if (isNaN(Number(pid)) && pid && this.productoras.length) {
                        const found = this.productoras.find(p =>
                            String(p.productora || '').toUpperCase() === pid.toUpperCase() ||
                            String(p.nombre_corto || '').toUpperCase() === pid.toUpperCase()
                        );
                        if (found) pid = String(found.id_productora ?? found.id ?? found.nit ?? pid);
                    }
                    const opNum = Number(op) || 0;
                    if (!opNum || !pid || isNaN(Number(pid))) return [];
                    return await this.dataService.getCurvaOP({ op: opNum, idProductora: pid });
                } catch (_) { return []; }
            }
        });
    }

    // ── Helpers ───────────────────────────────────────────────────

    _formatFecha(raw) {
        if (!raw) return '—';
        try {
            const [y, m, d] = String(raw).split('-').map(Number);
            const dt = new Date(y, m - 1, d);
            return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
        } catch (_) { return String(raw); }
    }

    _formatHora(raw) {
        if (!raw) return '';
        try {
            const [h, min] = String(raw).split(':').map(Number);
            return `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
        } catch (_) { return String(raw); }
    }
}
