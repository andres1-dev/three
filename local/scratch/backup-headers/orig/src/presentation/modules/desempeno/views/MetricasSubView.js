/**
 * MetricasSubView — Vista de Métricas de Novedades
 * Adaptada del legacy metricas.html a la nueva arquitectura móvil
 */

import { Store } from '../../../state/Store.js';
import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { getSupabaseClient } from '../../../../infrastructure/supabase/SupabaseClient.js';
import { ENV } from '../../../../infrastructure/config/env.js';
import { fetchMetricasFallback } from '../utils/fallbackMetricasService.js';

const PRODUCTORAS_MAP = {
    1: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.',
    2: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.',
    3: 'HACEMOS MODA S.A.S.',
    4: 'INVERSIONES URBANA S.A.S.'
};

/** Normaliza el valor de productora (id numérico o texto) al nombre de la empresa. */
function nombreProductora(val) {
    const raw = String(val ?? '').trim();
    if (!raw) return '';
    const num = Number(raw);
    if (!Number.isNaN(num) && PRODUCTORAS_MAP[num]) return PRODUCTORAS_MAP[num];
    return raw;
}

export class MetricasSubView {
    constructor({ container, dataService, onBack }) {
        this.container = container;
        this.dataService = dataService;
        this.onBack = onBack;
        this.rawData = [];
        this.filteredData = [];
        this.charts = {};
        this.fpInstance = null;
        this.activeWeek = null;
        this.areaChartMode = 'doughnut';
        this.loadedRange = null;
        this._reloading = null;
    }

    async mount() {
        try {
            // 1. Renderizar skeleton inmediatamente (solo header real + placeholders)
            this._renderSkeleton();

            // 2. Cargar datos en background
            const novedades = await this._fetchNovedades();
            this.rawData = novedades || [];
            this.filteredData = [...this.rawData];

            // 3. Reemplazar skeleton con dashboard real
            this._renderDashboard();
            await this._initDashboard();
        } catch (error) {
            this._renderError(error.message);
        }
    }

    async _fetchNovedades(desde = null, hasta = null) {
        const { currentUser } = Store.getState();
        const sb = getSupabaseClient();

        console.log('[DEBUG Metricas] currentUser:', currentUser);
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        console.log('[DEBUG Metricas] rol:', normRol);
        const idProd = currentUser?.idProductora ?? currentUser?.id_productora ?? currentUser?.ID_PRODUCTORA;
        const prodNombre = currentUser?.productora || currentUser?.PRODUCTORA;
        console.log('[DEBUG Metricas] idProductora:', idProd, 'productora:', prodNombre);

        let filtroPlanta = null;
        let filtroProductora = null;

        if (currentUser) {
            const isAdminOrMod = Boolean(
                currentUser.isAdmin ||
                currentUser.isModerator ||
                ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
            );

            // Solo Admin y Moderador pueden ver todas las productoras
            if (!isAdminOrMod) {
                // La columna 'productora' en la tabla 'novedades' almacena el NOMBRE de la empresa (texto)
                if (prodNombre && String(prodNombre).trim() !== '') {
                    filtroProductora = String(prodNombre).trim();
                } else if (idProd != null && PRODUCTORAS_MAP[idProd]) {
                    filtroProductora = PRODUCTORAS_MAP[idProd];
                } else if (idProd != null && String(idProd).trim() !== '') {
                    filtroProductora = idProd;
                }

                if (normRol === 'GUEST' || (!filtroProductora && (currentUser.planta || currentUser.PLANTA))) {
                    filtroPlanta = currentUser.planta || currentUser.PLANTA;
                }
            }
        }

        console.log('[DEBUG Metricas] filtroProductora:', filtroProductora);
        console.log('[DEBUG Metricas] filtroPlanta:', filtroPlanta);

        let token = ENV.SUPABASE_KEY;
        try {
            const { data } = await sb.auth.getSession();
            if (data?.session?.access_token) {
                token = data.session.access_token;
            }
        } catch (_) {}

        // Rango de fechas: el solicitado o, por defecto, el mes actual para evitar
        // descargas masivas y egreso excesivo.
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const ymdDesde = desde || `${startOfMonth.getFullYear()}-${String(startOfMonth.getMonth() + 1).padStart(2, '0')}-01`;
        const ymdHasta = hasta || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        const body = { 
            accion: 'LISTAR_NOVEDADES', 
            includeTodos: true,
            desde: ymdDesde,
            hasta: ymdHasta
        };
        if (filtroPlanta) body.planta = filtroPlanta;
        else if (filtroProductora) body.productora = filtroProductora;

        console.log('[DEBUG Metricas] body enviado:', body);

        const functionsUrl = `${ENV.SUPABASE_URL}/functions/v1/desempeno`;

        // 1. Consultar en paralelo BD local y Fallback externo con rango estricto
        const [localRes, fallbackRes] = await Promise.allSettled([
            fetch(functionsUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify(body)
            }).then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))),
            fetchMetricasFallback({
                productora: filtroProductora,
                planta: filtroPlanta,
                fechaInicio: ymdDesde,
                fechaFin: ymdHasta
            })
        ]);

        let localNovedades = [];
        if (localRes.status === 'fulfilled' && localRes.value) {
            localNovedades = localRes.value.novedades || localRes.value.data || [];
        } else if (localRes.status === 'rejected') {
            console.warn('[MetricasSubView] Falló consulta local de novedades:', localRes.reason?.message);
        }

        let fallbackNovedades = [];
        if (fallbackRes.status === 'fulfilled' && Array.isArray(fallbackRes.value)) {
            fallbackNovedades = fallbackRes.value;
        }

        // Si ambos fallaron y no hay ningún dato
        if (!localNovedades.length && !fallbackNovedades.length && localRes.status === 'rejected') {
            throw new Error('Error al obtener novedades: ' + (localRes.reason?.message || 'sin conexión'));
        }

        // 2. Fusionar sin duplicar IDs (los datos locales prevalecen sobre el fallback histórico)
        const mapa = new Map();
        fallbackNovedades.forEach(n => {
            const id = String(n.id_novedad || n.ID || n.id || '');
            if (id) mapa.set(id, n);
        });
        localNovedades.forEach(n => {
            const id = String(n.id_novedad || n.ID || n.id || '');
            if (id) {
                const prev = mapa.get(id) || {};
                mapa.set(id, { ...prev, ...n });
            }
        });

        const totalMerged = Array.from(mapa.values());
        console.log(`[MetricasSubView] Total novedades procesadas: ${totalMerged.length} (Locales: ${localNovedades.length}, Fallback: ${fallbackNovedades.length})`);

        // Registrar el rango realmente consultado para detectar peticiones fuera de él
        this.loadedRange = { desde: ymdDesde, hasta: ymdHasta };
        return totalMerged;
    }

    _renderSkeleton() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back-skeleton" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Métricas</h1>
            </div>

            ${appLoaderHtml()}
        `;

        this.container.querySelector('#btn-back-skeleton')?.addEventListener('click', () => this.onBack());
    }

    _renderError(message) {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Métricas</h1>
            </div>

            <div class="error-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Error de Carga</h3>
                <p>${message}</p>
                <button class="btn-primary" id="btn-retry">Reintentar</button>
            </div>
        `;

        this.container.querySelector('#btn-back')?.addEventListener('click', () => this.onBack());
        this.container.querySelector('#btn-retry')?.addEventListener('click', () => this.mount());
    }

    _renderDashboard() {
        const { currentUser } = Store.getState();
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        const isAdminOrMod = Boolean(
            currentUser?.isAdmin ||
            currentUser?.isModerator ||
            ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
        );
        const userProductoraName = currentUser?.productora || currentUser?.PRODUCTORA || '';

        const dashboardHtml = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Métricas</h1>
                <button class="icon-btn" id="btn-filters" aria-label="Filtros">
                    <i class="fas fa-filter"></i>
                </button>
            </div>

            <!-- Modal de Filtros -->
            <div id="filtersModal" class="filters-modal">
                <div class="filters-modal-content">
                    <div class="filters-modal-header">
                        <div class="filters-modal-pill"></div>
                        <div class="filters-modal-title-row">
                            <div class="filters-modal-title-icon">
                                <i class="fas fa-filter"></i>
                            </div>
                            <div>
                                <h2 class="filters-modal-title">Filtros</h2>
                                <p class="filters-modal-subtitle">${isAdminOrMod ? 'Aplica filtros por fecha y productora' : (userProductoraName || 'Filtro por rango de fechas')}</p>
                            </div>
                            <button id="btn-export-csv" class="btn-export-csv-header">
                                <i class="fas fa-download"></i>
                            </button>
                        </div>
                    </div>
                    <div class="filters-modal-body">
                        <div class="filter-group">
                            <label class="filter-label">Rango de Fechas</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-calendar-alt input-icon"></i>
                                <input type="text" id="dateRangePicker" class="filter-input" placeholder="Seleccione un rango..." readonly>
                            </div>
                        </div>
                        <div class="filter-group" id="filterGroupProductora" ${!isAdminOrMod ? 'style="display: none;"' : ''}>
                            <label class="filter-label">Productora</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-industry input-icon"></i>
                                <select id="productoraFilter" class="filter-input">
                                    <option value="">Todas las productoras</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="filters-modal-footer">
                        <button id="btn-apply-filters" class="btn-apply-filters">Aplicar</button>
                        <button id="btn-close-filters" class="btn-close-filters-footer">Cerrar</button>
                    </div>
                </div>
            </div>

            <div id="metrics-dashboard" class="metrics-dashboard">

                <div class="stats-grid">
                    <div class="stat-card">
                        <i class="fas fa-clipboard-list stat-card-icon" style="color:#3b82f6;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background:rgba(59,130,246,0.12); color:#3b82f6;">Total</span>
                            <div class="stat-label">Registros</div>
                            <div class="stat-value no-unit" id="statTotal" style="color:#3b82f6;">0</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-boxes stat-card-icon" style="color:#f59e0b;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background:rgba(245,158,11,0.12); color:#f59e0b;">Impacto</span>
                            <div class="stat-label">Unidades Afectadas</div>
                            <div class="stat-value" id="statUnits" style="color:#f59e0b;">0</div>
                            <div class="stat-sub" id="statUnitsTotalLot">De 0 en lote</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-layer-group stat-card-icon" style="color:#8b5cf6;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background:rgba(139,92,246,0.12); color:#8b5cf6;">Áreas</span>
                            <div class="stat-label">Con Impacto</div>
                            <div class="stat-value" id="statAreas" style="color:#8b5cf6;">0</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-tag stat-card-icon" style="color:#10b981;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background:rgba(16,185,129,0.12); color:#10b981;">Lotes</span>
                            <div class="stat-label">Afectados</div>
                            <div class="stat-value" id="statLots" style="color:#10b981;">0</div>
                        </div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title-row">
                            <div class="card-title"><i class="fas fa-chart-pie" style="color: #f59e0b;"></i> Peso Volumétrico por Área</div>
                            <div class="chart-toggle">
                                <button type="button" id="areaChartDoughnutBtn" class="active" onclick="window.metricasView.setAreaChartMode('doughnut')">
                                    <i class="fas fa-chart-pie"></i>
                                </button>
                                <button type="button" id="areaChartRadarBtn" onclick="window.metricasView.setAreaChartMode('radar')">
                                    <i class="fas fa-bullseye"></i>
                                </button>
                            </div>
                        </div>
                        <div class="chart-frame"><canvas id="chartArea"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title"><i class="fas fa-chart-bar" style="color: #3b82f6;"></i> Tendencia Semanal (Cantidades)</div>
                        <div class="chart-frame"><canvas id="chartTrend"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title"><i class="fas fa-layer-group" style="color: #8b5cf6;"></i> Detalle Consolidado de Items</div>
                        <div id="chartItemsContainer" class="chart-frame tall"><canvas id="chartItems"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title"><i class="fas fa-dollar-sign" style="color: #10b981;"></i> Distribución de Cobros</div>
                        <div class="chart-frame"><canvas id="chartCobros"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title"><i class="fas fa-clock" style="color: #f59e0b;"></i> Tiempo de Respuesta Promedio</div>
                        <div id="tablaTiempoRespuesta" style="padding: 10px;"></div>
                    </div>
                </div>
            </div>
        `;

        this.container.innerHTML = dashboardHtml;

        // Extraer el modal de filtros de this.container y anclarlo a document.body
        // para que sea un verdadero modal en el root stacking context (z-index 1100)
        // y nunca quede debajo de .bottom-nav
        const oldModal = document.getElementById('metricasFiltersModal');
        if (oldModal) oldModal.remove();

        const filtersModal = this.container.querySelector('#filtersModal');
        if (filtersModal) {
            filtersModal.id = 'metricasFiltersModal';
            document.body.appendChild(filtersModal);
            this.filtersModalEl = filtersModal;
        }

        // Event listeners
        this.container.querySelector('#btn-back')?.addEventListener('click', () => this.onBack());
        this.container.querySelector('#btn-filters')?.addEventListener('click', () => this._openFiltersModal());
        this.filtersModalEl?.querySelector('#btn-close-filters')?.addEventListener('click', () => this._closeFiltersModal());
        this.filtersModalEl?.querySelector('#btn-export-csv')?.addEventListener('click', () => this.descargarCSV());
        this.filtersModalEl?.querySelector('#btn-apply-filters')?.addEventListener('click', async () => {
            this._closeFiltersModal();
            await this.applyFilters();
        });

        // Cerrar al tocar por fuera del modal (backdrop)
        this.filtersModalEl?.addEventListener('click', (e) => {
            if (e.target === this.filtersModalEl) {
                this._closeFiltersModal();
            }
        });

        // Exponer métodos globales para onclick handlers
        window.metricasView = this;
    }

    _openFiltersModal() {
        this.filtersModalEl?.classList.add('visible');
    }

    _closeFiltersModal() {
        this.filtersModalEl?.classList.remove('visible');
    }

    async _initDashboard() {
        // Cargar Chart.js y Flatpickr si no están cargados
        await this._loadExternalLibs();

        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

        this.fpInstance = flatpickr("#dateRangePicker", {
            mode: "range",
            dateFormat: "Y-m-d",
            defaultDate: [firstDay, today],
            locale: "es",
            onChange: (selectedDates) => {
                if (selectedDates.length === 2) {
                    this.dateRange = selectedDates;
                }
            }
        });

        // Poblar productoras desde catálogo o datos
        await this._populateProductoras();

        await this.applyFilters();
    }

    async _populateProductoras() {
        const { currentUser } = Store.getState();
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        const isAdminOrMod = Boolean(
            currentUser?.isAdmin ||
            currentUser?.isModerator ||
            ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
        );

        const select = document.getElementById('productoraFilter');
        if (!select) return;

        const prevValue = select.value;
        select.innerHTML = '';

        if (!isAdminOrMod) {
            const prodNombre = currentUser?.productora || currentUser?.PRODUCTORA || 'HACEMOS MODA S.A.S.';
            const option = document.createElement('option');
            option.value = prodNombre;
            option.textContent = prodNombre;
            option.selected = true;
            select.appendChild(option);
            return;
        }

        const optionAll = document.createElement('option');
        optionAll.value = '';
        optionAll.textContent = 'Todas las productoras';
        select.appendChild(optionAll);

        const distinctValues = [...new Set(
            this.rawData
                .map(n => nombreProductora(n.productora || n.PRODUCTORA || n.id_productora || n.ID_PRODUCTORA || n.idProductora))
                .filter(Boolean)
        )];
        distinctValues.sort().forEach(val => {
            const strVal = String(val);
            const option = document.createElement('option');
            option.value = strVal;
            option.textContent = strVal;
            select.appendChild(option);
        });

        // Conservar la productora elegida antes de reconstruir las opciones
        if (prevValue && Array.from(select.options).some(o => o.value === prevValue)) {
            select.value = prevValue;
        }
    }

    _ymd(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    _isRangeOutsideLoaded(start, end) {
        if (!this.loadedRange) return true;
        const desde = this._ymd(start);
        const hasta = this._ymd(end);
        return desde < this.loadedRange.desde || hasta > this.loadedRange.hasta;
    }

    async _reloadRange(desde, hasta) {
        if (this._reloading) return this._reloading;

        this._reloading = (async () => {
            try {
                Toast.info('Consultando rango de fechas...');
                const novedades = await this._fetchNovedades(desde, hasta);
                this.rawData = novedades || [];
                this.activeWeek = null;
                await this._populateProductoras();
                return true;
            } catch (error) {
                console.error('[MetricasSubView] Error recargando rango:', error);
                Toast.error('No se pudo consultar el rango seleccionado');
                return false;
            } finally {
                this._reloading = null;
            }
        })();

        return this._reloading;
    }

    async _loadExternalLibs() {
        const loadScript = (src) => {
            return new Promise((resolve, reject) => {
                if (document.querySelector(`script[src="${src}"]`)) {
                    resolve();
                    return;
                }
                const script = document.createElement('script');
                script.src = src;
                script.onload = resolve;
                script.onerror = reject;
                document.head.appendChild(script);
            });
        };

        const loadCSS = (href) => {
            return new Promise((resolve, reject) => {
                if (document.querySelector(`link[href="${href}"]`)) {
                    resolve();
                    return;
                }
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = href;
                link.onload = resolve;
                link.onerror = reject;
                document.head.appendChild(link);
            });
        };

        try {
            await loadCSS('https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css');
            await loadScript('https://cdn.jsdelivr.net/npm/flatpickr');
            await loadScript('https://cdn.jsdelivr.net/npm/flatpickr/dist/l10n/es.js');
            await loadScript('https://cdn.jsdelivr.net/npm/chart.js');
        } catch (e) {
            console.error('Error cargando librerías externas:', e);
        }
    }

    async applyFilters() {
        let start = null;
        let end = null;
        let productora = document.getElementById('productoraFilter')?.value || '';

        if (this.fpInstance && this.fpInstance.selectedDates.length > 0) {
            start = new Date(this.fpInstance.selectedDates[0]);
            if (this.fpInstance.selectedDates.length > 1) {
                end = new Date(this.fpInstance.selectedDates[1]);
            } else {
                end = new Date(this.fpInstance.selectedDates[0]);
            }
        }

        if (start) start.setHours(0, 0, 0, 0);
        if (end) end.setHours(23, 59, 59, 999);

        // Si el rango elegido sale del rango ya consultado, volver a consultar
        // la base (local + fallback histórico) antes de filtrar en cliente.
        if (start && end && this._isRangeOutsideLoaded(start, end)) {
            const ok = await this._reloadRange(this._ymd(start), this._ymd(end));
            if (!ok) return;
            // Releer la productora: las opciones se reconstruyeron con los nuevos datos
            productora = document.getElementById('productoraFilter')?.value || '';
        }

        const { currentUser } = Store.getState();
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        const isAdminOrMod = Boolean(
            currentUser?.isAdmin ||
            currentUser?.isModerator ||
            ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
        );

        this.filteredData = this.rawData.filter(n => {
            const d = new Date(n.FECHA || n.fecha);
            const matchDate = (!start || isNaN(start.getTime()) || d >= start) && (!end || isNaN(end.getTime()) || d <= end);

            if (!isAdminOrMod) {
                return matchDate;
            }

            if (!productora) return matchDate;

            const nProd = nombreProductora(
                n.productora || n.PRODUCTORA || n.id_productora || n.ID_PRODUCTORA || n.idProductora
            ).toUpperCase();
            const target = String(productora).trim().toUpperCase();

            const matchProductora = nProd === target || nProd.includes(target);
            return matchDate && matchProductora;
        });

        this.updateDashboard();
    }

    updateDashboard() {
        this.updateCharts();
    }

    updateCharts() {
        const isMobile = window.matchMedia('(max-width: 767px)').matches;
        this.updateAreaModeButtons();

        const areaData = this.activeWeek
            ? this.filteredData.filter(n => {
                const d = new Date(n.FECHA || n.fecha);
                return !isNaN(d) && ("Sem " + this._getISOWeek(d) === this.activeWeek);
            })
            : this.filteredData;

        // Actualizar KPIs
        document.getElementById('statTotal').innerText = areaData.length;

        const totalUnits = areaData.reduce((s, n) => s + parseFloat(n.CANTIDAD_SOLICITADA || n.cantidad_solicitada || 0), 0);
        const totalLotUnits = areaData.reduce((s, n) => s + parseFloat(n.CANTIDAD || n.cantidad || 0), 0);

        document.getElementById('statUnits').innerText = totalUnits.toLocaleString('es-CO');
        const elLot = document.getElementById('statUnitsTotalLot');
        if (elLot) elLot.innerText = `De ${totalLotUnits.toLocaleString('es-CO')} totales en lote`;

        const areasSet = new Set(areaData.filter(n => n.AREA || n.area).map(n => n.AREA || n.area));
        document.getElementById('statAreas').innerText = areasSet.size;

        const lotsSet = new Set(
            areaData
                .map(n => String(n.op || n.OP || n.lote || n.LOTE || n.id || '').trim())
                .filter(Boolean)
        );
        document.getElementById('statLots').innerText = lotsSet.size;

        // ── Gráfico 1: Peso Volumétrico por Área ──
        this._renderPesoVolumetricoChart(areaData);

        // ── Gráfico 2: Tendencia Semanal ──
        this._renderTendenciaSemanalChart(areaData);

        // ── Gráfico 3: Detalle Consolidado de Items ──
        this._renderItemsChart(areaData);

        // ── Gráfico 4: Distribución de Cobros ──
        this._renderCobrosChart(areaData);

        // ── Tabla: Tiempo de Respuesta Promedio ──
        this._renderTiempoRespuestaTable(areaData);
    }

    _renderPesoVolumetricoChart(data) {
        const ctx = document.getElementById('chartArea');
        if (!ctx) return;

        const areaMap = {};
        data.forEach(n => {
            const area = n.AREA || n.area || 'OTRO';
            const cantidad = parseFloat(n.CANTIDAD_SOLICITADA || n.cantidad_solicitada || 0);
            areaMap[area] = (areaMap[area] || 0) + cantidad;
        });

        const filteredAreaKeys = Object.keys(areaMap).filter(k => areaMap[k] > 0);
        const totalAreaUnits = filteredAreaKeys.reduce((s, k) => s + areaMap[k], 0);

        const labelsWithPerc = filteredAreaKeys.map(k => {
            const perc = totalAreaUnits > 0 ? ((areaMap[k] / totalAreaUnits) * 100).toFixed(1) : 0;
            return k + ' (' + perc + '%)';
        });
        const areaValues = filteredAreaKeys.map(k => areaMap[k]);

        const areaPalette = [
            'rgba(59, 130, 246, 0.28)',
            'rgba(16, 185, 129, 0.28)',
            'rgba(245, 158, 11, 0.28)',
            'rgba(239, 68, 68, 0.28)',
            'rgba(139, 92, 246, 0.28)',
            'rgba(100, 116, 139, 0.28)',
            'rgba(20, 184, 166, 0.28)',
            'rgba(244, 63, 94, 0.28)'
        ];

        if (this.charts.pesoVolumetrico) this.charts.pesoVolumetrico.destroy();

        this.charts.pesoVolumetrico = new Chart(ctx, {
            type: this.areaChartMode,
            data: {
                labels: this.areaChartMode === 'radar' ? filteredAreaKeys : labelsWithPerc,
                datasets: [{
                    label: 'Unidades',
                    data: areaValues,
                    backgroundColor: this.areaChartMode === 'radar' ? 'rgba(59, 130, 246, 0.18)' : areaPalette,
                    borderColor: this.areaChartMode === 'radar' ? 'rgba(59, 130, 246, 0.58)' : 'rgba(255, 255, 255, 0.5)',
                    pointBackgroundColor: this.areaChartMode === 'radar' ? 'rgba(59, 130, 246, 0.8)' : undefined,
                    pointBorderColor: this.areaChartMode === 'radar' ? '#fff' : undefined,
                    pointRadius: this.areaChartMode === 'radar' ? 4 : undefined,
                    borderWidth: this.areaChartMode === 'radar' ? 2 : 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { boxWidth: 12, font: { size: 12 } }
                    },
                    title: {
                        display: true,
                        text: this.activeWeek ? 'Distribución: ' + this.activeWeek : 'Distribución Global',
                        color: this.activeWeek ? '#10b981' : '#64748b',
                        font: { size: 14, weight: 'bold' }
                    }
                }
            }
        });
    }

    _renderTendenciaSemanalChart(data) {
        const ctx = document.getElementById('chartTrend');
        if (!ctx) return;

        const weekMap = {};
        data.forEach(n => {
            const d = new Date(n.FECHA || n.fecha);
            if (isNaN(d)) return;
            const week = "Sem " + this._getISOWeek(d);
            if (!weekMap[week]) weekMap[week] = 0;
            const cantidad = parseFloat(n.CANTIDAD || n.cantidad || n.CANTIDAD_SOLICITADA || n.cantidad_solicitada || 0);
            weekMap[week] += cantidad;
        });

        const sortedWeeks = Object.keys(weekMap).sort();

        if (this.charts.tendencia) this.charts.tendencia.destroy();

        this.charts.tendencia = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sortedWeeks,
                datasets: [{
                    label: 'Unidades',
                    data: sortedWeeks.map(w => weekMap[w]),
                    backgroundColor: sortedWeeks.map(w => w === this.activeWeek ? 'rgba(16, 185, 129, 0.32)' : 'rgba(59, 130, 246, 0.24)'),
                    borderColor: sortedWeeks.map(w => w === this.activeWeek ? 'rgba(16, 185, 129, 0.52)' : 'rgba(59, 130, 246, 0.42)'),
                    borderWidth: 1,
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(15, 23, 42, 0.08)' }
                    },
                    x: {
                        grid: { color: 'rgba(15, 23, 42, 0.08)' },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 0
                        }
                    }
                },
                plugins: { legend: { display: false } },
                onClick: (evt, elements) => {
                    if (elements.length > 0) {
                        const index = elements[0].index;
                        const week = sortedWeeks[index];
                        this.activeWeek = (this.activeWeek === week) ? null : week;
                        this.updateCharts();
                    }
                }
            }
        });
    }

    _renderItemsChart(data) {
        const ctx = document.getElementById('chartItems');
        if (!ctx) return;

        const itemsByArea = {};
        const areasInItems = new Set();
        let totalItemsUnits = 0;

        data.forEach(n => {
            const area = n.AREA || n.area || 'OTRO';
            let detalle = n.TIPO_DETALLE || n.tipo_detalle;
            if (typeof detalle === 'string') {
                try { detalle = JSON.parse(detalle); } catch (e) { detalle = null; }
            }

            if (detalle && detalle.items && Array.isArray(detalle.items)) {
                detalle.items.forEach(item => {
                    const tipoItem = item.tipo || 'Desconocido';
                    const cantItem = parseFloat(item.cantidad) || 0;

                    if (!itemsByArea[tipoItem]) itemsByArea[tipoItem] = { total: 0 };
                    itemsByArea[tipoItem][area] = (itemsByArea[tipoItem][area] || 0) + cantItem;
                    itemsByArea[tipoItem].total += cantItem;
                    totalItemsUnits += cantItem;
                    areasInItems.add(area);
                });
            }
        });

        const sortedItems = Object.keys(itemsByArea).sort((a, b) => itemsByArea[b].total - itemsByArea[a].total).slice(0, 30);

        // Calcular altura dinámica del contenedor
        const itemsContainer = document.getElementById('chartItemsContainer');
        if (itemsContainer) {
            const isMobile = window.matchMedia('(max-width: 767px)').matches;
            const minHeight = isMobile ? 360 : 350;
            const rowHeight = isMobile ? 34 : 30;
            const newHeight = Math.max(minHeight, sortedItems.length * rowHeight);
            itemsContainer.style.height = newHeight + 'px';
        }

        const itemsLabelsWithPerc = sortedItems.map(k => {
            const perc = totalItemsUnits > 0 ? ((itemsByArea[k].total / totalItemsUnits) * 100).toFixed(1) : 0;
            return k + ' (' + perc + '%)';
        });

        const areaColors = {
            'CORTE': '#ef4444',
            'INSUMOS': '#3b82f6',
            'TELAS': '#10b981',
            'CALIDAD': '#f59e0b',
            'OTRO': '#64748b'
        };
        const fallbackColors = ['#8b5cf6', '#14b8a6', '#f43f5e', '#6366f1'];
        let colorIdx = 0;

        const datasets = Array.from(areasInItems).sort().map(area => {
            let bg = areaColors[area.toUpperCase()];
            if (!bg) {
                bg = fallbackColors[colorIdx % fallbackColors.length];
                colorIdx++;
            }
            const transparentMap = {
                '#ef4444': 'rgba(239, 68, 68, 0.28)',
                '#3b82f6': 'rgba(59, 130, 246, 0.28)',
                '#10b981': 'rgba(16, 185, 129, 0.28)',
                '#f59e0b': 'rgba(245, 158, 11, 0.28)',
                '#64748b': 'rgba(100, 116, 139, 0.28)'
            };
            const bgTransparent = transparentMap[bg] || 'rgba(99, 102, 241, 0.24)';
            return {
                label: area,
                data: sortedItems.map(item => itemsByArea[item][area] || 0),
                backgroundColor: bgTransparent,
                borderColor: bgTransparent,
                borderWidth: 1,
                borderRadius: 4
            };
        });

        if (this.charts.items) this.charts.items.destroy();

        this.charts.items = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: itemsLabelsWithPerc,
                datasets: datasets
            },
            options: {
                responsive: true,
                indexAxis: 'y',
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: { boxWidth: 12, font: { size: 12 } }
                    },
                    title: {
                        display: true,
                        text: this.activeWeek ? 'Detalle Consolidado de Items: ' + this.activeWeek : 'Detalle Consolidado de Items (Global)',
                        color: this.activeWeek ? '#10b981' : '#64748b',
                        font: { size: 13, weight: 'bold' }
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        beginAtZero: true
                    },
                    y: {
                        stacked: true
                    }
                }
            }
        });
    }

    _renderCobrosChart(data) {
        const ctx = document.getElementById('chartCobros');
        if (!ctx) return;

        const cobroMap = {};
        let totalCobros = 0;

        data.forEach(n => {
            const cobro = n.cobro || n.COBRO || 'Sin Cobro';
            const cantidad = parseFloat(n.CANTIDAD || n.cantidad || n.CANTIDAD_SOLICITADA || 0);
            if (!cobroMap[cobro]) {
                cobroMap[cobro] = { registros: 0, cantidad: 0 };
            }
            cobroMap[cobro].registros += 1;
            cobroMap[cobro].cantidad += cantidad;
            totalCobros += cantidad;
        });

        const cobroLabels = Object.keys(cobroMap);
        const cobroRegistros = cobroLabels.map(c => cobroMap[c].registros);
        const cobroCantidades = cobroLabels.map(c => cobroMap[c].cantidad);
        const cobroPorcentajes = cobroLabels.map(c => totalCobros > 0 ? ((cobroMap[c].cantidad / totalCobros) * 100).toFixed(1) : 0);

        const cobroPalette = [
            'rgba(16, 185, 129, 0.28)',
            'rgba(245, 158, 11, 0.28)',
            'rgba(239, 68, 68, 0.28)',
            'rgba(139, 92, 246, 0.28)',
            'rgba(59, 130, 246, 0.28)'
        ];

        if (this.charts.cobros) this.charts.cobros.destroy();

        this.charts.cobros = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: cobroLabels,
                datasets: [{
                    label: 'Cantidad de Unidades',
                    data: cobroCantidades,
                    backgroundColor: cobroPalette,
                    borderColor: cobroPalette.map(c => c.replace('0.28', '0.5')),
                    borderWidth: 1,
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(15, 23, 42, 0.08)' }
                    },
                    x: {
                        grid: { color: 'rgba(15, 23, 42, 0.08)' },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 0
                        }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const index = context.dataIndex;
                                const label = context.label;
                                const value = context.raw;
                                const registros = cobroRegistros[index];
                                const porcentaje = cobroPorcentajes[index];
                                return [
                                    `${label}: ${value.toLocaleString()} unidades`,
                                    `Registros: ${registros}`,
                                    `Porcentaje: ${porcentaje}%`
                                ];
                            }
                        }
                    }
                }
            }
        });
    }

    _renderTiempoRespuestaTable(data) {
        const container = document.getElementById('tablaTiempoRespuesta');
        if (!container) return;

        const tiempos = {
            'Reporte → Elaboración': { total: 0, count: 0 },
            'Elaboración → Finalización': { total: 0, count: 0 }
        };

        data.forEach(n => {
            const historial = n.HISTORIAL_ESTADOS || n.historial_estados;
            if (!historial) return;

            const transiciones = historial.split('|');
            const fechasTransicion = {};

            transiciones.forEach(trans => {
                const match = trans.match(/(.+)->(.+)@(.+)/);
                if (match) {
                    const estadoOrigen = match[1];
                    const estadoDestino = match[2];
                    const fecha = new Date(match[3]);
                    if (!isNaN(fecha)) {
                        const key = `${estadoOrigen}->${estadoDestino}`;
                        fechasTransicion[key] = fecha;
                    }
                }
            });

            // Calcular tiempo Reporte → Elaboración
            const fechaReporte = new Date(n.FECHA || n.fecha);
            if (fechasTransicion['PENDIENTE->ELABORACION']) {
                const fechaElaboracion = fechasTransicion['PENDIENTE->ELABORACION'];
                const tiempoHoras = (fechaElaboracion - fechaReporte) / (1000 * 60 * 60);
                tiempos['Reporte → Elaboración'].total += tiempoHoras;
                tiempos['Reporte → Elaboración'].count += 1;
            }

            // Calcular tiempo Elaboración → Finalización
            if (fechasTransicion['PENDIENTE->ELABORACION'] && fechasTransicion['ELABORACION->FINALIZADO']) {
                const fechaElaboracion = fechasTransicion['PENDIENTE->ELABORACION'];
                const fechaFinalizacion = fechasTransicion['ELABORACION->FINALIZADO'];
                const tiempoHoras = (fechaFinalizacion - fechaElaboracion) / (1000 * 60 * 60);
                tiempos['Elaboración → Finalización'].total += tiempoHoras;
                tiempos['Elaboración → Finalización'].count += 1;
            }
        });

        // Generar tabla HTML
        let tablaHtml = `
            <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                <thead>
                    <tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">
                        <th style="padding: 12px; text-align: left; font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 0.75rem;">Transición</th>
                        <th style="padding: 12px; text-align: center; font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 0.75rem;">Registros</th>
                        <th style="padding: 12px; text-align: center; font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 0.75rem;">Tiempo Promedio</th>
                    </tr>
                </thead>
                <tbody>
        `;

        Object.keys(tiempos).forEach(transicion => {
            const data = tiempos[transicion];
            const promedioSegundos = data.count > 0 ? (data.total / data.count) * 3600 : 0;
            const dias = Math.floor(promedioSegundos / 86400);
            const horas = Math.floor((promedioSegundos % 86400) / 3600);
            const minutos = Math.floor((promedioSegundos % 3600) / 60);
            const segundos = Math.floor(promedioSegundos % 60);

            const tiempoFormateado = `${dias}d ${horas}h ${minutos}m ${segundos}s`;

            tablaHtml += `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 12px; font-weight: 600; color: #1e293b;">${transicion}</td>
                    <td style="padding: 12px; text-align: center; color: #64748b;">${data.count}</td>
                    <td style="padding: 12px; text-align: center; font-weight: 700; color: #f59e0b;">${tiempoFormateado}</td>
                </tr>
            `;
        });

        tablaHtml += `
                </tbody>
            </table>
        `;

        container.innerHTML = tablaHtml;
    }

    setAreaChartMode(mode) {
        if (!['doughnut', 'radar'].includes(mode) || this.areaChartMode === mode) return;
        this.areaChartMode = mode;
        this.updateAreaModeButtons();
        this.updateCharts();
    }

    updateAreaModeButtons() {
        const doughnutBtn = document.getElementById('areaChartDoughnutBtn');
        const radarBtn = document.getElementById('areaChartRadarBtn');
        if (doughnutBtn && radarBtn) {
            doughnutBtn.classList.toggle('active', this.areaChartMode === 'doughnut');
            radarBtn.classList.toggle('active', this.areaChartMode === 'radar');
        }
    }

    _getISOWeek(date) {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    }

    descargarCSV() {
        if (!this.filteredData || this.filteredData.length === 0) {
            alert('No hay datos para exportar');
            return;
        }

        const headers = [
            'Fecha',
            'OP',
            'Referencia',
            'Prenda',
            'Planta',
            'Productora',
            'Área',
            'Tipo Novedad',
            'Detalle Novedad',
            'Descripción',
            'Cant. Solicitada',
            'Cant. Lote',
            'Estado',
            'Cobro',
            'Auditor'
        ];

        const rows = this.filteredData.map(n => {
            const fecha = n.FECHA || n.fecha || '';
            const fechaStr = fecha ? (typeof fecha === 'string' ? fecha.split('T')[0] : new Date(fecha).toISOString().split('T')[0]) : '';
            return [
                fechaStr,
                n.OP || n.op || '',
                n.REFERENCIA || n.referencia || '',
                n.PRENDA || n.prenda || '',
                n.PLANTA || n.planta || '',
                nombreProductora(n.PRODUCTORA || n.productora || n.id_productora || n.ID_PRODUCTORA),
                n.AREA || n.area || '',
                n.TIPO_NOVEDAD || n.tipo_novedad || '',
                n.TIPO_DETALLE || n.tipo_detalle || '',
                n.DESCRIPCION || n.descripcion || '',
                parseFloat(n.CANTIDAD_SOLICITADA || n.cantidad_solicitada || 0),
                parseFloat(n.CANTIDAD || n.cantidad || 0),
                n.ESTADO || n.estado || '',
                n.COBRO || n.cobro || '',
                n.AUDITOR || n.auditor || ''
            ];
        });

        const csvContent = '\uFEFF' + [
            headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(';'),
            ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
        ].join('\r\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `metricas_novedades_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    descargarJSON() {
        // Implementar exportación JSON
        console.log('Exportando JSON...');
    }

    unmount() {
        // Destruir gráficos
        Object.values(this.charts).forEach(chart => {
            if (chart && chart.destroy) chart.destroy();
        });
        this.charts = {};

        // Destruir Flatpickr
        if (this.fpInstance) {
            this.fpInstance.destroy();
            this.fpInstance = null;
        }

        // Remover modal del body
        this._closeFiltersModal();
        if (this.filtersModalEl) {
            this.filtersModalEl.remove();
            this.filtersModalEl = null;
        }

        // Limpiar referencias globales
        if (window.metricasView === this) {
            window.metricasView = null;
        }
    }
}
