/**
 * ResolucionCard.js
 * Tarjeta de Novedad — Rediseño Premium UI/UX de Nivel Ejecutivo
 * Máxima jerarquía visual, datos ordenados, carrusel moderno y barra de acciones pulida.
 */

export class ResolucionCard {
    constructor({
        novedad,
        currentUser,
        unreadCount = 0,
        masterRecord = null,
        onStatusChange = null,
        onOpenChat = null,
        onSyncMaster = null,
        onPreviewImage = null,
        onPrint = null,
        onViewReport = null,
        onShare = null,
        onArchiveChat = null,
        onEdit = null
    }) {
        this.novedad = novedad;
        this.currentUser = currentUser;
        this.unreadCount = unreadCount;
        this.masterRecord = masterRecord;
        this.onStatusChange = onStatusChange;
        this.onOpenChat = onOpenChat;
        this.onSyncMaster = onSyncMaster;
        this.onPreviewImage = onPreviewImage;
        this.onPrint = onPrint;
        this.onViewReport = onViewReport || onPrint;
        this.onShare = onShare;
        this.onArchiveChat = onArchiveChat;
        this.onEdit = onEdit;
        this._carouselIndex = 0;
        this._showCarousel = false;
    }

    _escape(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    render() {
        const n = this.novedad;
        const totalDias = n.getDiasHabilesSLA();
        const missingData = n.checkMissingMasterData(this.masterRecord);
        const isArchived = Boolean(n.chat && String(n.chat).trim().length > 5);

        // Construir lista de imágenes
        const imgs = (n.imagenes && n.imagenes.length > 0)
            ? n.imagenes
            : (n.imagen ? [n.imagen] : []);

        const hasImages = imgs.length > 0;
        const estadoKey = String(n.estado || 'PENDIENTE').toLowerCase();

        const el = document.createElement('div');
        el.className = `res-card status-${estadoKey}`;
        el.dataset.idNovedad = n.idNovedad;

        const detalleHtml = this._renderBreakdown(n);
        const slaClass = totalDias <= 2 ? 'is-ontime' : (totalDias <= 4 ? 'is-warning' : 'is-overdue');
        const slaLabel = totalDias <= 2 ? 'A tiempo' : (totalDias <= 4 ? 'Atención' : 'Vencido');
        const fechaFmt = this._fmtFecha(n.fecha);

        el.innerHTML = `
            <!-- ── Encabezado Superior ── -->
            <div class="rc-head">
                <div class="rc-head-left">
                    <button type="button" class="rc-id" title="Ver plantilla / detalle">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14 2 14 8 20 8"></polyline>
                        </svg>
                        <span>${this._escape(n.idNovedad || 'NOV-#')}</span>
                    </button>

                    ${n.area ? `<span class="rc-pill rc-pill-area" title="Área">${this._escape(n.area)}</span>` : ''}
                    ${n.tipoNovedad ? `<span class="rc-pill rc-pill-tipo" title="Tipo de Novedad">${this._escape(n.tipoNovedad)}</span>` : ''}
                </div>

                <div class="rc-head-right">
                    ${fechaFmt ? `
                        <div class="rc-date-badge" title="Fecha de reporte">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"/>
                                <polyline points="12 6 12 12 16 14"/>
                            </svg>
                            <span>${this._escape(fechaFmt)}</span>
                        </div>
                    ` : ''}

                    ${hasImages ? `
                        <button type="button" class="rc-btn-img-toggle" id="img-toggle-${n.idNovedad}" title="Ver evidencia fotográfica (${imgs.length})">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                                <circle cx="12" cy="13" r="4"/>
                            </svg>
                            <span class="rc-img-count">${imgs.length}</span>
                        </button>
                    ` : ''}
                </div>
            </div>

            <!-- ── Carrusel de Evidencia Fotográfica ── -->
            ${hasImages ? `
            <div class="rc-carousel" id="carousel-${n.idNovedad}" style="display:none;">
                <div class="rc-carousel-track" id="track-${n.idNovedad}">
                    ${imgs.map((url, i) => `
                        <img class="rc-carousel-img ${i === 0 ? 'active' : ''}"
                             src="${this._escape(url)}" alt="Evidencia ${i + 1}"
                             data-index="${i}" data-url="${this._escape(url)}" />
                    `).join('')}
                </div>
                ${imgs.length > 1 ? `
                <div class="rc-carousel-nav">
                    <button type="button" class="rc-carousel-btn rc-prev" id="prev-${n.idNovedad}" aria-label="Anterior">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                            <polyline points="15 18 9 12 15 6"/>
                        </svg>
                    </button>
                    <span class="rc-carousel-dots" id="dots-${n.idNovedad}">
                        ${imgs.map((_, i) => `<span class="rc-dot-nav ${i === 0 ? 'active' : ''}" data-i="${i}"></span>`).join('')}
                    </span>
                    <button type="button" class="rc-carousel-btn rc-next" id="next-${n.idNovedad}" aria-label="Siguiente">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
                            <polyline points="9 18 15 12 9 6"/>
                        </svg>
                    </button>
                </div>
                ` : ''}
            </div>
            ` : ''}

            <!-- ── Cuerpo Principal de la Tarjeta ── -->
            <div class="rc-body">
                <!-- Hero Principal: OP / Lote y Cantidad -->
                <div class="rc-hero">
                    <div class="rc-hero-info">
                        <div class="rc-hero-top">
                            <span class="rc-hero-tag">${n.op ? 'OP' : 'LOTE'}</span>
                            <h3 class="rc-hero-title">${this._escape(n.op || n.lote || '—')}</h3>
                            ${n.referencia ? `
                                <span class="rc-hero-ref">
                                    <span class="rc-ref-lbl">Ref.</span>
                                    <span class="rc-ref-val">${this._escape(n.referencia)}</span>
                                </span>
                            ` : ''}
                        </div>

                        ${(n.prenda || n.genero || n.proceso) ? `
                            <div class="rc-meta-tags">
                                ${n.prenda ? `
                                    <span class="rc-meta-tag rc-tag-prenda" title="Prenda">
                                        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.38 3.46L16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>
                                        ${this._escape(n.prenda)}
                                    </span>
                                ` : ''}
                                ${n.genero ? `<span class="rc-meta-tag">${this._escape(n.genero)}</span>` : ''}
                                ${n.proceso ? `<span class="rc-meta-tag rc-tag-proceso">${this._escape(n.proceso)}</span>` : ''}
                            </div>
                        ` : ''}
                    </div>

                    ${n.cantidadSolicitada > 0 ? `
                        <div class="rc-qty-badge" title="Cantidad solicitada">
                            <span class="rc-qty-value">${n.cantidadSolicitada}</span>
                            <span class="rc-qty-unit">und</span>
                        </div>
                    ` : ''}
                </div>

                <!-- Descripción del Problema / Novedad -->
                ${n.descripcion ? `
                    <div class="rc-desc-box">
                        <p class="rc-desc">${this._escape(n.descripcion)}</p>
                    </div>
                ` : ''}

                <!-- Desglose de ítems afectados (tallas/colores) -->
                ${detalleHtml}

                <!-- Pastilla de Cobro -->
                ${n.cobro ? `
                    <div class="rc-cobro-card" title="Tipo de Cobro: ${this._escape(n.cobro)}">
                        <div class="rc-cobro-icon">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"/>
                                <line x1="12" y1="8" x2="12" y2="16"/>
                                <path d="M16 10a4 4 0 0 0-8 0c0 4 8 2 8 6a4 4 0 0 1-8 0"/>
                            </svg>
                        </div>
                        <div class="rc-cobro-content">
                            <span class="rc-cobro-label">Cobro asignado</span>
                            <span class="rc-cobro-value">${this._escape(n.cobro.replace(/_/g, ' '))}</span>
                        </div>
                    </div>
                ` : ''}

                <!-- Dictamen / Resolución técnica -->
                ${n.comentarios ? `
                    <div class="rc-resolucion-box">
                        <div class="rc-res-head">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                <polyline points="14 2 14 8 20 8"></polyline>
                                <line x1="16" y1="13" x2="8" y2="13"></line>
                                <line x1="16" y1="17" x2="8" y2="17"></line>
                            </svg>
                            <span>Resolución</span>
                        </div>
                        <p class="rc-res-text">${this._escape(n.comentarios)}</p>
                    </div>
                ` : ''}

                <!-- Alerta de Sincronización Master -->
                ${missingData ? `
                    <div class="rc-alert-missing">
                        <div class="rc-alert-left">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                                <line x1="12" y1="9" x2="12" y2="13"/>
                                <line x1="12" y1="17" x2="12.01" y2="17"/>
                            </svg>
                            <span>Faltan datos técnicos de Master</span>
                        </div>
                        <button type="button" class="btn-sync-trigger rc-sync-btn">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="1 4 1 10 7 10"/><polyline points="23 20 23 14 17 14"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg>
                            Sincronizar
                        </button>
                    </div>
                ` : ''}
            </div>

            <!-- ── Barra Inferior / Footer ── -->
            <div class="rc-footer">
                <div class="rc-footer-meta">
                    <div class="rc-planta" title="Taller o planta asignada">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                            <circle cx="12" cy="10" r="3"/>
                        </svg>
                        <span>${this._escape(n.planta || 'Planta no especificada')}</span>
                    </div>

                    ${totalDias > 0 ? `
                        <div class="rc-sla-pill ${slaClass}" title="Tiempo de resolución: ${totalDias} días hábiles (${slaLabel})">
                            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2">
                                <circle cx="12" cy="12" r="10"/>
                                <polyline points="12 6 12 12 16 14"/>
                            </svg>
                            <span>${totalDias}d · ${slaLabel}</span>
                        </div>
                    ` : ''}
                </div>

                <div class="rc-footer-actions">
                    <!-- Selector de Estado Estilizado -->
                    <div class="rc-select-wrap status-wrap-${estadoKey}">
                        <select class="rc-select-state" id="select-state-${n.idNovedad}" title="Cambiar estado de la novedad">
                            ${n.estado === 'PENDIENTE' ? '<option value="PENDIENTE" selected>Pendiente</option>' : ''}
                            <option value="ELABORACION" ${n.estado === 'ELABORACION' ? 'selected' : ''}>Elaboración</option>
                            <option value="FINALIZADO" ${n.estado === 'FINALIZADO' ? 'selected' : ''}>Finalizado</option>
                        </select>
                        <svg class="rc-select-chevron" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5">
                            <polyline points="6 9 12 15 18 9"/>
                        </svg>
                    </div>

                    <!-- Grupo de Acciones Secundarias -->
                    <div class="rc-actions-group">
                        ${n.estado === 'ELABORACION' ? `
                            <!-- Ver Plantilla -->
                            <button type="button" class="rc-btn-action rc-btn-view" id="btn-view-${n.idNovedad}" title="Ver e imprimir reporte de novedad">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                    <polyline points="14 2 14 8 20 8"></polyline>
                                    <line x1="16" y1="13" x2="8" y2="13"></line>
                                    <line x1="16" y1="17" x2="8" y2="17"></line>
                                </svg>
                            </button>

                            <!-- Compartir Novedad -->
                            <button type="button" class="rc-btn-action rc-btn-share" id="btn-share-${n.idNovedad}" title="Compartir novedad por WhatsApp o PDF">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="18" cy="5" r="3"></circle>
                                    <circle cx="6" cy="12" r="3"></circle>
                                    <circle cx="18" cy="19" r="3"></circle>
                                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
                                </svg>
                            </button>
                        ` : ''}

                        <!-- Editar Novedad -->
                        <button type="button" class="rc-btn-action rc-btn-edit" id="btn-edit-${n.idNovedad}" title="Editar novedad">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                            </svg>
                        </button>

                        <!-- Botón Chat con contador de no leídos -->
                        <button type="button" class="rc-btn-action rc-btn-chat ${this.unreadCount > 0 ? 'has-unread' : ''}" id="btn-chat-${n.idNovedad}" title="${isArchived ? 'Ver chat archivado' : 'Abrir chat de resolución'}">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                            </svg>
                            ${this.unreadCount > 0 ? `<span class="rc-badge">${this.unreadCount > 9 ? '9+' : this.unreadCount}</span>` : ''}
                        </button>

                        <!-- Botón Archivar Chat (visible en finalizado si no está archivado) -->
                        ${(n.estado === 'FINALIZADO' && !isArchived) ? `
                            <button type="button" class="rc-btn-action rc-btn-archive" id="btn-archive-${n.idNovedad}" title="Archivar chat de esta novedad finalizada">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="21 8 21 21 3 21 3 8"></polyline>
                                    <rect x="1" y="3" width="22" height="5"></rect>
                                    <line x1="10" y1="12" x2="14" y2="12"></line>
                                </svg>
                            </button>
                        ` : ''}

                        ${isArchived ? `
                            <span class="rc-pill rc-pill-archived" title="Chat archivado en historial">
                                <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.2">
                                    <polyline points="21 8 21 21 3 21 3 8"></polyline>
                                    <rect x="1" y="3" width="22" height="5"></rect>
                                </svg>
                                Archivado
                            </span>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;

        this._bindEvents(el, imgs, missingData);
        return el;
    }

    /* ── Breakdown JSONB ── */
    _renderBreakdown(n) {
        const d = n.tipoDetalle;
        if (!d) return '';

        const items = Array.isArray(d) ? d : (Array.isArray(d.items) ? d.items : null);
        if (!items || !items.length) {
            if (d.tipo_solicitud === 'LOTE_COMPLETO') {
                return `
                    <div class="rc-breakdown">
                        <div class="rc-breakdown-head">
                            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>
                            <span>Solicitud</span>
                        </div>
                        <div class="rc-breakdown-row">
                            <span class="rc-bd-item">Lote completo</span>
                            <span class="rc-bd-qty">${this._escape(String(d.cantidad_total || n.cantidad || ''))} und</span>
                        </div>
                    </div>`;
            }
            return '';
        }

        return `
            <div class="rc-breakdown">
                <div class="rc-breakdown-head">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>
                    <span>Ítems afectados (${items.length})</span>
                </div>
                <div class="rc-breakdown-list">
                    ${items.map(it => `
                        <div class="rc-breakdown-row">
                            <span class="rc-bd-item">${this._escape(String(it.tipo || it.talla || ''))}${it.color ? ` <span class="rc-bd-color">· ${this._escape(String(it.color))}</span>` : ''}</span>
                            <span class="rc-bd-qty">${this._escape(String(it.cantidad || 1))} und</span>
                        </div>
                    `).join('')}
                </div>
            </div>`;
    }

    /* ── Formato de fecha corto ── */
    _fmtFecha(raw) {
        if (!raw) return '';
        try {
            const d = new Date(raw);
            if (isNaN(d.getTime())) return '';
            const pad = n => String(n).padStart(2, '0');
            return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        } catch (_) { return ''; }
    }

    /* ── Eventos ── */
    _bindEvents(el, imgs, missingData) {
        const n = this.novedad;

        // Toggle carrusel
        const toggleBtn = el.querySelector(`#img-toggle-${n.idNovedad}`);
        const carousel = el.querySelector(`#carousel-${n.idNovedad}`);
        if (toggleBtn && carousel) {
            toggleBtn.addEventListener('click', () => {
                this._showCarousel = !this._showCarousel;
                carousel.style.display = this._showCarousel ? 'block' : 'none';
                toggleBtn.classList.toggle('active', this._showCarousel);
            });
        }

        // Navegación carrusel
        if (imgs.length > 1) {
            const prev = el.querySelector(`#prev-${n.idNovedad}`);
            const next = el.querySelector(`#next-${n.idNovedad}`);
            const dotsEl = el.querySelector(`#dots-${n.idNovedad}`);
            const allImgs = el.querySelectorAll(`#track-${n.idNovedad} .rc-carousel-img`);
            const allDots = dotsEl ? dotsEl.querySelectorAll('.rc-dot-nav') : [];

            const goTo = (idx) => {
                this._carouselIndex = (idx + imgs.length) % imgs.length;
                allImgs.forEach((img, i) => img.classList.toggle('active', i === this._carouselIndex));
                allDots.forEach((dot, i) => dot.classList.toggle('active', i === this._carouselIndex));
            };

            prev?.addEventListener('click', () => goTo(this._carouselIndex - 1));
            next?.addEventListener('click', () => goTo(this._carouselIndex + 1));
            allDots.forEach(dot => dot.addEventListener('click', () => goTo(Number(dot.dataset.i))));
        }

        // Click en imagen -> lightbox
        el.querySelectorAll('.rc-carousel-img').forEach(img => {
            img.addEventListener('click', () => {
                if (typeof this.onPreviewImage === 'function') this.onPreviewImage(img.dataset.url);
            });
        });

        // Cambio de estado
        const select = el.querySelector(`#select-state-${n.idNovedad}`);
        select?.addEventListener('change', (e) => {
            if (typeof this.onStatusChange === 'function') {
                this.onStatusChange(n, e.target.value, e.target);
            }
        });

        // Ver plantilla
        el.querySelector(`#btn-view-${n.idNovedad}`)?.addEventListener('click', () => {
            if (typeof this.onViewReport === 'function') this.onViewReport(n);
        });

        el.querySelector('.rc-id')?.addEventListener('click', () => {
            if (n.estado === 'ELABORACION' && typeof this.onViewReport === 'function') {
                this.onViewReport(n);
            }
        });

        // Compartir
        el.querySelector(`#btn-share-${n.idNovedad}`)?.addEventListener('click', () => {
            if (typeof this.onShare === 'function') this.onShare(n);
        });

        // Archivar chat
        el.querySelector(`#btn-archive-${n.idNovedad}`)?.addEventListener('click', () => {
            if (typeof this.onArchiveChat === 'function') this.onArchiveChat(n);
        });

        // Chat
        el.querySelector(`#btn-chat-${n.idNovedad}`)?.addEventListener('click', () => {
            if (typeof this.onOpenChat === 'function') this.onOpenChat(n);
        });

        // Editar
        el.querySelector(`#btn-edit-${n.idNovedad}`)?.addEventListener('click', () => {
            if (typeof this.onEdit === 'function') this.onEdit(n);
        });

        // Sync master
        el.querySelector('.btn-sync-trigger')?.addEventListener('click', () => {
            if (typeof this.onSyncMaster === 'function') this.onSyncMaster(n, missingData);
        });
    }
}
