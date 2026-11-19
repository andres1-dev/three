import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { generarLiquidacionHtmlEstatico, compartirODescargarLiquidacionPdf } from '../utils/generarPdfLiquidacion.js';
import { sincronizarReportesFallback } from '../utils/fallbackSyncService.js';
import {
    rangoQuincenaActual,
    diasDelRango,
    etiquetaDia,
    formatearPeriodoLargo,
    nombreProductoraCorto,
    nombreProductoraCompleto,
    formatearPesos,
    procesarLiquidacion,
    derivarVisitasDeReportes,
    fusionarVisitasConHistoricos,
    agregarVisita,
    cambiarLineaVisita,
    cambiarDiaVisita,
    quitarVisita,
    lineasDisponibles,
    obtenerLineasDeProductora,
    parsearFecha,
    toISODate,
    normalizarNombrePlanta
} from '../../../../core/services/LiquidacionRodamiento.js';

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES_NOMBRES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Formatea una fecha ISO a texto legible completo para el asistente.
 * Ej: '2026-08-01' → 'Sábado, 1 de Agosto de 2026'
 */
function formatearDiaCompleto(iso) {
    const d = parsearFecha(iso);
    if (!d) return iso || '';
    const nomDia = DIAS_SEMANA[d.getDay()];
    const diaNum = d.getDate();
    const nomMes = MESES_NOMBRES[d.getMonth()];
    const anio = d.getFullYear();
    return `${nomDia}, ${diaNum} de ${nomMes} de ${anio}`;
}

/**
 * Archivo → Liquidación (Rodamiento).
 *
 * Flujo Guiado DÍA A DÍA 100% Móvil:
 *   1. Paso Configuración: Seleccionar productora, rango de fechas y días a descontar.
 *   2. Paso Asistente Diario: Confirmar día a día lo que se hizo (planta, línea, registros),
 *      con posibilidad de agregar o editar visitas en cada día.
 *      - Productoras fijas: Ángeles ("ANGELES"), Hacemos Moda ("FULL MODA"), Inversiones Urbana ("NEBRASK").
 *      - Productoras Universo: Selector con MODAFRESCA, BASICO, ESPECIALES, INTIMA, DEPORTIVO, URBANO, BOGOTA.
 *   3. Paso Resumen / Plantilla Final: Ver el consolidado financiero, guardar e imprimir.
 */
export class LiquidacionSubView {
    /**
     * @param {Object} opts
     * @param {HTMLElement} opts.container
     * @param {Object}      opts.currentUser
     * @param {Object}      opts.dataService — SupabaseDataRepository
     * @param {Object}      opts.listarMasterUseCase — ListarMasterUseCase
     * @param {Function}    opts.onBack
     */
    constructor({ container, currentUser, dataService, listarMasterUseCase, onBack }) {
        this.container = container;
        this.currentUser = currentUser;
        this.dataService = dataService;
        this.listarMasterUseCase = listarMasterUseCase;
        this.onBack = onBack;

        this._productoras = [];
        // Hidratar productoras inmediatamente desde caché si existe
        try {
            const cached = localStorage.getItem('cache_productoras_catalogo');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    this._productoras = parsed;
                }
            }
        } catch (_) { }

        this._plantasMaster = [];    // Plantas únicas de master para autocompletado
        try {
            const cachedPlantas = localStorage.getItem('cache_plantas_catalogo');
            if (cachedPlantas) {
                const parsed = JSON.parse(cachedPlantas);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    this._plantasMaster = parsed;
                }
            }
        } catch (_) { }

        this._visitas = [];          // Modelo editable: [{ planta, linea, fecha, origen }]
        this._liquidacion = null;
        this._descuentosFechas = []; // ISO ['YYYY-MM-DD']
        this._generando = false;

        // Historia: legalizaciones guardadas
        this._legalizaciones = [];
        this._loadingHistoria = true;
        this._origenResumen = null;   // 'historia' | 'wizard'
        this._legId = null;           // id de la legalizacion siendo editada (null = nueva)

        // Estado del flujo
        this._pasoActual = 'historia'; // 'historia' | 'config' | 'wizard' | 'resumen'
        this._diaIndex = 0;          // Índice del día activo en this._dias
        this._dias = [];             // Lista de días ISO 'YYYY-MM-DD'
        this._diasConfirmados = new Set();

        // Periodo por defecto: vacío - el usuario debe elegir
        this._rango = { desde: '', hasta: '' };

        this._fpRango = null;
        this._fpDescuentos = null;
        this._sheetEl = null;
        this._backdropEl = null;

        this._renderMain();
        this._cargarProductoras();
        this._cargarLegalizaciones();
    }

    unmount() {
        this._destruirPickers();
        this._cerrarSheet();
        this.container = null;
        this._visitas = [];
        this._liquidacion = null;
        this._dias = [];
    }

    _destruirPickers() {
        try { this._fpRango?.destroy?.(); } catch (_) { /* noop */ }
        try { this._fpDescuentos?.destroy?.(); } catch (_) { /* noop */ }
        this._fpRango = null;
        this._fpDescuentos = null;
    }

    $(sel) {
        return this.container ? this.container.querySelector(sel) : null;
    }

    _getProductoraActual() {
        const idProductora = this._selectedProductoraId || '';
        return this._productoras.find(x => String(x.id_productora ?? x.nit ?? x.id ?? '') === String(idProductora)) || idProductora;
    }

    // ─────────────────────────────────────────────────────────
    //  Render Principal / Contenedor
    // ─────────────────────────────────────────────────────────
    _renderMain() {
        if (!this.container) return;
        // Propagar cadena flex desde el viewport
        this.container.style.display = 'flex';
        this.container.style.flexDirection = 'column';
        this.container.style.flex = '1';
        this.container.style.minHeight = '0';
        this.container.style.width = '100%';
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="liq-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                         stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title" id="liq-page-title">Liquidaciones</h1>
                <div class="header-actions">
                    <button class="icon-btn liq-btn-nueva" id="liq-btn-nueva" type="button"
                            aria-label="Nueva Liquidación" title="Nueva Liquidación">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                    </button>
                    <button class="icon-btn liq-step-quick-summary" id="liq-btn-next-config" type="button"
                            aria-label="Continuar" title="Continuar" style="display:none;">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    <button class="icon-btn liq-step-quick-summary" id="liq-btn-skip-summary" type="button"
                            aria-label="Ver Resumen" title="Ver Resumen" style="display:none;">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    <button class="icon-btn liq-step-quick-summary" id="liq-btn-save-header" type="button"
                            aria-label="Guardar Liquidación" title="Guardar Liquidación" style="display:none;">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </button>
                </div>
            </div>

            <div id="liq-view-container" class="liq-view-container"></div>
        `;

        this.$('#liq-btn-back')?.addEventListener('click', () => this._handleBack());
        this.$('#liq-btn-next-config')?.addEventListener('click', () => this._iniciarAsistente());
        this.$('#liq-btn-skip-summary')?.addEventListener('click', () => this._irAResumen());
        this.$('#liq-btn-save-header')?.addEventListener('click', () => this._guardar());
        this.$('#liq-btn-nueva')?.addEventListener('click', () => {
            this._legId = null; // Siempre una liquidación nueva desde el botón +
            this._estadoOriginal = null;
            this._snapshotOriginal = null;
            this._visitas = [];
            this._liquidacion = null;
            this._descuentosFechas = [];
            this._rango = { desde: '', hasta: '' };
            this._dias = [];
            this._selectedProductoraId = '';
            this._pasoActual = 'config';
            this._renderPaso();
        });
        this._renderPaso();
    }

    /** Atajo del page-header: salta al Resumen Final / Plantilla. */
    _irAResumen() {
        this._recalcular();
        this._origenResumen = 'wizard';
        this._pasoActual = 'resumen';
        this._renderPaso();
    }

    /** Sincroniza los botones del header según el paso actual. */
    _syncHeaderAction() {
        const btnNueva = this.$('#liq-btn-nueva');
        const btnNextConfig = this.$('#liq-btn-next-config');
        const btnSkipSummary = this.$('#liq-btn-skip-summary');
        const btnSaveHeader = this.$('#liq-btn-save-header');
        const titleEl = this.$('#liq-page-title');

        if (btnNueva) btnNueva.style.display = this._pasoActual === 'historia' ? '' : 'none';
        if (btnNextConfig) btnNextConfig.style.display = this._pasoActual === 'config' ? '' : 'none';
        if (btnSkipSummary) btnSkipSummary.style.display = this._pasoActual === 'wizard' ? '' : 'none';
        if (btnSaveHeader) btnSaveHeader.style.display = (this._pasoActual === 'resumen' && this._origenResumen !== 'historia') ? '' : 'none';

        if (titleEl) {
            if (this._pasoActual === 'historia') titleEl.textContent = 'Liquidaciones';
            else if (this._pasoActual === 'config') titleEl.textContent = this._legId ? 'Editar Liquidación' : 'Nueva Liquidación';
            else if (this._pasoActual === 'wizard') titleEl.textContent = this._legId ? 'Editar Liquidación' : 'Asistente';
            else if (this._pasoActual === 'resumen') titleEl.textContent = 'Resumen';
        }
    }

    _handleBack() {
        if (this._pasoActual === 'resumen') {
            if (this._origenResumen === 'historia') {
                this._pasoActual = 'historia';
            } else {
                this._pasoActual = 'wizard';
            }
            this._renderPaso();
            return;
        }
        if (this._pasoActual === 'wizard') {
            if (this._origenResumen === 'historia') {
                this._pasoActual = 'historia';
            } else {
                this._pasoActual = 'config';
            }
            this._renderPaso();
            return;
        }
        if (this._pasoActual === 'config') {
            this._pasoActual = 'historia';
            this._renderPaso();
            return;
        }
        // 'historia' → volver al módulo padre
        this.onBack?.();
    }

    _renderPaso() {
        const viewCont = this.$('#liq-view-container');
        if (!viewCont) return;

        this._syncHeaderAction();

        if (this._pasoActual === 'historia') {
            this._renderPasoHistoria(viewCont);
        } else if (this._pasoActual === 'config') {
            this._renderPasoConfig(viewCont);
        } else if (this._pasoActual === 'wizard') {
            this._renderPasoWizard(viewCont);
        } else if (this._pasoActual === 'resumen') {
            this._renderPasoResumen(viewCont);
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 0: Historia de Legalizaciones
    // ─────────────────────────────────────────────────────────
    async _cargarLegalizaciones() {
        this._loadingHistoria = true;

        // Muestra el spinner si la vista activa es historia
        const loader = this.$('#liq-hist-loader');
        if (loader) loader.style.display = 'flex';

        try {
            const u = this.currentUser || {};
            const res = await this.dataService.listarLiquidaciones({
                email: u.email || u.correo || '',
                rol: u.rol || u.ROL || ''
            });

            const raw = Array.isArray(res) ? res : (res?.data || res?.liquidaciones || []);

            // Ordenar por fecha de generación (más reciente primero)
            this._legalizaciones = raw.sort((a, b) => {
                const fa = new Date(a.fecha_generacion || a.created_at || 0).getTime();
                const fb = new Date(b.fecha_generacion || b.created_at || 0).getTime();
                return fb - fa;
            });
        } catch (err) {
            console.error('[LiquidacionSubView] Error al cargar legalizaciones:', err);
            this._legalizaciones = [];
        } finally {
            this._loadingHistoria = false;
            // Re-render sólo si seguimos en historia
            if (this._pasoActual === 'historia') {
                this._renderPaso();
            }
        }
    }

    _renderPasoHistoria(container) {
        const loading = this._loadingHistoria;
        // Filtrar: el usuario solo ve PENDIENTE y RECHAZADA
        // (PAGADA se oculta; el admin puede cambiar estado desde otro flujo)
        const legsRaw = this._legalizaciones || [];
        const legs = legsRaw.filter(l => {
            const est = (l.estado || 'PENDIENTE').toUpperCase();
            return est !== 'PAGADA';
        });

        const ESTADO_CONFIG = {
            PENDIENTE: { color: '#b45309', label: 'Pendiente' },
            APROBADA:  { color: '#047857', label: 'Aprobada' },
            PAGADA:    { color: '#4338ca', label: 'Pagada' },
            RECHAZADA: { color: '#b91c1c', label: 'Rechazada' },
        };

        const formatFecha = (iso) => {
            if (!iso) return '—';
            try {
                const d = new Date(iso);
                return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
            } catch (_) { return iso; }
        };

        const formatRango = (desde, hasta) => {
            if (!desde && !hasta) return '—';
            const fmt = (iso) => {
                if (!iso) return '';
                // Parsear como fecha local para evitar desfase de zona horaria
                const [y, m, d] = String(iso).split('T')[0].split('-');
                const fecha = new Date(+y, +m - 1, +d);
                return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
            };
            const fDesde = fmt(desde);
            const fHasta = fmt(hasta);
            const anio = hasta ? String(hasta).split('-')[0] : (desde ? String(desde).split('-')[0] : '');
            if (fDesde && fHasta) return `${fDesde} – ${fHasta} ${anio}`;
            return fDesde || fHasta || '—';
        };

        const cardsHtml = legs.map((leg, idx) => {
            const estado = (leg.estado || 'PENDIENTE').toUpperCase();
            const estCfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.PENDIENTE;
            const prod = leg.productora || '—';
            const valor = leg.valor ? `$${Number(leg.valor).toLocaleString('es-CO')}` : '—';
            const periodo = formatRango(leg.desde, leg.hasta);
            const visitas = leg.visitas ?? '—';
            const plantas = leg.plantas ?? '—';
            const fechaGen = formatFecha(leg.fecha_generacion || leg.created_at);
            // PENDIENTE y RECHAZADA permiten editar y enviar
            const esEditable = estado === 'PENDIENTE' || estado === 'RECHAZADA';
            const esPendiente = estado === 'PENDIENTE';

            return `
                <div class="liq-hist-card ar-report-card ar-card-clickable" data-idx="${idx}" role="button" tabindex="0">
                    <div class="ar-card-top">
                        <span style="font-size:12px;font-weight:700;color:${estCfg.color};letter-spacing:0.02em;">
                            ${estCfg.label}
                        </span>
                        <span class="ar-card-fecha">${fechaGen}</span>
                    </div>
                    <div class="ar-card-body">
                        <p class="ar-card-lote" style="font-size:13px;font-weight:700;color:#0f172a;margin:0 0 2px;">${this._esc(prod)}</p>
                        <p class="ar-card-ref" style="font-size:12px;color:#64748b;margin:0 0 6px;">Periodo: <strong>${this._esc(periodo)}</strong></p>
                    </div>
                    <div class="ar-card-footer">
                        <div class="ar-card-actions-left">
                            <button class="ar-card-btn-basica liq-hist-btn-ver" data-idx="${idx}" title="Ver plantilla de liquidación">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                    <circle cx="12" cy="12" r="3"/>
                                </svg>
                                <span>Ver</span>
                            </button>
                        </div>
                        ${esEditable ? `
                        <button class="ar-card-btn-editar liq-hist-btn-editar" data-idx="${idx}" title="Editar liquidación">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                            </svg>
                            <span>Editar</span>
                        </button>
                        ` : ''}
                        <button class="ar-card-btn-basica liq-hist-btn-cambiar-estado" data-idx="${idx}" title="${esPendiente ? 'Marcar como Pagada' : 'Estado: ' + estCfg.label}"
                                ${!esPendiente ? 'disabled style="opacity:0.5;cursor:default;"' : ''}>
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="20 6 9 17 4 12"/>
                            </svg>
                            <span>Pagada</span>
                        </button>
                        ${esEditable ? `
                        <button class="ar-card-btn-enviar liq-hist-btn-enviar" data-idx="${idx}" title="Descargar plantilla de liquidación">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                            </svg>
                            <span>Enviar</span>
                        </button>
                        ` : ''}
                    </div>
                    <div class="ar-card-overlay" id="liq-overlay-${idx}" style="display:none;">
                        <div class="ar-spinner" style="width:20px;height:20px;border-width:2px;"></div>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="liq-hist-screen">
                <div id="liq-hist-loader" style="display:${loading ? 'flex' : 'none'};width:100%">
                    ${appLoaderHtml()}
                </div>

                ${!loading && legs.length === 0 ? `
                    <div class="liq-hist-empty">
                        <div class="ar-empty-icon">
                            <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                <polyline points="14 2 14 8 20 8"/>
                                <line x1="16" y1="13" x2="8" y2="13"/>
                                <line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                        </div>
                        <p class="ar-empty-title">Sin liquidaciones</p>
                        <p class="ar-empty-sub">Aún no tienes liquidaciones registradas.<br>Toca <strong>+</strong> para crear una.</p>
                    </div>
                ` : ''}

                ${!loading && legs.length > 0 ? `
                    <div class="liq-hist-list">
                        ${cardsHtml}
                    </div>
                ` : ''}
            </div>
        `;

        // Bind click en botón Ver
        container.querySelectorAll('.liq-hist-btn-ver').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const leg = legs[idx];
                const card = btn.closest('.liq-hist-card');
                if (leg && card) this._verLiquidacion(leg, idx, card);
            });
        });

        // Bind click en botón Editar: restaura la liquidación y va a configuración
        container.querySelectorAll('.liq-hist-btn-editar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const leg = legs[idx];
                if (leg) this._editarEnWizard(leg);
            });
        });

        // Bind click en botón Cambiar Estado — usuario: PENDIENTE → PAGADA
        container.querySelectorAll('.liq-hist-btn-cambiar-estado').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const leg = legs[idx];
                if (!leg || !leg.id) return;

                const estadoActual = (leg.estado || 'PENDIENTE').toUpperCase();
                // Solo se puede pasar de PENDIENTE a PAGADA
                if (estadoActual !== 'PENDIENTE') return;

                // Confirmar antes de marcar como PAGADA (acción que oculta la tarjeta)
                const ok = globalThis.confirm?.(
                    '¿Confirmar que esta liquidación ya fue pagada?\n\nUna vez marcada como Pagada dejará de mostrarse en tu lista.'
                );
                if (!ok) return;

                const cardEl = btn.closest('.liq-hist-card');
                if (cardEl) cardEl.style.opacity = '0.4';
                btn.disabled = true;

                try {
                    await this.dataService.actualizarEstadoLiquidacion({
                        id: leg.id,
                        estado: 'PAGADA'
                    });
                    Toast.success('Liquidación marcada como Pagada.');
                    // Quitar de la lista local y re-renderizar
                    const realIdx = this._legalizaciones.findIndex(l => l.id === leg.id);
                    if (realIdx !== -1) this._legalizaciones[realIdx].estado = 'PAGADA';
                    this._renderPaso();
                } catch (err) {
                    console.error('[LiquidacionSubView] Error al actualizar estado:', err);
                    if (cardEl) cardEl.style.opacity = '';
                    btn.disabled = false;
                    Toast.error('Error al actualizar: ' + (err?.message || err));
                }
            });
        });

        // Bind click en botón Enviar (descarga plantilla)
        container.querySelectorAll('.liq-hist-btn-enviar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const leg = legs[idx];
                const card = btn.closest('.liq-hist-card');
                if (leg && card) this._enviarLiquidacion(leg, idx, card);
            });
        });

        // Bind click en tarjetas
        container.querySelectorAll('.liq-hist-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('.liq-hist-btn-ver')) return;
                if (e.target.closest('.liq-hist-btn-editar')) return;
                if (e.target.closest('.liq-hist-btn-cambiar-estado')) return;
                if (e.target.closest('.liq-hist-btn-enviar')) return;
                const idx = parseInt(card.dataset.idx);
                if (!isNaN(idx) && legs[idx]) {
                    this._abrirLegalizacion(legs[idx]);
                }
            });
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    card.click();
                }
            });
        });
    }

    /**
     * Abre una legalización guardada: restaura el estado del wizard con los datos
     * de Supabase y navega a la pantalla de resumen.
     */
    _abrirLegalizacion(leg) {
        try {
            this._origenResumen = 'historia';
            this._legId = leg.id || null; // Guardar id para saber que es un registro existente

            // Parsear detalle (visitas)
            let detalle = leg.detalle;
            if (typeof detalle === 'string') {
                try { detalle = JSON.parse(detalle); } catch (_) { detalle = []; }
            }
            this._visitas = Array.isArray(detalle) ? detalle : [];

            // Parsear descuentos
            let descuentos = leg.descuentos;
            if (typeof descuentos === 'string') {
                try { descuentos = JSON.parse(descuentos); } catch (_) { descuentos = []; }
            }
            this._descuentosFechas = Array.isArray(descuentos) ? descuentos : [];

            // Restaurar rango
            this._rango = { desde: leg.desde || '', hasta: leg.hasta || '' };
            this._dias = diasDelRango(leg.desde || '', leg.hasta || '');
            this._diaIndex = 0;
            this._diasConfirmados = new Set(this._dias);

            // Restaurar productora
            this._selectedProductoraId = String(leg.id_productora || '');

            // Recalcular totales desde visitas restauradas
            this._recalcular();

            // Ir al resumen informativo (es una legalización ya guardada — solo lectura)
            this._pasoActual = 'resumen';
            this._renderPaso();
        } catch (err) {
            console.error('[LiquidacionSubView] Error al abrir legalización:', err);
            Toast.error('Error al abrir la liquidación guardada.');
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 1: Configuración Inicial
    // ─────────────────────────────────────────────────────────
    _renderPasoConfig(container) {
        this._destruirPickers();

        const selectedProdId = this._selectedProductoraId || '';
        const selectOptions = ['<option value="">Seleccione productora...</option>']
            .concat(this._productoras.map(p => {
                const id = String(p.id_productora ?? p.nit ?? p.id ?? '');
                const nombre = nombreProductoraCompleto(p) || id;
                const sel = id === String(selectedProdId) ? ' selected' : '';
                return `<option value="${this._esc(id)}"${sel}>${this._esc(nombre)}</option>`;
            }))
            .join('');

        container.innerHTML = `
            <div class="liq-config-card">
                <div class="liq-fields">
                    <label class="liq-field">
                        <span class="liq-field-label">Productora</span>
                        <div class="liq-input-wrap">
                            <svg class="liq-input-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                                <polyline points="9 22 9 12 15 12 15 22"></polyline>
                            </svg>
                            <select class="ar-select liq-select-with-icon" id="liq-productora">
                                ${selectOptions}
                            </select>
                            <svg class="liq-select-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </div>
                    </label>

                    <label class="liq-field">
                        <span class="liq-field-label">Rango de Fechas</span>
                        <div class="liq-input-wrap">
                            <svg class="liq-input-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                            </svg>
                            <input type="text" class="ar-select liq-input liq-input-with-icon" id="liq-rango"
                                   placeholder="Seleccione el rango" readonly value="">
                        </div>
                    </label>

                    <label class="liq-field">
                        <span class="liq-field-label">
                            Días a Descontar <span class="liq-field-hint">(opcional)</span>
                        </span>
                        <div class="liq-input-wrap">
                            <svg class="liq-input-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <line x1="8" y1="12" x2="16" y2="12"></line>
                            </svg>
                            <input type="text" class="ar-select liq-input liq-input-with-icon" id="liq-descuentos"
                                   placeholder="Seleccione fechas a descontar">
                        </div>
                    </label>

                </div>
            </div>

            <div id="liq-config-loader" style="display:none;width:100%;">
                ${appLoaderHtml()}
            </div>
        `;

        this._initPickers();

        const prodSelect = this.$('#liq-productora');
        const syncProdStyle = () => {
            if (prodSelect?.classList?.toggle) {
                prodSelect.classList.toggle('is-placeholder', !prodSelect.value);
            }
        };
        syncProdStyle();

        prodSelect?.addEventListener('change', (e) => {
            this._selectedProductoraId = e.target.value;
            syncProdStyle();
        });
    }

    _initPickers() {
        const inputRango = this.$('#liq-rango');
        const inputDesc = this.$('#liq-descuentos');
        const fp = globalThis.flatpickr;

        if (inputRango && typeof fp === 'function') {
            const locale = (fp.l10ns && fp.l10ns.es) ? 'es' : undefined;

            // Pre-poblar rango si ya existe (modo edición)
            const defaultRango = (this._rango.desde && this._rango.hasta)
                ? [this._rango.desde, this._rango.hasta]
                : undefined;

            this._fpRango = fp(inputRango, {
                mode: 'range',
                dateFormat: 'Y-m-d',
                locale,
                disableMobile: true,
                defaultDate: defaultRango,
                onChange: (fechas) => {
                    if (!fechas.length) return;
                    this._rango = {
                        desde: toISODate(fechas[0]),
                        hasta: toISODate(fechas[fechas.length - 1])
                    };
                    // Actualizar el minDate y maxDate del picker de descuentos
                    this._actualizarRangoDescuentos();
                }
            });

            if (inputDesc) {
                // Pre-poblar días a descontar si ya existen (modo edición)
                const defaultDesc = (this._descuentosFechas && this._descuentosFechas.length)
                    ? [...this._descuentosFechas]
                    : undefined;

                this._fpDescuentos = fp(inputDesc, {
                    mode: 'multiple',
                    dateFormat: 'Y-m-d',
                    locale,
                    disableMobile: true,
                    defaultDate: defaultDesc,
                    minDate: this._rango.desde || '',
                    maxDate: this._rango.hasta || '',
                    onChange: (fechas) => {
                        this._descuentosFechas = fechas.map(toISODate);
                    }
                });
            }
        }
    }

    _actualizarRangoDescuentos() {
        if (!this._fpDescuentos) return;
        const { desde, hasta } = this._rango;
        if (desde && hasta) {
            this._fpDescuentos.set('minDate', desde);
            this._fpDescuentos.set('maxDate', hasta);
        } else {
            this._fpDescuentos.set('minDate', '');
            this._fpDescuentos.set('maxDate', '');
        }
    }

    async _cargarProductoras() {
        try {
            const raw = await this.dataService?.listarProductoras?.();
            if (Array.isArray(raw) && raw.length > 0) {
                this._productoras = raw;
            }
        } catch (err) {
            console.error('[LiquidacionSubView] Error al cargar productoras:', err);
        }

        // NO preseleccionar productora en modo nueva - el usuario debe elegir
        // En modo edición, respetar el _selectedProductoraId ya restaurado
        if (!this._legId) {
            this._selectedProductoraId = '';
        }

        // Actualizar UI inmediatamente si está en el paso de configuración
        if (this._pasoActual === 'config') {
            this._renderPaso();
        }

        // Cargar plantas únicas de master para autocompletado en SEGUNDO PLANO (no bloquea el select)
        this._cargarPlantasMaster();
    }

    async _cargarPlantasMaster() {
        try {
            const masterRows = await Promise.resolve(this.listarMasterUseCase?.execute?.({ tipo: 'TODO', limit: 2000 })).catch(() => []);

            const plantasSet = new Set(this._plantasMaster || []);

            if (Array.isArray(masterRows)) {
                masterRows.forEach(row => {
                    const planta = String(
                        row?.nombre_planta ||
                        row?.nombre ||
                        row?.planta ||
                        row?.PLANTA ||
                        row?.NOMBRE ||
                        row?.Nombre ||
                        row?.Planta ||
                        row?.nombrePlanta ||
                        row?.taller ||
                        row?.proveedor ||
                        ''
                    ).trim().toUpperCase();
                    if (planta && planta !== 'NULL' && planta !== 'UNDEFINED' && planta !== 'N/A' && planta !== '-') {
                        plantasSet.add(planta);
                    }
                });
            }

            // También incluir cualquier planta presente en visitas actuales de liquidación
            (this._visitas || []).forEach(v => {
                const planta = String(v?.planta || '').trim().toUpperCase();
                if (planta && planta !== 'NULL' && planta !== 'UNDEFINED') {
                    plantasSet.add(planta);
                }
            });

            this._plantasMaster = Array.from(plantasSet).filter(Boolean).sort();
            try {
                localStorage.setItem('cache_plantas_catalogo', JSON.stringify(this._plantasMaster));
            } catch (_) { }
        } catch (err) {
            console.error('[LiquidacionSubView] Error al cargar plantas de master:', err);
        }
    }

    _leerRango() {
        if (this._fpRango) {
            const sel = this._fpRango.selectedDates || [];
            if (sel.length >= 2) return { desde: toISODate(sel[0]), hasta: toISODate(sel[sel.length - 1]) };
            if (sel.length === 1) return { desde: toISODate(sel[0]), hasta: toISODate(sel[0]) };
            return { desde: this._rango.desde || '', hasta: this._rango.hasta || '' };
        }
        return { desde: this._rango.desde || '', hasta: this._rango.hasta || '' };
    }

    _leerDescuentos() {
        if (this._fpDescuentos) {
            const sel = this._fpDescuentos.selectedDates || [];
            if (sel.length > 0) return sel.map(d => toISODate(d)).filter(Boolean);
        }
        return this._descuentosFechas || [];
    }

    // ─────────────────────────────────────────────────────────
    //  Iniciar Asistente (Cargar Registros)
    // ─────────────────────────────────────────────────────────
    async _iniciarAsistente() {
        if (this._generando) return;

        const idProductora = this.$('#liq-productora')?.value || this._selectedProductoraId || '';
        const { desde, hasta } = this._leerRango();

        if (!idProductora) {
            Toast.warning('Seleccione la productora para continuar.');
            return;
        }
        if (!desde || !hasta) {
            Toast.warning('Seleccione el rango de fechas.');
            return;
        }
        if (desde > hasta) {
            Toast.warning('El rango de fechas está invertido.');
            return;
        }

        this._selectedProductoraId = idProductora;
        this._rango = { desde, hasta };
        this._descuentosFechas = this._leerDescuentos();
        this._dias = diasDelRango(desde, hasta);

        if (!this._dias.length) {
            Toast.warning('No se encontraron días en el rango seleccionado.');
            return;
        }

        this._generando = true;
        const loader = this.$('#liq-config-loader');
        if (loader) loader.style.display = 'flex';

        try {
            // 1. Consulta Fallback On-Demand (en memoria local, 0 escrituras en BD)
            const fallbackRes = await sincronizarReportesFallback({
                desde,
                hasta,
                productora: idProductora,
                email: this.currentUser?.email || ''
            });

            let registros = fallbackRes?.data || [];

            // 2. Si no vinieron datos de fallback, consultar la BD actual
            if (!registros.length) {
                const res = await this.dataService.listarReportes({
                    desde,
                    hasta,
                    productora: idProductora,
                    rol: this.currentUser?.rol || this.currentUser?.ROL || '',
                    email: this.currentUser?.email || ''
                });
                registros = Array.isArray(res) ? res : (res?.data || []);
            }

            // Nutrir automáticamente el autocompletado de plantas con los reportes traídos
            const plantasSet = new Set(this._plantasMaster || []);
            registros.forEach(r => {
                const p = String(r?.PLANTA || r?.planta || '').trim().toUpperCase();
                if (p && p !== 'N/A' && p !== 'NULL' && p !== '-') plantasSet.add(p);
            });
            this._plantasMaster = Array.from(plantasSet).filter(Boolean).sort();

            const prodObj = this._getProductoraActual();
            const { visitas: visitasHistoricas } = derivarVisitasDeReportes(registros, {
                desde,
                hasta,
                idProductora,
                productoraObj: prodObj,
                descuentos: this._descuentosFechas
            });

            if (this._legId && Array.isArray(this._visitas) && this._visitas.length > 0) {
                // Modo Edición: mapear y fusionar los datos históricos con las visitas de la liquidación guardada
                this._visitas = fusionarVisitasConHistoricos(this._visitas, visitasHistoricas, {
                    desde,
                    hasta,
                    descuentos: this._descuentosFechas
                });
            } else {
                // Modo Creación nueva
                this._visitas = visitasHistoricas;
            }

            this._diaIndex = 0;
            this._diasConfirmados.clear();
            this._origenResumen = 'wizard';
            this._pasoActual = 'wizard';
            this._recalcular();
            this._renderPaso();
        } catch (err) {
            console.error('[LiquidacionSubView] Error al iniciar asistente:', err);
            Toast.error('Error al cargar reportes: ' + (err?.message || err));
        } finally {
            this._generando = false;
            // Vaciar antes de ocultar — libera GPU layers de animaciones en iOS
            if (loader) { loader.innerHTML = ''; loader.style.display = 'none'; }
        }
    }

    _recalcular() {
        const { desde, hasta } = this._rango;
        this._liquidacion = procesarLiquidacion(this._visitas, {
            desde,
            hasta,
            diasDescontados: this._descuentosFechas.length
        });
    }

    _meta() {
        const idProductora = this._selectedProductoraId || '';
        const p = this._productoras.find(x => String(x.id_productora ?? x.nit ?? x.id ?? '') === String(idProductora));
        const u = this.currentUser || {};
        const liq = this._liquidacion;

        return {
            idProductora,
            productora: nombreProductoraCompleto(p) || 'PRODUCTORA',
            auditora: (u.nombre || u.displayName || u.email || '').toUpperCase(),
            cc: String(u.cedula || ''),
            desde: liq?.desde || this._rango.desde,
            hasta: liq?.hasta || this._rango.hasta,
            periodo: formatearPeriodoLargo(liq?.desde || this._rango.desde, liq?.hasta || this._rango.hasta),
            diasDescontados: this._descuentosFechas || []
        };
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 2: Asistente Día a Día (Wizard)
    // ─────────────────────────────────────────────────────────
    _renderPasoWizard(container) {
        const totalDias = this._dias.length;
        const diaActivo = this._dias[this._diaIndex];
        const numDia = this._diaIndex + 1;
        const porcentaje = Math.round((numDia / totalDias) * 100);
        const meta = this._meta();
        const esDiaDescontado = this._descuentosFechas.includes(diaActivo);

        // Visitas para el día activo
        const visitasDelDia = (this._visitas || []).filter(v => v.fecha === diaActivo);

        // Agrupación por línea para el día actual
        const lineasMap = {};
        visitasDelDia.forEach(v => {
            const linea = v.linea || 'OTRO';
            if (!lineasMap[linea]) lineasMap[linea] = [];
            lineasMap[linea].push(v);
        });

        // Pastillas de días para el scroll horizontal
        const dayPillsHtml = this._dias.map((d, idx) => {
            const count = (this._visitas || []).filter(v => v.fecha === d).length;
            const isActive = idx === this._diaIndex;
            const hasVisits = count > 0;
            const isDesc = this._descuentosFechas.includes(d);
            const diaNumLabel = etiquetaDia(d);

            // Superíndice de la pastilla: nº de visitas del día (sin DES).
            // Si el día está descontado o no tiene visitas, no se pinta superíndice.
            let badgeHtml = '';
            if (!isDesc && hasVisits) {
                badgeHtml = `<span class="liq-day-pill-badge" aria-hidden="true">${count}</span>`;
            }

            // El detalle va en el tooltip: el superíndice es decorativo.
            const tooltip = [
                formatearDiaCompleto(d),
                hasVisits ? `${count} ${count === 1 ? 'visita' : 'visitas'}` : '',
                isDesc ? 'DESCONTADO' : ''
            ].filter(Boolean).join(' · ');

            return `
                <div class="liq-day-pill ${isActive ? 'active' : ''} ${hasVisits ? 'has-visits' : ''} ${isDesc ? 'is-discounted' : ''}"
                     data-index="${idx}" title="${this._esc(tooltip)}">
                    ${badgeHtml}
                    <span class="liq-day-pill-num">${diaNumLabel}</span>
                </div>
            `;
        }).join('');

        // Contenido de visitas del día
        let contenidoHtml = '';
        if (esDiaDescontado) {
            contenidoHtml = `
                <div class="liq-discount-banner">
                    <div class="liq-discount-icon">
                        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2">
                            <circle cx="12" cy="12" r="10"></circle>
                            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
                        </svg>
                    </div>
                    <div class="liq-discount-info">
                        <h4>Día Descontado de la Liquidación</h4>
                        <p>Esta fecha fue seleccionada como día de descuento. No se contabilizan ni se permite agregar registros en este día.</p>
                    </div>
                </div>
            `;
        } else if (visitasDelDia.length === 0) {
            contenidoHtml = `
                <div class="liq-empty-day">
                    <div class="liq-empty-day-icon">
                        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="10"></circle>
                            <line x1="12" y1="8" x2="12" y2="12"></line>
                            <line x1="12" y1="16" x2="12.01" y2="16"></line>
                        </svg>
                    </div>
                    <p class="liq-empty-day-title">Sin visitas este día</p>
                    <p class="liq-empty-day-desc">No se encontraron reportes registrados para esta fecha.</p>
                    <button class="liq-btn-add-inline" id="liq-btn-add-empty" type="button">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                        Agregar Planta / Taller a este día
                    </button>
                </div>
            `;
        } else {
            const totalOpsDia = visitasDelDia.reduce((sum, v) => sum + (Number(v.total_ops ?? v.ops?.length ?? 0) || 0), 0);

            const gruposHtml = Object.keys(lineasMap).map(linea => {
                const items = lineasMap[linea];
                const totalOpsLinea = items.reduce((sum, v) => sum + (Number(v.total_ops ?? v.ops?.length ?? 0) || 0), 0);

                const itemsHtml = items.map(v => {
                    const opsCount = Number(v.total_ops ?? v.ops?.length ?? 0) || 0;
                    const opsTexto = opsCount > 0 ? ` - ${opsCount} ${opsCount === 1 ? 'Op' : "Op's"}` : '';
                    const opsList = Array.isArray(v.ops) ? v.ops : [];
                    const opsTooltip = opsList.length > 0 ? `OPs: ${opsList.join(', ')}` : '';

                    return `
                    <div class="liq-item-planta" data-planta="${this._esc(v.planta)}" data-fecha="${this._esc(v.fecha)}" style="cursor:pointer;">
                        <div class="liq-item-main">
                            <span class="liq-item-nombre">${this._esc(v.planta)}</span>
                            <div class="liq-item-tags">
                                <span class="liq-chip-linea" title="${this._esc(opsTooltip)}">${this._esc(v.linea)}${this._esc(opsTexto)}</span>
                                ${v.origen === 'manual' ? '<span class="liq-badge-manual">Manual</span>' : ''}
                            </div>
                        </div>
                        <div class="liq-item-actions">
                            <button class="liq-btn-icon-action btn-edit-planta" data-planta="${this._esc(v.planta)}" data-fecha="${this._esc(v.fecha)}" type="button" title="Editar registro" aria-label="Editar">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events:none;">
                                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                </svg>
                            </button>
                            <button class="liq-btn-icon-action delete" data-delete-planta="${this._esc(v.planta)}" data-delete-fecha="${this._esc(v.fecha)}" type="button" title="Quitar visita" aria-label="Eliminar">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events:none;">
                                    <polyline points="3 6 5 6 21 6"></polyline>
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                </svg>
                            </button>
                        </div>
                    </div>
                `;
                }).join('');

                return `
                    <div class="liq-group-card">
                        <div class="liq-group-card-header">
                            <span class="liq-group-card-title">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
                                    <polyline points="2 17 12 22 22 17"></polyline>
                                    <polyline points="2 12 12 17 22 12"></polyline>
                                </svg>
                                Línea: ${this._esc(linea)}
                            </span>
                            <span class="liq-group-card-badge">${items.length} ${items.length === 1 ? 'visita' : 'visitas'}${totalOpsLinea > 0 ? ` · ${totalOpsLinea} OPs` : ''}</span>
                        </div>
                        ${itemsHtml}
                    </div>
                `;
            }).join('');

            contenidoHtml = `
                <div class="liq-day-action-header">
                    <span>${visitasDelDia.length} ${visitasDelDia.length === 1 ? 'visita' : 'visitas'}${totalOpsDia > 0 ? ` · ${totalOpsDia} OPs` : ''} este día</span>
                    <button class="liq-btn-add-inline" id="liq-btn-add-day" type="button">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                        Agregar Planta
                    </button>
                </div>
                ${gruposHtml}
            `;
        }

        const ctaHtml = '';

        const doc = globalThis.document;
        const wizardEl = container.querySelector ? container.querySelector('.liq-wizard') : null;
        if (wizardEl && container.innerHTML && container.innerHTML.includes('liq-wizard')) {
            // Actualización reactiva in-place: evita destruir el carrusel y reiniciar el scroll a 0
            const titleEl = wizardEl.querySelector('.liq-step-title');
            if (titleEl) {
                titleEl.textContent = formatearDiaCompleto(diaActivo);
                titleEl.style.color = esDiaDescontado ? '#b91c1c' : '';
            }

            const progFill = wizardEl.querySelector('.liq-progress-fill');
            if (progFill) {
                progFill.style.width = `${porcentaje}%`;
                progFill.style.background = esDiaDescontado ? '#dc2626' : '';
            }

            // Actualizar pastillas reactivamente (badges y estado activo)
            this._dias.forEach((d, idx) => {
                const pill = wizardEl.querySelector(`.liq-day-pill[data-index="${idx}"]`);
                if (!pill) return;
                const count = (this._visitas || []).filter(v => v.fecha === d).length;
                const hasVisits = count > 0;
                const isDesc = this._descuentosFechas.includes(d);
                const isActive = idx === this._diaIndex;

                pill.className = `liq-day-pill ${isActive ? 'active' : ''} ${hasVisits ? 'has-visits' : ''} ${isDesc ? 'is-discounted' : ''}`;

                let badgeEl = pill.querySelector ? pill.querySelector('.liq-day-pill-badge') : null;
                if (!isDesc && hasVisits) {
                    if (badgeEl) {
                        badgeEl.textContent = count;
                    } else if (doc?.createElement) {
                        badgeEl = doc.createElement('span');
                        badgeEl.className = 'liq-day-pill-badge';
                        badgeEl.setAttribute('aria-hidden', 'true');
                        badgeEl.textContent = count;
                        if (typeof pill.prepend === 'function') {
                            pill.prepend(badgeEl);
                        } else if (typeof pill.appendChild === 'function') {
                            pill.appendChild(badgeEl);
                        }
                    }
                } else if (badgeEl) {
                    if (typeof badgeEl.remove === 'function') {
                        badgeEl.remove();
                    } else if (badgeEl.parentNode?.removeChild) {
                        badgeEl.parentNode.removeChild(badgeEl);
                    }
                }
            });

            // Actualizar contenido del día
            const contentEl = wizardEl.querySelector('.liq-day-content');
            if (contentEl) {
                contentEl.innerHTML = `${contenidoHtml}${ctaHtml}`;
            }

            // Centrar suavemente la pastilla activa cancelando animaciones previas para máxima fluidez
            if (this._scrollRafId) {
                (globalThis.cancelAnimationFrame || clearTimeout)(this._scrollRafId);
            }
            const raf = globalThis.requestAnimationFrame || ((cb) => setTimeout(cb, 0));
            this._scrollRafId = raf(() => {
                const activePill = wizardEl.querySelector ? wizardEl.querySelector(`.liq-day-pill[data-index="${this._diaIndex}"]`) : null;
                const carousel = wizardEl.querySelector ? wizardEl.querySelector('#liq-days-carousel') : null;
                if (activePill && carousel) {
                    const pillLeft = activePill.offsetLeft || 0;
                    const pillWidth = activePill.offsetWidth || 56;
                    const carouselWidth = carousel.offsetWidth || 300;
                    const targetScroll = pillLeft - (carouselWidth / 2) + (pillWidth / 2);
                    if (typeof carousel.scrollTo === 'function') {
                        carousel.scrollTo({ left: targetScroll, behavior: 'smooth' });
                    } else {
                        carousel.scrollLeft = targetScroll;
                    }
                }
            });

            this._bindWizardEvents(container, diaActivo, esDiaDescontado);
            return;
        }

        container.innerHTML = `
            <div class="liq-wizard">
                <div class="liq-stepper-card">
                    <h2 class="liq-step-title" style="${esDiaDescontado ? 'color:#b91c1c;' : ''}">
                        ${this._esc(formatearDiaCompleto(diaActivo))}
                    </h2>
                    <p class="liq-step-sub">
                        <strong>${this._esc(meta.productora)}</strong>
                    </p>

                    <div class="liq-progress-track">
                        <div class="liq-progress-fill" style="width: ${porcentaje}%; ${esDiaDescontado ? 'background:#dc2626;' : ''}"></div>
                    </div>

                    <div class="liq-days-scroll" id="liq-days-carousel">
                        ${dayPillsHtml}
                    </div>
                </div>

                <div class="liq-day-content">
                    ${contenidoHtml}
                    ${ctaHtml}
                </div>
            </div>
        `;

        if (this._scrollRafId) {
            (globalThis.cancelAnimationFrame || clearTimeout)(this._scrollRafId);
        }
        const raf = globalThis.requestAnimationFrame || ((cb) => setTimeout(cb, 0));
        this._scrollRafId = raf(() => {
            const activePill = container.querySelector ? container.querySelector('.liq-day-pill.active') : null;
            const carousel = container.querySelector ? container.querySelector('#liq-days-carousel') : null;
            if (activePill && carousel) {
                const pillLeft = activePill.offsetLeft || 0;
                const pillWidth = activePill.offsetWidth || 56;
                const carouselWidth = carousel.offsetWidth || 300;
                carousel.scrollLeft = pillLeft - (carouselWidth / 2) + (pillWidth / 2);
            }
        });

        this._bindWizardEvents(container, diaActivo, esDiaDescontado);
    }

    /**
     * Confirma el día activo y avanza al siguiente; en el último día recalcula
     * y abre la Plantilla / Resumen Final.
     */
    _confirmarDia(diaActivo) {
        this._diasConfirmados.add(diaActivo);
        if (this._diaIndex < this._dias.length - 1) {
            this._diaIndex++;
        } else {
            this._recalcular();
            this._pasoActual = 'resumen';
        }
        this._renderPaso();
    }

    _bindWizardEvents(container, diaActivo, esDiaDescontado) {
        // Delegación de eventos en el carrusel para máxima fluidez y evitar acumulación de listeners
        const carousel = container.querySelector ? container.querySelector('#liq-days-carousel') : null;
        if (carousel && !carousel._boundPills) {
            carousel._boundPills = true;
            carousel.addEventListener('click', (e) => {
                const pill = e.target?.closest ? e.target.closest('.liq-day-pill') : null;
                if (!pill) return;
                const idx = Number(pill.dataset?.index ?? pill.datasetIndex);
                if (!isNaN(idx) && idx >= 0 && idx < this._dias.length && idx !== this._diaIndex) {
                    this._diaIndex = idx;
                    this._renderPaso();
                }
            });
        }

        // Respaldo de navegación directa por pastilla (para tests/DOM simulados sin event bubbling)
        container.querySelectorAll?.('.liq-day-pill').forEach(pill => {
            if (!pill._boundDirect) {
                pill._boundDirect = true;
                pill.addEventListener('click', () => {
                    const idx = Number(pill.dataset?.index ?? pill.datasetIndex);
                    if (!isNaN(idx) && idx >= 0 && idx < this._dias.length && idx !== this._diaIndex) {
                        this._diaIndex = idx;
                        this._renderPaso();
                    }
                });
            }
        });

        // (CTA de confirmación eliminado — se avanza con el chevron del header)

        if (!esDiaDescontado) {
            // Agregar planta / línea en el día activo
            const btnAdd = container.querySelector ? container.querySelector('#liq-btn-add-day') : null;
            if (btnAdd && !btnAdd._boundAdd) {
                btnAdd._boundAdd = true;
                btnAdd.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this._abrirSheetAgregar(diaActivo);
                });
            }
            const btnEmpty = container.querySelector ? container.querySelector('#liq-btn-add-empty') : null;
            if (btnEmpty && !btnEmpty._boundEmpty) {
                btnEmpty._boundEmpty = true;
                btnEmpty.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this._abrirSheetAgregar(diaActivo);
                });
            }
        }

        // Editar al hacer click en la tarjeta de la planta
        container.querySelectorAll?.('.liq-item-planta').forEach(card => {
            if (!card._boundEdit) {
                card._boundEdit = true;
                card.addEventListener('click', (e) => {
                    if (e.target?.closest?.('[data-delete-planta]')) return;
                    const planta = card.dataset?.planta;
                    const fecha = card.dataset?.fecha || diaActivo;
                    if (planta) {
                        this._abrirSheetEditar(planta, fecha);
                    }
                });
            }
        });

        // Eliminar visita específica de este día
        container.querySelectorAll?.('[data-delete-planta]').forEach(btn => {
            if (!btn._boundDelete) {
                btn._boundDelete = true;
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const planta = btn.dataset?.deletePlanta;
                    const fecha = btn.dataset?.deleteFecha || diaActivo;
                    if (!planta) return;
                    this._visitas = quitarVisita(this._visitas, planta, fecha).visitas;
                    this._recalcular();
                    Toast.info(`Visita de "${planta}" quitada.`);
                    this._renderPaso();
                });
            }
        });
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 3: Pantalla de Resumen Final y Plantilla
    // ─────────────────────────────────────────────────────────
    _renderPasoResumen(container) {
        this._recalcular();
        const meta = this._meta();
        const liq = this._liquidacion || {};
        const lineasKeys = Object.keys(liq.lineas || {});

        const totalValor = liq.totales?.valor || 0;
        const totalVisitas = liq.totales?.visitas || 0;
        const totalPlantas = liq.totales?.plantas || 0;
        const totalOps = liq.totales?.ops || 0;
        const totalDescuentosDias = liq.descuentos?.dias || 0;

        const u = this.currentUser || {};
        let auditoraNombre = u.nombre || u.displayName || u.nombre_auditora || '';
        if (!auditoraNombre && u.email) {
            auditoraNombre = u.email.split('@')[0];
        }
        auditoraNombre = auditoraNombre.trim();

        const formatRango = (desde, hasta) => {
            if (!desde && !hasta) return '—';
            const fmt = (iso) => {
                if (!iso) return '';
                const [y, m, d] = String(iso).split('T')[0].split('-');
                const fecha = new Date(+y, +m - 1, +d);
                return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
            };
            const fDesde = fmt(desde);
            const fHasta = fmt(hasta);
            const anio = hasta ? String(hasta).split('-')[0] : (desde ? String(desde).split('-')[0] : '');
            if (fDesde && fHasta) return `${fDesde} – ${fHasta} ${anio}`;
            return fDesde || fHasta || '—';
        };
        const periodoTexto = formatRango(liq?.desde || this._rango.desde, liq?.hasta || this._rango.hasta);

        const formatDiaDesc = (iso) => {
            try {
                const [y, m, d] = String(iso).split('T')[0].split('-');
                const dt = new Date(+y, +m - 1, +d);
                return dt.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
            } catch (_) { return iso; }
        };
        const descFechasTexto = (this._descuentosFechas || []).map(formatDiaDesc).join(', ');

        // Filas del desglose por línea
        const desgloseFilas = lineasKeys.map(linea => {
            const ldata = liq.lineas[linea];
            return `
                <tr>
                    <td><strong style="color:#0f172a;">${this._esc(linea)}</strong></td>
                    <td class="num" style="text-align:center;">${ldata.totales.visitas}</td>
                    <td class="num" style="text-align:center;">${ldata.totales.ops || 0}</td>
                    <td class="num" style="text-align:right;">${formatearPesos(ldata.totales.valor)}</td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div class="liq-resumen-screen">
                <div class="liq-resumen-card">
                    <div class="liq-resumen-header">
                        <h2 class="liq-resumen-prod">${this._esc(meta.productora)}</h2>
                        ${auditoraNombre ? `<span class="liq-resumen-meta-item">${this._esc(auditoraNombre)}</span>` : ''}
                    </div>

                    <div class="liq-resumen-total-hero">
                        <span class="liq-resumen-total-label">Total a Pagar</span>
                        <span class="liq-resumen-total-val">${formatearPesos(totalValor)}</span>
                    </div>

                    <div class="liq-resumen-kpi-row">
                        <div class="liq-resumen-kpi-item">
                            <span class="liq-resumen-kpi-val">${totalPlantas}</span>
                            <span class="liq-resumen-kpi-lbl">Plantas</span>
                        </div>
                        <div class="liq-resumen-kpi-item">
                            <span class="liq-resumen-kpi-val">${totalVisitas}</span>
                            <span class="liq-resumen-kpi-lbl">Visitas</span>
                        </div>
                        <div class="liq-resumen-kpi-item">
                            <span class="liq-resumen-kpi-val">${totalOps}</span>
                            <span class="liq-resumen-kpi-lbl">Órdenes</span>
                        </div>
                    </div>

                    ${totalDescuentosDias > 0 ? `
                        <div class="liq-resumen-descuento-alert">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="12" cy="12" r="10"></circle>
                                <line x1="12" y1="8" x2="12" y2="12"></line>
                                <line x1="12" y1="16" x2="12.01" y2="16"></line>
                            </svg>
                            <span><strong>Día${this._descuentosFechas.length > 1 ? 's' : ''} descontado${this._descuentosFechas.length > 1 ? 's' : ''}:</strong> ${this._esc(descFechasTexto)} (${formatearPesos(liq.descuentos?.valor || 0)})</span>
                        </div>
                    ` : ''}

                    <div class="liq-resumen-section">
                        <div class="liq-resumen-section-header">
                            <span class="liq-resumen-meta-item">Periodo: ${this._esc(periodoTexto)}</span>
                        </div>
                        <div class="liq-breakdown-wrapper">
                            <table class="liq-breakdown-table">
                                <thead>
                                    <tr>
                                        <th style="text-align:left;">Línea</th>
                                        <th style="text-align:center;">Visitas</th>
                                        <th style="text-align:center;">Órdenes</th>
                                        <th style="text-align:right;">Valor</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${desgloseFilas || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:16px;">Sin registros</td></tr>'}
                                    <tr class="total">
                                        <td><strong>TOTAL</strong></td>
                                        <td class="num" style="text-align:center;">${totalVisitas}</td>
                                        <td class="num" style="text-align:center;">${totalOps}</td>
                                        <td class="num" style="text-align:right;">${formatearPesos(totalValor)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

            </div>
        `;
    }

    // ─────────────────────────────────────────────────────────
    //  Sheets Táctiles Móviles (Bottom Sheets)
    // ─────────────────────────────────────────────────────────
    _cerrarSheet() {
        if (this._backdropEl) {
            this._backdropEl.classList.remove('open');
        }
        if (this._sheetEl) {
            this._sheetEl.classList.remove('open');
        }
        const b = this._backdropEl;
        const s = this._sheetEl;
        this._backdropEl = null;
        this._sheetEl = null;
        setTimeout(() => {
            try { b?.remove?.(); } catch (_) { /* noop */ }
            try { s?.remove?.(); } catch (_) { /* noop */ }
        }, 280);
    }

    _abrirSheet(html) {
        this._cerrarSheet();
        const doc = globalThis.document;
        if (!doc?.createElement) return null;

        const backdrop = doc.createElement('div');
        backdrop.className = 'p-backdrop';
        backdrop.addEventListener('click', (e) => {
            e.stopPropagation();
            this._cerrarSheet();
        });

        const sheet = doc.createElement('div');
        sheet.className = 'p-sheet';
        sheet.innerHTML = html;

        sheet.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        sheet.querySelector('.p-sheet-handle')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this._cerrarSheet();
        });

        try {
            doc.body?.appendChild?.(backdrop);
            doc.body?.appendChild?.(sheet);
        } catch (_) { return null; }

        this._backdropEl = backdrop;
        this._sheetEl = sheet;

        const raf = globalThis.requestAnimationFrame || ((cb) => setTimeout(cb, 0));
        raf(() => {
            backdrop.classList.add('open');
            sheet.classList.add('open');
        });

        return sheet;
    }

    _abrirSheetAgregar(diaPorDefecto = '') {
        let diaTarget = diaPorDefecto || this._dias[this._diaIndex] || this._rango.desde;
        if (this._descuentosFechas.includes(diaTarget)) {
            const primerNoDesc = this._dias.find(d => !this._descuentosFechas.includes(d));
            if (!primerNoDesc) {
                Toast.warning('Todos los días del rango están descontados.');
                return;
            }
            diaTarget = primerNoDesc;
        }

        const prodObj = this._getProductoraActual();
        const lineas = obtenerLineasDeProductora(prodObj);
        const esLineaUnica = lineas.length === 1;
        const lineaFija = lineas[0];

        // Campo de línea: Si es fija, no pregunta (se muestra como etiqueta fija)
        const campoLineaHtml = esLineaUnica
            ? `<div class="p-field">
                   <div class="p-field-label">Línea</div>
                   <div style="font-size:14px; font-weight:800; color:#1e293b; padding:6px 0; display:flex; align-items:center; gap:6px;">
                       <span class="liq-chip-linea" style="font-size:12px; padding:4px 10px;">${this._esc(lineaFija)}</span>
                       <small style="color:#64748b; font-weight:normal;">(Línea fija de la productora)</small>
                   </div>
               </div>`
            : `<div class="p-field">
                   <div class="p-field-label">Línea de Producción</div>
                   <select class="p-field-select" id="liq-sheet-linea">
                       ${lineas.map(l => `<option value="${this._esc(l)}">${this._esc(l)}</option>`).join('')}
                   </select>
               </div>`;

        const sheet = this._abrirSheet(`
            <div class="p-sheet-handle"></div>
            <div class="p-sheet-head">
                <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#3b82f6,#2563eb);">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                </div>
                <div>
                    <p class="p-sheet-name">Agregar Visita</p>
                    <p class="p-sheet-email">Asigne la planta o taller para este día</p>
                </div>
            </div>

            <div class="p-sheet-form">
                <div class="p-field">
                    <div class="p-field-label">Nombre de la Planta / Taller</div>
                    <div class="liq-planta-input-wrapper">
                        <input class="p-field-input" type="text" id="liq-sheet-planta" placeholder="Buscar o escribir planta..." autocomplete="off">
                        <div id="liq-planta-suggestions" class="liq-planta-dropdown" style="display:none;"></div>
                    </div>
                </div>

                ${campoLineaHtml}

                <div class="p-field">
                    <div class="p-field-label">Día de la Visita</div>
                    <select class="p-field-select" id="liq-sheet-dia">
                        ${this._dias.map(d => {
            const isDesc = this._descuentosFechas.includes(d);
            return `<option value="${d}"${isDesc ? ' disabled style="color:#94a3b8;"' : ''}${d === diaTarget ? ' selected' : ''}>
                                ${this._esc(formatearDiaCompleto(d))}${isDesc ? ' ⛔ (DÍA DESCONTADO)' : ''}
                            </option>`;
        }).join('')}
                    </select>
                </div>
            </div>

            <div class="p-sheet-actions">
                <button class="p-btn-secondary" id="liq-sheet-cancelar" type="button">Cancelar</button>
                <button class="p-btn-primary" id="liq-sheet-guardar" type="button">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"></line>
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    <span>Agregar Visita</span>
                </button>
            </div>
        `);

        if (!sheet) return;

        sheet.querySelector('#liq-sheet-cancelar')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this._cerrarSheet();
        });
        sheet.querySelector('#liq-sheet-guardar')?.addEventListener('click', (e) => {
            e.stopPropagation();
            const planta = sheet.querySelector('#liq-sheet-planta')?.value || '';
            const linea = esLineaUnica ? lineaFija : (sheet.querySelector('#liq-sheet-linea')?.value || lineaFija);
            const dia = sheet.querySelector('#liq-sheet-dia')?.value || '';

            if (!planta.trim()) {
                Toast.warning('Escriba el nombre de la planta.');
                return;
            }

            if (this._descuentosFechas.includes(dia)) {
                Toast.warning('No se puede registrar visitas en un día descontado.');
                return;
            }

            const { visitas, movimiento } = agregarVisita(
                this._visitas,
                { planta, linea, fecha: dia },
                { descuentos: this._descuentosFechas }
            );

            if (movimiento === 'descontado') {
                Toast.warning('Este día está descontado de la liquidación.');
                return;
            }
            if (movimiento === 'invalida') {
                Toast.warning('Datos incompletos.');
                return;
            }

            this._visitas = visitas;
            this._cerrarSheet();
            this._recalcular();
            Toast.success(movimiento === 'creada' ? 'Visita agregada.' : 'Visita actualizada.');
            this._renderPaso();
        });

        // Autocompletado interactivo con filtrado dinámico de plantas
        const plantaInput = sheet.querySelector('#liq-sheet-planta');
        const suggBox = sheet.querySelector('#liq-planta-suggestions');

        const renderSuggs = (query = '') => {
            if (!suggBox) return;
            const q = (query || '').trim().toUpperCase();
            const filtradas = q === ''
                ? this._plantasMaster
                : this._plantasMaster.filter(p => p.toUpperCase().includes(q));

            if (filtradas.length === 0) {
                if (q !== '') {
                    suggBox.innerHTML = `
                        <div class="liq-planta-item is-new" data-val="${this._esc(q)}">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                            </svg>
                            <span>Usar "<strong>${this._esc(q)}</strong>" (nueva planta)</span>
                        </div>
                    `;
                    suggBox.style.display = 'block';
                } else {
                    suggBox.style.display = 'none';
                    return;
                }
            } else {
                suggBox.innerHTML = filtradas.slice(0, 30).map(p => `
                    <div class="liq-planta-item" data-val="${this._esc(p)}">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                            <polyline points="9 22 9 12 15 12 15 22"></polyline>
                        </svg>
                        <span>${this._esc(p)}</span>
                    </div>
                `).join('');
                suggBox.style.display = 'block';
            }

            suggBox.querySelectorAll('.liq-planta-item').forEach(item => {
                const selectVal = () => {
                    const val = item.dataset.val;
                    if (val) {
                        plantaInput.value = val;
                        suggBox.style.display = 'none';
                    }
                };
                item.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    selectVal();
                });
                item.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    selectVal();
                });
            });
        };

        if (this._plantasMaster.length === 0) {
            this._cargarPlantasMaster().then(() => {
                if (sheet?.contains?.(plantaInput) && globalThis.document?.activeElement === plantaInput) {
                    renderSuggs(plantaInput.value);
                }
            });
        }

        if (plantaInput) {
            plantaInput.addEventListener('focus', () => {
                renderSuggs(plantaInput.value);
            });
            plantaInput.addEventListener('click', () => {
                renderSuggs(plantaInput.value);
            });
            plantaInput.addEventListener('input', (e) => {
                renderSuggs(e.target.value);
            });
            plantaInput.addEventListener('blur', () => {
                setTimeout(() => {
                    if (suggBox) suggBox.style.display = 'none';
                }, 200);
            });
        }
    }

    _abrirSheetEditar(plantaNombre, fechaActual = '') {
        const visita = (this._visitas || []).find(v =>
            normalizarNombrePlanta(v?.planta) === normalizarNombrePlanta(plantaNombre) &&
            (!fechaActual || v?.fecha === fechaActual)
        );
        if (!visita) return;

        const prodObj = this._getProductoraActual();
        const lineas = obtenerLineasDeProductora(prodObj);
        const esLineaUnica = lineas.length === 1;
        const lineaFija = lineas[0];
        const fechaOriginal = visita.fecha;

        // Campo de línea en edición
        const campoLineaHtml = esLineaUnica
            ? `<div class="p-field">
                   <div class="p-field-label">Línea</div>
                   <div style="font-size:14px; font-weight:800; color:#1e293b; padding:6px 0; display:flex; align-items:center; gap:6px;">
                       <span class="liq-chip-linea" style="font-size:12px; padding:4px 10px;">${this._esc(visita.linea || lineaFija)}</span>
                   </div>
               </div>`
            : `<div class="p-field">
                   <div class="p-field-label">Línea de Producción</div>
                   <select class="p-field-select" id="liq-sheet-linea">
                       ${lineas.map(l => `<option value="${this._esc(l)}"${l === visita.linea ? ' selected' : ''}>${this._esc(l)}</option>`).join('')}
                   </select>
               </div>`;

        const sheet = this._abrirSheet(`
            <div class="p-sheet-handle"></div>
            <div class="p-sheet-head">
                <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#0284c7,#2563eb);">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                        <polyline points="9 22 9 12 15 12 15 22"></polyline>
                    </svg>
                </div>
                <div style="min-width:0;">
                    <p class="p-sheet-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(visita.planta)}</p>
                    <p class="p-sheet-email">${visita.origen === 'manual' ? 'Registro Manual' : 'Registro de Reporte'}</p>
                </div>
            </div>

            <div class="p-sheet-form">
                ${campoLineaHtml}

                <div class="p-field">
                    <div class="p-field-label">Día de la Visita</div>
                    <select class="p-field-select" id="liq-sheet-dia">
                        ${this._dias.map(d => {
            const isDesc = this._descuentosFechas.includes(d);
            return `<option value="${d}"${isDesc ? ' disabled style="color:#94a3b8;"' : ''}${d === visita.fecha ? ' selected' : ''}>
                                ${this._esc(formatearDiaCompleto(d))}${isDesc ? ' ⛔ (DÍA DESCONTADO)' : ''}
                            </option>`;
        }).join('')}
                    </select>
                </div>
            </div>

            <div class="p-sheet-actions">
                <button class="p-btn-danger" id="liq-sheet-quitar" type="button">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                    <span>Quitar</span>
                </button>
                <button class="p-btn-primary" id="liq-sheet-guardar" type="button">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span>Guardar</span>
                </button>
            </div>
        `);

        if (!sheet) return;

        sheet.querySelector('#liq-sheet-quitar')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this._visitas = quitarVisita(this._visitas, visita.planta, fechaOriginal).visitas;
            this._cerrarSheet();
            this._recalcular();
            Toast.info('Visita quitada.');
            this._renderPaso();
        });

        sheet.querySelector('#liq-sheet-guardar')?.addEventListener('click', (e) => {
            e.stopPropagation();
            const linea = esLineaUnica ? lineaFija : (sheet.querySelector('#liq-sheet-linea')?.value || visita.linea || lineaFija);
            const diaNuevo = sheet.querySelector('#liq-sheet-dia')?.value || '';

            if (this._descuentosFechas.includes(diaNuevo)) {
                Toast.warning('No se puede mover la visita a un día descontado.');
                return;
            }

            this._visitas = cambiarLineaVisita(this._visitas, visita.planta, fechaOriginal, linea).visitas;
            const resDia = cambiarDiaVisita(this._visitas, visita.planta, fechaOriginal, diaNuevo, { descuentos: this._descuentosFechas });
            if (resDia.movimiento === 'descontado') {
                Toast.warning('No se puede mover la visita a un día descontado.');
                return;
            }
            this._visitas = resDia.visitas;

            this._cerrarSheet();
            this._recalcular();
            Toast.success('Visita actualizada.');
            this._renderPaso();
        });
    }

    // ─────────────────────────────────────────────────────────
    //  Guardar e Imprimir
    // ─────────────────────────────────────────────────────────
    _payloadGuardar() {
        const { desde, hasta } = this._rango;
        const idProductora = this._selectedProductoraId || '';
        const meta = this._meta();
        const liq = this._liquidacion || {};

        // Determinar estado:
        // - Si no es edición (nueva): 'PENDIENTE'
        // - Si es edición y el estado era 'RECHAZADA':
        //   Solo cambia a 'PENDIENTE' si realmente hubo cambios en productora, rango, descuentos o visitas.
        //   Si no hubo ningún cambio, permanece en 'RECHAZADA'.
        // - Si es edición y estaba en 'PENDIENTE': se mantiene 'PENDIENTE'.
        let estado = 'PENDIENTE';
        if (this._legId && this._estadoOriginal) {
            if (this._estadoOriginal === 'RECHAZADA') {
                const snapshotActual = JSON.stringify({
                    id_productora: String(idProductora),
                    desde: desde || '',
                    hasta: hasta || '',
                    descuentos: (this._descuentosFechas || []).slice().sort(),
                    visitas: (this._visitas || []).map(v => ({
                        planta: String(v?.planta || '').trim(),
                        linea: String(v?.linea || '').trim(),
                        fecha: String(v?.fecha || '').trim()
                    })).sort((a, b) => (a.fecha + a.planta).localeCompare(b.fecha + b.planta))
                });
                const huboCambios = snapshotActual !== this._snapshotOriginal;
                estado = huboCambios ? 'PENDIENTE' : 'RECHAZADA';
            } else {
                estado = this._estadoOriginal;
            }
        }

        const payload = {
            productora: String(meta.productora || idProductora).trim().toUpperCase(),
            id_productora: idProductora,
            nombre_auditora: meta.auditora || '',
            cc: meta.cc || '',
            correo: this.currentUser?.email || '',
            desde,
            hasta,
            periodo: meta.periodo || '',
            descuentos: this._descuentosFechas || [],
            visitas: Number(liq.totales?.visitas || 0),
            plantas: Number(liq.totales?.plantas || 0),
            ops: Number(liq.totales?.ops || 0),
            valor: Math.round(liq.totales?.valor || 0),
            estado,
            tipo: 'RODAMIENTO',
            detalle: this._visitas || [],
            updated_at: new Date().toISOString()
        };

        // Si hay un id existente, lo incluimos para hacer upsert (actualizar)
        if (this._legId) payload.id = this._legId;

        return payload;
    }

    async _guardar() {
        if (!this._liquidacion) {
            Toast.warning('Primero procese la liquidación.');
            return;
        }

        try {
            const payload = this._payloadGuardar();
            const esActualizacion = !!this._legId;
            const res = await this.dataService?.guardarLiquidacion?.(payload);
            const idResultado = res?.data?.id || res?.id || this._legId || '';
            if (esActualizacion) {
                if (this._estadoOriginal === 'RECHAZADA' && payload.estado === 'PENDIENTE') {
                    Toast.success('Liquidación actualizada y enviada nuevamente como Pendiente.');
                } else {
                    Toast.success('Liquidación actualizada correctamente.');
                }
            } else {
                Toast.success(idResultado ? `Liquidación ${idResultado} guardada correctamente.` : 'Liquidación guardada correctamente.');
            }
            // Siempre volver a la lista de tarjetas con los datos recargados
            this._visitas = [];
            this._liquidacion = null;
            this._descuentosFechas = [];
            this._rango = { desde: '', hasta: '' };
            this._dias = [];
            this._selectedProductoraId = '';
            this._legId = null;
            this._estadoOriginal = null;
            this._snapshotOriginal = null;
            this._origenResumen = null;
            this._pasoActual = 'historia';
            this._renderPaso();
            this._cargarLegalizaciones();
        } catch (err) {
            console.error('[LiquidacionSubView] Error al guardar:', err);
            Toast.error('No se pudo guardar: ' + (err?.message || err));
        }
    }

    _imprimir() {
        if (!this._liquidacion) {
            Toast.warning('Primero procese la liquidación.');
            return;
        }

        try {
            const datos = {
                liquidacion: this._liquidacion,
                meta: this._meta(),
                visitas: this._visitas
            };
            globalThis.localStorage?.setItem?.('printLiquidacionRodamiento', JSON.stringify(datos));
        } catch (err) {
            console.error('[LiquidacionSubView] Error en localStorage:', err);
        }

        try {
            globalThis.open?.('reports/rodamiento.html', '_blank');
        } catch (_) { /* noop */ }
    }

    _esc(v) {
        return String(v ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    // ─────────────────────────────────────────────────────────
    //  Botones de tarjeta: Ver / Editar / Enviar (Historia)
    // ─────────────────────────────────────────────────────────

    /**
     * Editar en Wizard: Restaura los datos de la liquidación guardada y navega
     * directamente a la visualización de los días (wizard), tal como liq-btn-review-days.
     */
    _editarEnWizard(leg) {
        try {
            this._origenResumen = 'wizard';
            this._legId = leg.id || null; // Guardar id para actualizar en lugar de crear nuevo
            this._estadoOriginal = (leg.estado || 'PENDIENTE').toUpperCase();

            // Parsear detalle (visitas)
            let detalle = leg.detalle;
            if (typeof detalle === 'string') {
                try { detalle = JSON.parse(detalle); } catch (_) { detalle = []; }
            }
            this._visitas = Array.isArray(detalle) ? detalle : [];

            // Parsear descuentos
            let descuentos = leg.descuentos;
            if (typeof descuentos === 'string') {
                try { descuentos = JSON.parse(descuentos); } catch (_) { descuentos = []; }
            }
            this._descuentosFechas = Array.isArray(descuentos) ? descuentos : [];

            // Restaurar rango
            this._rango = { desde: leg.desde || '', hasta: leg.hasta || '' };
            this._dias = diasDelRango(leg.desde || '', leg.hasta || '');
            this._diaIndex = 0;
            this._diasConfirmados = new Set(this._dias);

            // Restaurar productora
            this._selectedProductoraId = String(leg.id_productora || '');

            // Snapshot original para detectar si existen modificaciones reales al guardar
            this._snapshotOriginal = JSON.stringify({
                id_productora: this._selectedProductoraId,
                desde: this._rango.desde,
                hasta: this._rango.hasta,
                descuentos: (this._descuentosFechas || []).slice().sort(),
                visitas: (this._visitas || []).map(v => ({
                    planta: String(v?.planta || '').trim(),
                    linea: String(v?.linea || '').trim(),
                    fecha: String(v?.fecha || '').trim()
                })).sort((a, b) => (a.fecha + a.planta).localeCompare(b.fecha + b.planta))
            });

            // Recalcular totales desde visitas restauradas
            this._recalcular();

            // Ir a config para que el usuario revise/ajuste productora, rango y descuentos
            this._pasoActual = 'config';
            this._renderPaso();
        } catch (err) {
            console.error('[LiquidacionSubView] Error al abrir edición:', err);
            Toast.error('Error al abrir la liquidación para edición.');
        }
    }

    /**
     * Ver: reconstruye el estado desde la legalización guardada y abre la plantilla.
     */
    _verLiquidacion(leg, idx, cardEl) {
        const overlay = cardEl.querySelector(`#liq-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            // Restaurar visitas y descuentos del registro guardado
            let detalle = leg.detalle;
            if (typeof detalle === 'string') {
                try { detalle = JSON.parse(detalle); } catch (_) { detalle = []; }
            }
            const visitas = Array.isArray(detalle) ? detalle : [];

            let descuentos = leg.descuentos;
            if (typeof descuentos === 'string') {
                try { descuentos = JSON.parse(descuentos); } catch (_) { descuentos = []; }
            }
            const diasDescontados = Array.isArray(descuentos) ? descuentos : [];

            const rango = { desde: leg.desde || '', hasta: leg.hasta || '' };

            // Recalcular la liquidación con los datos guardados
            const liq = procesarLiquidacion(visitas, {
                desde: rango.desde,
                hasta: rango.hasta,
                diasDescontados: diasDescontados.length
            });

            // Construir meta (auditora desde el registro si está disponible)
            const u = this.currentUser || {};
            const meta = {
                productora: leg.productora || '',
                auditora: (leg.nombre_auditora || u.nombre || u.displayName || u.email || '').toUpperCase(),
                cc: String(leg.cc || u.cedula || ''),
                desde: leg.desde || '',
                hasta: leg.hasta || '',
                periodo: leg.periodo || '',
                diasDescontados: diasDescontados
            };

            const datos = { liquidacion: liq, meta, visitas };
            try {
                globalThis.localStorage?.setItem?.('printLiquidacionRodamiento', JSON.stringify(datos));
            } catch (err) {
                console.error('[LiquidacionSubView._verLiquidacion] localStorage:', err);
            }

            const pathname = window.location.pathname.replace(/\/[^/]*\.html$/, '/').replace(/\/$/, '');
            const url = `${window.location.origin}${pathname}/reports/rodamiento.html`;
            window.open(url, '_blank');
        } catch (err) {
            console.error('[LiquidacionSubView._verLiquidacion]', err);
            Toast.error('Error al abrir la plantilla: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    /**
     * Enviar: genera el PDF en formato Carta Horizontal y lo comparte
     * vía Web Share API (WhatsApp móvil) o lo descarga directamente en PC.
     */
    async _enviarLiquidacion(leg, idx, cardEl) {
        const overlay = cardEl.querySelector(`#liq-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            // Restaurar visitas y descuentos del registro guardado
            let detalle = leg.detalle;
            if (typeof detalle === 'string') {
                try { detalle = JSON.parse(detalle); } catch (_) { detalle = []; }
            }
            const visitas = Array.isArray(detalle) ? detalle : [];

            let descuentos = leg.descuentos;
            if (typeof descuentos === 'string') {
                try { descuentos = JSON.parse(descuentos); } catch (_) { descuentos = []; }
            }
            const diasDescontados = Array.isArray(descuentos) ? descuentos : [];

            const rango = { desde: leg.desde || '', hasta: leg.hasta || '' };

            // Recalcular la liquidación con los datos guardados
            const liq = procesarLiquidacion(visitas, {
                desde: rango.desde,
                hasta: rango.hasta,
                diasDescontados: diasDescontados.length
            });

            // Construir meta (auditora desde el registro si está disponible)
            const u = this.currentUser || {};
            const meta = {
                productora: leg.productora || '',
                auditora: (leg.nombre_auditora || u.nombre || u.displayName || u.email || '').toUpperCase(),
                cc: String(leg.cc || u.cedula || ''),
                desde: leg.desde || '',
                hasta: leg.hasta || '',
                periodo: leg.periodo || '',
                diasDescontados: diasDescontados
            };

            const datos = { liquidacion: liq, meta, visitas };

            Toast.info('Preparando PDF de liquidación...');

            const htmlStatico = generarLiquidacionHtmlEstatico(datos);

            // Nombre de archivo limpio y descriptivo
            const prodLimpia = (meta.productora || 'Productora')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9_-]/g, '_');
            const periodoLimpio = (meta.periodo || `${rango.desde}_${rango.hasta}`)
                .replace(/[^a-zA-Z0-9_-]/g, '_');
            const filename = `Liquidacion_${prodLimpia}_${periodoLimpio}.pdf`;

            const totalFormateado = `$${Number(liq.totales?.valor || 0).toLocaleString('es-CO')}`;
            const mensajeTexto = `*Liquidación de Rodamiento - Grupo TDM*\n*Productora:* ${meta.productora}\n*Auditora:* ${meta.auditora}\n*Período:* ${meta.periodo || `${rango.desde} a ${rango.hasta}`}\n*Total:* ${totalFormateado}`;

            const result = await compartirODescargarLiquidacionPdf({
                html: htmlStatico,
                filename,
                title: `Liquidación de Rodamiento - ${meta.productora}`,
                text: mensajeTexto
            });

            if (result.shared) {
                Toast.success('¡Liquidación y PDF compartidos exitosamente!');
            } else if (result.downloaded) {
                Toast.success(`PDF descargado: ${filename}`);
            }
        } catch (err) {
            console.error('[LiquidacionSubView._enviarLiquidacion]', err);
            Toast.error('Error al generar PDF: ' + (err?.message || err));
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    /**
     * Editar: muestra un sheet modal con el detalle de la legalización
     * (mismo estilo que el modal de soporte de MisReportesSubView).
     */
    _abrirModalEditarLiquidacion(leg, idx, cardEl) {
        // Limpiar sheets anteriores
        document.getElementById('liq-modal-editar-backdrop')?.remove();
        document.getElementById('liq-modal-editar-sheet')?.remove();

        const backdropEl = document.createElement('div');
        backdropEl.id = 'liq-modal-editar-backdrop';
        backdropEl.className = 'p-backdrop';

        const sheetEl = document.createElement('div');
        sheetEl.id = 'liq-modal-editar-sheet';
        sheetEl.className = 'p-sheet';
        sheetEl.innerHTML = `
            <div class="p-sheet-handle"></div>
            <div id="liq-editar-sheet-body"></div>
        `;

        document.body.appendChild(backdropEl);
        document.body.appendChild(sheetEl);

        requestAnimationFrame(() => {
            backdropEl.classList.add('open');
            sheetEl.classList.add('open');
        });

        const cerrar = () => {
            backdropEl.classList.remove('open');
            sheetEl.classList.remove('open');
            document.removeEventListener('keydown', onEscape);
            setTimeout(() => {
                backdropEl.remove();
                sheetEl.remove();
            }, 280);
        };

        const onEscape = (e) => { if (e.key === 'Escape') cerrar(); };
        document.addEventListener('keydown', onEscape);
        backdropEl.addEventListener('click', cerrar);
        sheetEl.querySelector('.p-sheet-handle')?.addEventListener('click', cerrar);

        // SVGs
        const SVG_EDIT = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
        const SVG_CHECK = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
        const SVG_PRINT = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;

        // Formatear período
        const formatRango = (desde, hasta) => {
            if (!desde && !hasta) return '—';
            const fmt = (iso) => {
                if (!iso) return '';
                const [y, m, d] = String(iso).split('T')[0].split('-');
                const fecha = new Date(+y, +m - 1, +d);
                return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
            };
            if (desde && hasta && desde !== hasta) return `${fmt(desde)} – ${fmt(hasta)}`;
            return fmt(desde) || fmt(hasta) || '—';
        };

        const ESTADO_CONFIG = {
            PENDIENTE: { color: '#f59e0b', bg: '#fffbeb', label: 'Pendiente' },
            APROBADA: { color: '#10b981', bg: '#f0fdf4', label: 'Aprobada' },
            PAGADA: { color: '#6366f1', bg: '#eef2ff', label: 'Pagada' },
            RECHAZADA: { color: '#ef4444', bg: '#fef2f2', label: 'Rechazada' },
        };

        // ── Vista de Detalle ──
        const renderVistaDetalle = () => {
            const body = sheetEl.querySelector('#liq-editar-sheet-body');
            if (!body) return;

            const estado = (leg.estado || 'PENDIENTE').toUpperCase();
            const estCfg = ESTADO_CONFIG[estado] || ESTADO_CONFIG.PENDIENTE;
            const prod = leg.productora || '—';
            const periodo = formatRango(leg.desde, leg.hasta);
            const valor = leg.valor ? `$${Number(leg.valor).toLocaleString('es-CO')}` : '—';
            const visitas = leg.visitas ?? '—';
            const plantas = leg.plantas ?? '—';
            const auditora = leg.nombre_auditora || (this.currentUser?.nombre || this.currentUser?.email || '—');
            const initials = prod.trim().split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'LQ';

            body.innerHTML = `
                <div class="p-sheet-head">
                    <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#6366f1,#4f46e5);border-radius:50%;font-size:1.15rem;font-weight:800;color:#fff;width:52px;height:52px;min-width:52px;min-height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                        ${this._esc(initials)}
                    </div>
                    <div style="min-width:0;overflow:hidden;">
                        <p class="p-sheet-name" style="margin:0 0 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(prod)}</p>
                        <p class="p-sheet-email" style="margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(periodo)}</p>
                    </div>
                </div>

                <div class="p-section">
                    <div class="p-section-title">Resumen</div>
                    <div class="p-row">
                        <span class="p-row-label">Estado</span>
                        <span class="p-row-value" style="color:${estCfg.color};font-weight:700;">${estCfg.label}</span>
                    </div>
                    <div class="p-row">
                        <span class="p-row-label">Auditora</span>
                        <span class="p-row-value" style="max-width:none;word-break:break-word;white-space:normal;text-align:right;">${this._esc(auditora)}</span>
                    </div>
                    <div class="p-row">
                        <span class="p-row-label">Visitas</span>
                        <span class="p-row-value">${this._esc(String(visitas))}</span>
                    </div>
                    <div class="p-row">
                        <span class="p-row-label">Plantas</span>
                        <span class="p-row-value">${this._esc(String(plantas))}</span>
                    </div>
                    <div class="p-row">
                        <span class="p-row-label">Total</span>
                        <span class="p-row-value" style="font-weight:700;color:#0f172a;">${this._esc(valor)}</span>
                    </div>
                </div>

                <div class="p-sheet-actions">
                    <button type="button" class="p-btn-primary" id="liq-editar-btn-switch-edit">
                        ${SVG_EDIT} <span>Editar estado</span>
                    </button>
                    <button type="button" class="p-btn-secondary" id="liq-editar-btn-ver-plantilla">
                        ${SVG_PRINT} <span>Ver plantilla</span>
                    </button>
                    <button type="button" class="p-btn-secondary" id="liq-editar-btn-close">Cerrar</button>
                </div>
            `;

            body.querySelector('#liq-editar-btn-switch-edit')?.addEventListener('click', () => renderVistaEdicion());
            body.querySelector('#liq-editar-btn-close')?.addEventListener('click', cerrar);
            body.querySelector('#liq-editar-btn-ver-plantilla')?.addEventListener('click', () => {
                cerrar();
                this._verLiquidacion(leg, idx, cardEl);
            });
        };

        // ── Vista de Edición (solo estado) ──
        const renderVistaEdicion = () => {
            const body = sheetEl.querySelector('#liq-editar-sheet-body');
            if (!body) return;

            const estadoActual = (leg.estado || 'PENDIENTE').toUpperCase();
            const ESTADOS = ['PENDIENTE', 'APROBADA', 'PAGADA', 'RECHAZADA'];
            const initials = (leg.productora || 'LQ').trim().split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'LQ';

            const opcionesEstado = ESTADOS.map(e => {
                const cfg = ESTADO_CONFIG[e] || ESTADO_CONFIG.PENDIENTE;
                return `<option value="${e}"${e === estadoActual ? ' selected' : ''}>${cfg.label}</option>`;
            }).join('');

            body.innerHTML = `
                <div class="p-sheet-head">
                    <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#6366f1,#4f46e5);border-radius:50%;font-size:1.15rem;font-weight:800;color:#fff;width:52px;height:52px;min-width:52px;min-height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                        ${this._esc(initials)}
                    </div>
                    <div style="min-width:0;overflow:hidden;">
                        <p class="p-sheet-name" style="margin:0 0 3px;">Editar Liquidación</p>
                        <p class="p-sheet-email" style="margin:0;">Actualizar estado en Supabase</p>
                    </div>
                </div>

                <div style="padding:14px 20px 0;">
                    <div class="p-field">
                        <div class="p-field-label">Estado</div>
                        <select class="p-field-select" id="liq-editar-estado-select">${opcionesEstado}</select>
                    </div>
                </div>

                <div class="p-sheet-actions">
                    <button type="button" class="p-btn-primary" id="liq-editar-save-btn">
                        ${SVG_CHECK} <span>Guardar</span>
                    </button>
                    <button type="button" class="p-btn-secondary" id="liq-editar-cancel-btn">Cancelar</button>
                </div>
            `;

            body.querySelector('#liq-editar-cancel-btn')?.addEventListener('click', () => renderVistaDetalle());

            const saveBtn = body.querySelector('#liq-editar-save-btn');
            saveBtn?.addEventListener('click', async () => {
                const nuevoEstado = body.querySelector('#liq-editar-estado-select')?.value || 'PENDIENTE';
                saveBtn.disabled = true;
                const origHtml = saveBtn.innerHTML;
                saveBtn.innerHTML = '<span>Guardando...</span>';

                try {
                    if (!leg.id) throw new Error('La liquidación no tiene ID guardado.');
                    await this.dataService.actualizarEstadoLiquidacion({ id: leg.id, estado: nuevoEstado });
                    leg.estado = nuevoEstado;
                    const cfg = ESTADO_CONFIG[nuevoEstado] || ESTADO_CONFIG.PENDIENTE;
                    Toast.success(`Estado actualizado a ${cfg.label}`);
                    // Actualizar badge en tarjeta sin re-render completo
                    const badge = cardEl.querySelector('.liq-btn-cambiar-estado');
                    if (badge) {
                        badge.textContent = cfg.label;
                        badge.style.background = cfg.bg;
                        badge.style.color = cfg.color;
                    }
                    renderVistaDetalle();
                } catch (err) {
                    console.error('[LiquidacionSubView._abrirModalEditarLiquidacion]', err);
                    Toast.error('Error al actualizar: ' + err.message);
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = origHtml;
                }
            });
        };

        renderVistaDetalle();
    }
}