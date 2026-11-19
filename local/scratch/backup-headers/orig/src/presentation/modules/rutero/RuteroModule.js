/**
 * RuteroModule — Agenda de visitas de calidad a talleres.
 *
 * Pantalla principal: agenda del día con tabs.
 * "Nueva visita" → sub-vista interna (patrón Liquidación):
 *   1. Buscar taller con LoteSelectorCard (planta)
 *   2. OPs del taller aparecen como píldoras seleccionables
 *   3. Al seleccionar píldora → asignar tipo de visita inline
 *   4. Fecha al final → Guardar
 */

import { Store }            from '../../state/Store.js';
import { Toast }            from '../../components/Toast.js';
import { appLoaderHtml }    from '../../components/AppLoader.js';
import {
    generarMensajeProgramacionRutero,
    compartirProgramacionRutero
} from './utils/generarMensajeRutero.js';

/* ── Constantes ─────────────────────────────────────────────── */

const TIPO_OPTS = [
    { value: 'AUDITORIA',     label: 'Auditoría'       },
    { value: 'RONDA',         label: 'Ronda'            },
    { value: 'CONTRAMUESTRA', label: 'Contramuestra'    },
    { value: 'SEGUIMIENTO',   label: 'Seguimiento'      },
    { value: 'APROBACION',    label: 'Aprobación'       },
];

const TIPO_LABEL = Object.fromEntries(TIPO_OPTS.map(o => [o.value, o.label]));

const TIPO_CLASS = {
    AUDITORIA:     'tipo-auditoria',
    RONDA:         'tipo-ronda',
    CONTRAMUESTRA: 'tipo-contramuestra',
    SEGUIMIENTO:   'tipo-seguimiento',
    APROBACION:    'tipo-aprobacion',
};

/* ── Helpers ────────────────────────────────────────────────── */

function toISO(date) {
    return date.toISOString().split('T')[0];
}

function hoyBogota() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Bogota',
        year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
}

function formatTabLabel(iso) {
    const hoy    = hoyBogota();
    const manana = toISO(new Date(new Date(hoy + 'T00:00:00').getTime() + 86400000));
    if (iso === hoy)    return 'Hoy';
    if (iso === manana) return 'Mañana';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-CO', {
        weekday: 'short', day: 'numeric', month: 'short'
    });
}

function cumplimientoStyle(pct) {
    if (pct === 100) return { color: '#16a34a', bg: '#dcfce7', label: '100%' };
    if (pct >= 50)   return { color: '#d97706', bg: '#fef3c7', label: `${pct}%` };
    if (pct > 0)     return { color: '#ea580c', bg: '#ffedd5', label: `${pct}%` };
    return             { color: '#94a3b8', bg: '#f1f5f9', label: '0%' };
}

/* ── Módulo ─────────────────────────────────────────────────── */

export class RuteroModule {
    constructor({ router, getAgendaUseCase, insertVisitaUseCase, getLotesUseCase, dataService }) {
        this.router              = router;
        this.getAgendaUseCase    = getAgendaUseCase;
        this.insertVisitaUseCase = insertVisitaUseCase;
        this.getLotesUseCase     = getLotesUseCase;
        this.dataService         = dataService;
        this._ruteroService      = getAgendaUseCase?.ruteroService;

        this.container        = null;
        this._vista           = 'agenda';   // 'agenda' | 'nueva'
        this._visitas         = [];
        this._dias            = [];
        this._diaSeleccionado = null;
        this._productoras     = [];
    }

    async mount(viewport) {
        this.container = document.createElement('div');
        this.container.className = 'mod-rutero';
        viewport.innerHTML = '';
        viewport.appendChild(this.container);
        await this._renderAgenda();
    }

    // ══════════════════════════════════════════════════════════
    // VISTA AGENDA
    // ══════════════════════════════════════════════════════════

    async _renderAgenda() {
        this._vista = 'agenda';
        this.container.className = 'mod-rutero vista-agenda';
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn" id="rut-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"/>
                    </svg>
                </button>
                <h1 class="page-title">Rutero</h1>
                <div class="rut-header-actions">
                    <button class="icon-btn" id="rut-btn-add" aria-label="Nueva visita" style="display:none;">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2">
                            <line x1="12" y1="5" x2="12" y2="19"/>
                            <line x1="5"  y1="12" x2="19" y2="12"/>
                        </svg>
                    </button>
                </div>
            </div>

            <div class="rut-day-tabs" id="rut-tabs" style="display:none;"></div>

            <div id="rut-loader">${appLoaderHtml('Cargando agenda...')}</div>
            <div id="rut-summary" class="rut-day-summary" style="display:none;"></div>
            <div id="rut-list"    class="rut-list"         style="display:none;"></div>
            <div id="rut-empty"   class="rut-empty"        style="display:none;">
                <div class="rut-empty-icon">
                    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5">
                        <rect x="3" y="4" width="18" height="18" rx="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8"  y1="2" x2="8"  y2="6"/>
                        <line x1="3"  y1="10" x2="21" y2="10"/>
                    </svg>
                </div>
                <p class="rut-empty-title">Sin visitas programadas</p>
                <p class="rut-empty-sub" id="rut-empty-sub"></p>
            </div>

            <button class="rut-fab" id="rut-fab-share" aria-label="Compartir programación">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                    <path d="M11.999 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.979-1.418A9.953 9.953 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18a7.963 7.963 0 0 1-4.065-1.112l-.291-.173-3.007.857.844-2.948-.19-.302A7.944 7.944 0 0 1 4 12c0-4.411 3.589-8 8-8s8 3.589 8 8-3.589 8-8 8z"/>
                </svg>
            </button>
        `;

        this.container.querySelector('#rut-btn-back')
            ?.addEventListener('click', () => this.router.navigate('apps'));
        this.container.querySelector('#rut-btn-add')
            ?.addEventListener('click', () => this._renderNuevaVisita());
        this.container.querySelector('#rut-fab-share')
            ?.addEventListener('click', () => this._compartirProgramacion());

        await this._cargarAgenda();
    }

    // ── Carga de agenda ──────────────────────────────────────
    async _cargarAgenda() {
        this._setLoading(true);
        try {
            const { visitas } = await this.getAgendaUseCase.execute();
            this._visitas = (visitas || []).map(v => ({
                ...v,
                items:        Array.isArray(v.items) ? v.items : [],
                cumplimiento: Number(v.cumplimiento ?? 0),
            }));

            const diasSet = new Set(this._visitas.map(v => v.fecha_visita).filter(Boolean));
            this._dias = [...diasSet].sort();

            const hoyISO = hoyBogota();
            this._diaSeleccionado = this._dias.includes(hoyISO)
                ? hoyISO
                : (this._dias.find(d => d >= hoyISO) || this._dias[0] || hoyISO);

            this._productoras = await this._cargarProductoras();
        } catch (err) {
            console.error('[RuteroModule]', err);
            Toast.error('Error al cargar la agenda: ' + (err.message || err));
        } finally {
            this._setLoading(false);
            this._renderTabs();
            this._renderDia();
        }
    }

    async _cargarProductoras() {
        try {
            if (typeof this.dataService?.getProductoras === 'function')
                return await this.dataService.getProductoras();
        } catch (_) {}
        return [];
    }

    _setLoading(show) {
        const loader = this.container?.querySelector('#rut-loader');
        const tabs   = this.container?.querySelector('#rut-tabs');
        const btnAdd = this.container?.querySelector('#rut-btn-add');
        if (!loader) return;
        if (show) {
            loader.style.display = 'flex';
            if (tabs)   tabs.style.display  = 'none';
            if (btnAdd) btnAdd.style.display = 'none';
        } else {
            loader.innerHTML = '';
            loader.style.display = 'none';
            if (tabs)   tabs.style.display  = '';
            if (btnAdd) btnAdd.style.display = '';
        }
    }

    // ── Tabs ─────────────────────────────────────────────────
    _renderTabs() {
        const tabsEl = this.container?.querySelector('#rut-tabs');
        if (!tabsEl) return;
        if (!this._dias.length) { tabsEl.innerHTML = ''; return; }

        tabsEl.innerHTML = this._dias.map(dia => {
            const vDia    = this._visitas.filter(v => v.fecha_visita === dia);
            const pend    = vDia.filter(v => v.cumplimiento < 100).length;
            const isActive = dia === this._diaSeleccionado;
            const badge   = pend > 0 ? `<span class="rut-tab-badge">${pend}</span>` : '';
            return `<button class="rut-day-tab${isActive ? ' active' : ''}" data-dia="${dia}">
                        ${formatTabLabel(dia)}${badge}
                    </button>`;
        }).join('');

        tabsEl.querySelectorAll('.rut-day-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                this._diaSeleccionado = btn.dataset.dia;
                this._renderTabs();
                this._renderDia();
            });
        });
    }

    // ── Lista del día ────────────────────────────────────────
    _renderDia() {
        const listEl    = this.container?.querySelector('#rut-list');
        const emptyEl   = this.container?.querySelector('#rut-empty');
        const emptySub  = this.container?.querySelector('#rut-empty-sub');
        const summaryEl = this.container?.querySelector('#rut-summary');
        const fab       = this.container?.querySelector('#rut-fab-share');
        if (!listEl) return;

        const vDia = this._visitas.filter(v => v.fecha_visita === this._diaSeleccionado);

        if (!vDia.length) {
            listEl.style.display    = 'none';
            summaryEl.style.display = 'none';
            if (fab) fab.classList.remove('visible');
            emptyEl.style.display   = 'flex';
            if (emptySub) emptySub.textContent =
                `No hay visitas para ${formatTabLabel(this._diaSeleccionado || '')}.`;
            return;
        }

        emptyEl.style.display = 'none';

        const total    = vDia.length;
        const totalOps = vDia.reduce((s, v) => s + v.items.length, 0);
        const completas = vDia.filter(v => v.cumplimiento === 100).length;
        const cumplProm = Math.round(vDia.reduce((s, v) => s + v.cumplimiento, 0) / total);
        const cs        = cumplimientoStyle(cumplProm);

        summaryEl.innerHTML = `
            <div class="rut-summary-stat"><div class="rut-summary-num">${total}</div><div class="rut-summary-lbl">Talleres</div></div>
            <div class="rut-summary-stat"><div class="rut-summary-num">${totalOps}</div><div class="rut-summary-lbl">OPs</div></div>
            <div class="rut-summary-stat"><div class="rut-summary-num visitado">${completas}</div><div class="rut-summary-lbl">Completas</div></div>
            <div class="rut-summary-stat"><div class="rut-summary-num" style="color:${cs.color};">${cumplProm}%</div><div class="rut-summary-lbl">Cumplimiento</div></div>
        `;
        summaryEl.style.display = 'flex';

        listEl.innerHTML = vDia.map(v => this._cardHtml(v)).join('');
        listEl.style.display = 'flex';
        if (fab) fab.classList.add('visible');

        // Acciones de tarjeta
        listEl.querySelectorAll('[data-action="eliminar"]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                this._confirmarEliminar(btn.dataset.id);
            });
        });
    }

    _cardHtml(v) {
        const pct    = v.cumplimiento ?? 0;
        const cs     = cumplimientoStyle(pct);
        const itemsHtml = v.items.length
            ? v.items.slice().sort((a, b) => (a.posicion ?? 0) - (b.posicion ?? 0)).map(item => {
                const tLabel = TIPO_LABEL[item.tipo_visita] || item.tipo_visita || '';
                const tClass = TIPO_CLASS[item.tipo_visita] || '';
                const lote   = item.lote ? `OP ${item.lote}` : '—';
                const cant   = item.cantidad ? ` · ${item.cantidad} uds` : '';
                return `<div class="rut-item-row">
                    <span class="rut-card-tag ${tClass}">${tLabel}</span>
                    <span class="rut-item-lote">${lote}${cant}</span>
                </div>`;
            }).join('')
            : `<div class="rut-item-row"><span class="rut-item-lote" style="color:#94a3b8;">Sin ítems</span></div>`;

        return `
            <div class="rut-card">
                <div class="rut-card-body">
                    <div class="rut-card-header-row">
                        <div class="rut-card-planta">${v.planta || '—'}</div>
                        <span class="rut-estado-badge" style="background:${cs.bg};color:${cs.color};">${cs.label}</span>
                    </div>
                    <div class="rut-card-auditor">${v.auditor || ''}</div>
                    <div class="rut-progress-wrap">
                        <div class="rut-progress-track">
                            <div class="rut-progress-fill" style="width:${pct}%;background:${cs.color};"></div>
                        </div>
                        <span class="rut-progress-pct" style="color:${cs.color};">${cs.label}</span>
                    </div>
                    <div class="rut-items-list">${itemsHtml}</div>
                    ${v.observaciones ? `<div class="rut-card-obs">${v.observaciones}</div>` : ''}
                </div>
                <div class="rut-card-acciones">
                    <button class="rut-accion-btn rut-accion-del" data-action="eliminar" data-id="${v.id_visita}" title="Eliminar">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6l-1 14H6L5 6"/>
                        </svg>
                    </button>
                </div>
            </div>
        `;
    }

    _confirmarEliminar(id_visita) {
        if (!confirm('¿Eliminar esta visita del rutero?')) return;
        this._ruteroService?.deleteVisita?.(id_visita)
            .then(() => { Toast.success('Visita eliminada.'); this._cargarAgenda(); })
            .catch(err => Toast.error('Error al eliminar: ' + (err.message || err)));
    }

    async _compartirProgramacion() {
        const vDia = this._visitas.filter(v => v.fecha_visita === this._diaSeleccionado);
        if (!vDia.length) { Toast.info('No hay visitas para compartir.'); return; }
        try {
            const currentUser = Store.getState().currentUser;
            const mensaje = generarMensajeProgramacionRutero({ visitas: vDia, fecha: this._diaSeleccionado, currentUser });
            const { metodo } = await compartirProgramacionRutero(mensaje);
            Toast.success(metodo === 'share' ? 'Elige la app para enviar' : 'Programación copiada al portapapeles');
        } catch (err) {
            if (err?.name === 'AbortError' || err?.name === 'NotAllowedError') return;
            Toast.error('No se pudo compartir.');
        }
    }

    // ══════════════════════════════════════════════════════════
    // VISTA NUEVA VISITA
    // ══════════════════════════════════════════════════════════

    _renderNuevaVisita() {
        this._vista = 'nueva';
        this.container.className = 'mod-rutero';

        this._nv = {
            planta: '',
            ops: [],
            opState: new Map(),
        };

        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn" id="rut-nv-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"/>
                    </svg>
                </button>
                <h1 class="page-title" id="rut-nv-title">Nueva visita</h1>
                <div class="rut-header-actions">
                    <button class="icon-btn" id="rut-nv-save" aria-label="Guardar" style="display:none;" title="Guardar visitas">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                            <polyline points="20 6 9 17 4 12"/>
                        </svg>
                    </button>
                </div>
            </div>

            <div class="rut-nv-body">
                <div class="rut-nv-section">
                    <div class="rut-nv-section-label">Busca el taller</div>
                    <div id="rut-lote-mount"></div>
                </div>

                <div class="rut-nv-section" id="rut-ops-section" style="display:none;">
                    <div class="rut-nv-section-label" id="rut-ops-label">OPs disponibles</div>
                    <div class="rut-op-cards" id="rut-op-cards"></div>
                </div>
            </div>
        `;

        this.container.querySelector('#rut-nv-back')
            ?.addEventListener('click', () => this._renderAgenda());
        this.container.querySelector('#rut-nv-save')
            ?.addEventListener('click', () => this._guardarVisita());

        this._montarBuscadorTalleres();
    }

    // ── Buscador de talleres ─────────────────────────────────

    _montarBuscadorTalleres() {
        const mount = this.container.querySelector('#rut-lote-mount');
        if (!mount) return;

        mount.innerHTML = `
            <div class="rut-taller-search-wrap">
                <div class="rut-taller-input-row">
                    <svg class="rut-taller-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                    </svg>
                    <input type="text" id="rut-taller-input" class="rut-taller-input"
                           placeholder="Nombre del taller..." autocomplete="off" spellcheck="false" />
                    <div style="display:none;" id="rut-taller-spinner">
                        <span class="rut-spinner" style="border-color:rgba(100,116,139,.3);border-top-color:#64748b;width:14px;height:14px;"></span>
                    </div>
                </div>
                <div class="rut-taller-suggestions" id="rut-taller-suggestions" style="display:none;"></div>
            </div>
        `;

        let _t = null;
        const input   = mount.querySelector('#rut-taller-input');
        const suggs   = mount.querySelector('#rut-taller-suggestions');
        const spinner = mount.querySelector('#rut-taller-spinner');

        input?.addEventListener('input', () => {
            clearTimeout(_t);
            const q = input.value.trim();
            if (!q) { suggs.style.display = 'none'; return; }
            _t = setTimeout(() => this._buscarTalleres(q, suggs, spinner), 350);
        });

        document.addEventListener('click', (e) => {
            if (!mount.contains(e.target)) suggs.style.display = 'none';
        });
    }

    async _buscarTalleres(query, suggs, spinner) {
        spinner.style.display = 'flex';
        suggs.style.display   = 'none';
        try {
            const res = await this.getLotesUseCase.execute({
                query, limit: 80,
                searchConfig: { searchFields: { op: false, referencia: false, planta: true, productora: false } }
            }) || [];

            const vistas = new Set();
            const talleres = [];
            for (const r of res) {
                const p = (r.planta || r.nombre_planta || '').trim();
                if (p && !vistas.has(p.toLowerCase())) {
                    vistas.add(p.toLowerCase());
                    talleres.push(p);
                }
            }

            if (!talleres.length) {
                suggs.innerHTML = `<div class="rut-taller-sug-empty">Sin talleres encontrados</div>`;
                suggs.style.display = 'block';
                return;
            }

            suggs.innerHTML = talleres.map(p =>
                `<div class="rut-taller-sug-item" data-planta="${p}">
                    <div class="rut-taller-sug-avatar">${p.substring(0,2).toUpperCase()}</div>
                    <span class="rut-taller-sug-nombre">${p}</span>
                </div>`
            ).join('');
            suggs.style.display = 'block';

            suggs.querySelectorAll('.rut-taller-sug-item').forEach(item => {
                item.addEventListener('click', () => {
                    const input = this.container.querySelector('#rut-taller-input');
                    if (input) input.value = item.dataset.planta;
                    suggs.style.display = 'none';
                    this._cargarOpsDelTaller(item.dataset.planta);
                });
            });
        } catch (err) {
            suggs.innerHTML = `<div class="rut-taller-sug-empty" style="color:#ef4444;">${err.message}</div>`;
            suggs.style.display = 'block';
        } finally {
            spinner.style.display = 'none';
        }
    }

    // ── Cargar OPs del taller y renderizar tarjetas ──────────

    async _cargarOpsDelTaller(planta) {
        this._nv.planta   = planta;
        this._nv.ops      = [];
        this._nv.opState  = new Map();

        const seccion = this.container.querySelector('#rut-ops-section');
        const label   = this.container.querySelector('#rut-ops-label');
        const cards   = this.container.querySelector('#rut-op-cards');
        const title   = this.container.querySelector('#rut-nv-title');

        if (seccion) seccion.style.display = '';
        if (cards)  cards.innerHTML = `<div style="font-size:.8rem;color:#94a3b8;padding:8px 0;">Cargando OPs...</div>`;

        try {
            const res = await this.getLotesUseCase.execute({
                query: planta, limit: 80,
                searchConfig: { searchFields: { op: true, referencia: true, planta: true, productora: false } }
            }) || [];

            this._nv.ops = res
                .filter(r => (r.planta || r.nombre_planta || '').toLowerCase() === planta.toLowerCase())
                .map(r => ({
                    lote:       String(r.lote || r.op || '').trim(),
                    referencia: r.referencia || '',
                    cantidad:   r.cantidad   || 0,
                }));

            if (label) label.textContent = `OPs en ${planta} (${this._nv.ops.length})`;

            this._renderOpCards();
        } catch (err) {
            if (cards) cards.innerHTML = `<div style="font-size:.8rem;color:#ef4444;">${err.message}</div>`;
        }
    }

    // ── Tarjetas de OP con tipo + fecha integrados ───────────

    _renderOpCards() {
        const cards = this.container.querySelector('#rut-op-cards');
        if (!cards) return;

        if (!this._nv.ops.length) {
            cards.innerHTML = `<div class="rut-taller-sug-empty">No hay OPs registradas para este taller.</div>`;
            this._syncSaveBtn();
            return;
        }

        const tipoOpts = TIPO_OPTS.map(o =>
            `<option value="${o.value}">${o.label}</option>`
        ).join('');

        cards.innerHTML = this._nv.ops.map((op, i) => {
            const loteText = op.lote ? `OP ${op.lote}` : `—`;
            const cant     = op.cantidad ? `${op.cantidad.toLocaleString()} uds` : '';
            const st       = this._nv.opState.get(op.lote) || { tipo_visita: '', fecha: hoyBogota(), abierta: false };
            const isLista  = !!(st.tipo_visita && st.fecha);
            const isAbierta = st.abierta && !isLista;

            const tipoOpts = TIPO_OPTS.map(o =>
                `<option value="${o.value}"${st.tipo_visita === o.value ? ' selected' : ''}>${o.label}</option>`
            ).join('');

            return `
            <div class="rut-op-card${isLista ? ' lista' : isAbierta ? ' abierta' : ''}" data-lote="${op.lote}">

                <!-- Info principal -->
                <div class="rut-op-card-info">
                    <span class="rut-op-card-num">${loteText}</span>
                    ${op.referencia ? `<span class="rut-op-card-ref">${op.referencia}</span>` : ''}
                    ${cant          ? `<span class="rut-pill-cant-badge">${cant}</span>` : ''}
                    ${isLista       ? `<span class="rut-op-card-resumen">${TIPO_LABEL[st.tipo_visita] || st.tipo_visita} · ${st.fecha}</span>` : ''}
                    <!-- Check verde → solo visible cuando está lista, en la derecha -->
                    <div class="rut-op-check-done" style="display:${isLista ? 'flex' : 'none'};">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none"
                             stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"/>
                        </svg>
                    </div>
                </div>

                <!-- Controles: visibles solo cuando está abierta y no lista -->
                <div class="rut-op-card-controls${isLista || !isAbierta ? ' rut-op-card-controls--hidden' : ''}">
                    <select class="rut-op-tipo-select" data-lote="${op.lote}">
                        <option value="">Seleccionar tipo…</option>
                        ${tipoOpts}
                    </select>
                    <input type="date" class="rut-op-fecha-input" data-lote="${op.lote}"
                           value="${st.fecha || hoyBogota()}" min="${hoyBogota()}" />
                </div>
            </div>`;
        }).join('');

        // Click en tarjeta → toggle abierta (si ya está lista, la reabre)
        cards.querySelectorAll('.rut-op-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('select, input')) return;
                const lote    = card.dataset.lote;
                const st      = this._nv.opState.get(lote) || { tipo_visita: '', fecha: hoyBogota(), abierta: false };
                const domLista = card.classList.contains('lista');   // estado real del DOM
                const tieneDatos = !!(st.tipo_visita && st.fecha);

                if (domLista) {
                    // Verde → reabrir para editar
                    st.abierta = true;
                    card.classList.remove('lista');
                    card.classList.add('abierta');
                    const checkEl = card.querySelector('.rut-op-check-done');
                    if (checkEl) checkEl.style.display = 'none';
                    card.querySelector('.rut-op-card-resumen')?.remove();
                    card.querySelector('.rut-op-card-controls')?.classList.remove('rut-op-card-controls--hidden');
                    this._nv.opState.set(lote, st);
                    return;
                }

                if (st.abierta) {
                    // Abierta → compactar si tiene datos, cerrar si no
                    if (tieneDatos) {
                        this._evaluarCompletitud(lote);
                    } else {
                        st.abierta = false;
                        card.classList.remove('abierta');
                        card.querySelector('.rut-op-card-controls')?.classList.add('rut-op-card-controls--hidden');
                        this._nv.opState.set(lote, st);
                    }
                } else {
                    // Cerrada → abrir
                    st.abierta = true;
                    card.classList.add('abierta');
                    card.querySelector('.rut-op-card-controls')?.classList.remove('rut-op-card-controls--hidden');
                    this._nv.opState.set(lote, st);
                }
            });
        });

        // Select tipo → evaluar si está completa
        cards.querySelectorAll('.rut-op-tipo-select').forEach(sel => {
            sel.addEventListener('change', () => {
                const lote = sel.dataset.lote;
                const st   = this._nv.opState.get(lote) || { tipo_visita: '', fecha: hoyBogota(), abierta: true };
                st.tipo_visita = sel.value; // '' = deseleccionado
                this._nv.opState.set(lote, st);
                this._evaluarCompletitud(lote);
            });
        });

        // X para limpiar tipo de visita
        cards.querySelectorAll('.rut-tipo-clear').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const lote = btn.dataset.lote;
                const st   = this._nv.opState.get(lote) || { tipo_visita: '', fecha: hoyBogota(), abierta: true };
                st.tipo_visita = '';
                st.abierta     = true;
                this._nv.opState.set(lote, st);
                const sel = this.container.querySelector(`.rut-op-tipo-select[data-lote="${lote}"]`);
                if (sel) sel.value = '';
                this._renderOpCards();
            });
        });

        // Fecha → evaluar si está completa
        cards.querySelectorAll('.rut-op-fecha-input').forEach(inp => {
            inp.addEventListener('change', () => {
                const lote = inp.dataset.lote;
                const hoy  = hoyBogota();
                const st   = this._nv.opState.get(lote) || { tipo_visita: '', fecha: hoy, abierta: true };
                // Bloquear fechas anteriores a hoy (iOS ignora el atributo min)
                if (inp.value && inp.value < hoy) {
                    inp.value = hoy;
                    st.fecha  = hoy;
                } else {
                    st.fecha  = inp.value;
                }
                this._nv.opState.set(lote, st);
                this._evaluarCompletitud(lote);
            });
        });

        this._syncSaveBtn();
    }

    _evaluarCompletitud(lote) {
        const st     = this._nv.opState.get(lote) || { tipo_visita: '', fecha: hoyBogota(), abierta: false };
        const isLista = !!(st.tipo_visita && st.fecha);
        const card    = this.container.querySelector(`.rut-op-card[data-lote="${lote}"]`);
        if (!card) return;

        if (isLista) {
            st.abierta = false;
            card.classList.add('lista');
            card.classList.remove('abierta');
            // Mostrar check verde a la derecha
            const checkEl = card.querySelector('.rut-op-check-done');
            if (checkEl) checkEl.style.display = 'flex';
            // Ocultar controles
            card.querySelector('.rut-op-card-controls')?.classList.add('rut-op-card-controls--hidden');
            // Mostrar resumen inline
            let resumen = card.querySelector('.rut-op-card-resumen');
            if (!resumen) {
                resumen = document.createElement('span');
                resumen.className = 'rut-op-card-resumen';
                card.querySelector('.rut-op-card-info')?.appendChild(resumen);
            }
            resumen.textContent = `${TIPO_LABEL[st.tipo_visita] || st.tipo_visita} · ${st.fecha}`;
        } else {
            card.classList.remove('lista');
            card.querySelector('.rut-op-check-done')?.style && (card.querySelector('.rut-op-check-done').style.display = 'none');
            card.querySelector('.rut-op-card-resumen')?.remove();
        }

        this._nv.opState.set(lote, st);
        this._syncSaveBtn();
    }

    _syncSaveBtn() {
        const btnSave = this.container.querySelector('#rut-nv-save');
        if (!btnSave) return;
        const hayListas = this._nv.ops.some(op => {
            const st = this._nv.opState.get(op.lote);
            return !!(st?.tipo_visita && st?.fecha);
        });
        btnSave.style.display = hayListas ? '' : 'none';
    }

    // ── Guardar visita ───────────────────────────────────────

    async _guardarVisita() {
        // Recoger todas las OPs incluidas con tipo y fecha
        const items = [];
        let pos = 1;
        for (const op of this._nv.ops) {
            const st = this._nv.opState.get(op.lote);
            if (!st?.tipo_visita || !st?.fecha) continue;
            items.push({
                posicion:    pos++,
                lote:        op.lote,
                cantidad:    op.cantidad,
                tipo_visita: st.tipo_visita,
                fecha:       st.fecha,     // cada ítem puede tener su propia fecha
            });
        }

        if (!items.length) { Toast.warning('Incluye al menos una OP con tipo de visita.'); return; }

        const planta = this._nv.planta;
        if (!planta) { Toast.warning('No se pudo determinar el taller.'); return; }

        const btnSave  = this.container.querySelector('#rut-nv-save');
        const origHTML = btnSave?.innerHTML;
        if (btnSave) { btnSave.disabled = true; btnSave.innerHTML = `<span class="rut-spinner"></span>`; }

        try {
            const currentUser = Store.getState().currentUser;
            // Agrupar por fecha: una visita por fecha+taller
            const porFecha = new Map();
            for (const item of items) {
                const f = item.fecha || this._nv.fechaDef;
                if (!porFecha.has(f)) porFecha.set(f, []);
                porFecha.get(f).push(item);
            }

            for (const [fecha, itsDeEseFecha] of porFecha) {
                await this.insertVisitaUseCase.execute({
                    planta,
                    fecha_visita: fecha,
                    auditor: currentUser?.nombre || currentUser?.nombre_completo || currentUser?.email || '',
                    items: itsDeEseFecha.map(({ posicion, lote, cantidad, tipo_visita }) => ({
                        posicion, lote, cantidad, tipo_visita
                    }))
                });
            }

            Toast.success(`${porFecha.size > 1 ? porFecha.size + ' visitas agendadas.' : 'Visita agendada.'}`);
            await this._renderAgenda();

        } catch (err) {
            Toast.error(err.message || 'Error al guardar.');
            if (btnSave) { btnSave.disabled = false; btnSave.innerHTML = origHTML; }
        }
    }

    // ── Ciclo de vida ────────────────────────────────────────

    unmount() {
        this.container = null;
    }
}
