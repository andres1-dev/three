/**
 * CalidadSubView — Vista de Calidad (Analítico)
 * Adaptada del legacy calidad.html a la nueva arquitectura móvil
 */

import { Store } from '../../../state/Store.js';
import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { getSupabaseClient } from '../../../../infrastructure/supabase/SupabaseClient.js';
import { ENV } from '../../../../infrastructure/config/env.js';
import { fetchCalidadFallback } from '../utils/fallbackCalidadService.js';

export class CalidadSubView {
    constructor({ container, dataService, onBack }) {
        this.container = container;
        this.dataService = dataService;
        this.onBack = onBack;
        this.reportes = [];
        this.filteredReportes = [];
        this.charts = {};
        this.dateRangePicker = null;
        this.selectedDateRange = null;
        this.filtroProcesoPlantas = 'TODOS'; // 'TODOS' | 'CONFECCION' | 'TERMINACION'
        this.loadedRange = null;
        this._reloading = null;
    }

    async mount() {
        try {
            // 1. Renderizar skeleton inmediatamente (solo header real + placeholders)
            this._renderSkeleton();

            // 2. Cargar datos en background (reportes + usuarios para mapeo de nombres reales)
            const [reportesRes, usersRes] = await Promise.allSettled([
                this._fetchReportes(),
                this.dataService?.getUsers ? this.dataService.getUsers() : Promise.resolve([])
            ]);

            const reportes = reportesRes.status === 'fulfilled' && Array.isArray(reportesRes.value) ? reportesRes.value : [];
            const users = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value : [];

            // Directorio en memoria para resolución de nombres reales de auditores
            this.usersMap = new Map();
            users.forEach(u => {
                const em = String(u.email || '').toLowerCase().trim();
                const nom = String(u.nombre || u.name || '').trim();
                if (em && nom) {
                    this.usersMap.set(em, nom);
                }
            });

            this.reportes = reportes;
            this.filteredReportes = [...this.reportes];

            this._enrichReportes();
            this.reportes.sort((a, b) => b._date - a._date);

            // 3. Reemplazar skeleton con dashboard real
            this._renderDashboard();
            await this._initDashboard();
        } catch (error) {
            this._renderError(error.message);
        }
    }

    _renderSkeleton() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back-skeleton" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Calidad</h1>
            </div>

            ${appLoaderHtml()}
        `;

        this.container.querySelector('#btn-back-skeleton')?.addEventListener('click', () => this.onBack());
    }

    async _fetchReportes(desde = null, hasta = null) {
        const { currentUser } = Store.getState();
        const sb = getSupabaseClient();

        let filtroProductora = null;

        if (currentUser) {
            const normRol = String(currentUser.rol || currentUser.ROL || '').toUpperCase().trim();
            const isAdminOrMod = Boolean(
                currentUser.isAdmin ||
                currentUser.isModerator ||
                ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
            );

            // Solo Admin y Moderador pueden ver todas las productoras
            if (!isAdminOrMod) {
                const PRODUCTORAS_MAP = {
                    1: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.',
                    2: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.',
                    3: 'HACEMOS MODA S.A.S.',
                    4: 'INVERSIONES URBANA S.A.S.'
                };

                const prodNombre = currentUser.productora || currentUser.PRODUCTORA;
                const idProd = currentUser.idProductora ?? currentUser.id_productora ?? currentUser.ID_PRODUCTORA;

                if (prodNombre && String(prodNombre).trim() !== '') {
                    filtroProductora = String(prodNombre).trim();
                } else if (idProd != null && PRODUCTORAS_MAP[idProd]) {
                    filtroProductora = PRODUCTORAS_MAP[idProd];
                } else if (idProd != null && String(idProd).trim() !== '') {
                    filtroProductora = idProd;
                }
            }
        }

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
            accion: 'LISTAR_CALIDAD',
            desde: ymdDesde,
            hasta: ymdHasta
        };
        if (filtroProductora) body.productora = filtroProductora;

        const functionsUrl = `${ENV.SUPABASE_URL}/functions/v1/desempeno`;

        // 1. Consultar en paralelo BD local y Fallback de la base histórica con rango estricto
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
            fetchCalidadFallback({ 
                productora: filtroProductora,
                fechaInicio: ymdDesde,
                fechaFin: ymdHasta
            })
        ]);

        let localReportes = [];
        if (localRes.status === 'fulfilled' && localRes.value) {
            localReportes = localRes.value.reportes || localRes.value.data || [];
        } else if (localRes.status === 'rejected') {
            console.warn('[CalidadSubView] Falló consulta local de desempeño:', localRes.reason?.message);
        }

        let fallbackReportes = [];
        if (fallbackRes.status === 'fulfilled' && Array.isArray(fallbackRes.value)) {
            fallbackReportes = fallbackRes.value;
        }

        // Si ambos fallaron y no hay ningún dato
        if (!localReportes.length && !fallbackReportes.length && localRes.status === 'rejected') {
            throw new Error('Error al obtener reportes de calidad: ' + (localRes.reason?.message || 'sin conexión'));
        }

        // 2. Fusionar sin duplicar IDs (los datos locales prevalecen sobre el histórico)
        const mapa = new Map();
        fallbackReportes.forEach(r => {
            const id = String(r.id_reporte || r.ID || r.id || '');
            if (id) mapa.set(id, r);
        });
        localReportes.forEach(r => {
            const id = String(r.id_reporte || r.ID || r.id || '');
            if (id) {
                const prev = mapa.get(id) || {};
                mapa.set(id, { ...prev, ...r });
            }
        });

        const merged = Array.from(mapa.values());

        // Registrar el rango realmente consultado para detectar peticiones fuera de él
        this.loadedRange = { desde: ymdDesde, hasta: ymdHasta };
        return merged;
    }

    _enrichReportes() {
        const PRODUCTORAS_MAP = {
            1: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.',
            2: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.',
            3: 'HACEMOS MODA S.A.S.',
            4: 'INVERSIONES URBANA S.A.S.'
        };

        this.reportes.forEach(r => {
            r._date = this._parseFechaLatina(String(r.TIMESTAMP || r.FECHA || r.fecha || '')) || new Date(0);
            r._auditorName = this._getAuditorName(r.email || r.EMAIL || r.correo || r.auditor || r.AUDITOR);
            r._conclusion = String(r.conclusion || r.CONCLUSION || '').toUpperCase();
            r._tipo = String(r.tipo_visita || r.TIPO_VISITA || 'OTRO').toUpperCase();
            r._planta = String(r.planta || r.PLANTA || 'NO DEFINIDA').toUpperCase();
            r._cantidad = parseInt(r.cantidad || r.CANTIDAD || 0, 10) || 0;

            const rawProd = r.productora || r.PRODUCTORA || r.id_productora || r.ID_PRODUCTORA || '';
            const prodNum = Number(rawProd);
            if (!isNaN(prodNum) && PRODUCTORAS_MAP[prodNum]) {
                r._productora = PRODUCTORAS_MAP[prodNum];
            } else if (rawProd) {
                r._productora = String(rawProd).trim();
            } else {
                r._productora = '';
            }
        });
    }

    _parseFechaLatina(d) {
        if (!d) return null;
        if (d instanceof Date) return d;
        let s = String(d).trim();
        if (!s) return null;

        let parsed = new Date(s);
        if (!isNaN(parsed)) return parsed;

        parsed = new Date(s.replace(' ', 'T'));
        if (!isNaN(parsed)) return parsed;

        const parts = s.split(/\s+/);
        const datePart = parts[0];
        const timePart = parts.length > 1 ? parts.slice(1).join(' ') : '00:00:00';

        const sep = datePart.includes('/') ? '/' : (datePart.includes('-') ? '-' : null);
        if (!sep) return new Date(d);

        const dParts = datePart.split(sep);
        if (dParts.length < 3) return new Date(d);

        let year, month, day;
        if (dParts[0].length === 4) { year = dParts[0]; month = dParts[1]; day = dParts[2]; }
        else { day = dParts[0]; month = dParts[1]; year = dParts[2]; }

        return new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00`);
    }

    _getAuditorName(email) {
        if (!email) return 'Desconocido';
        const str = String(email).trim();
        const lowEmail = str.toLowerCase();

        // 1. Buscar en el directorio de personas/usuarios cargado
        if (this.usersMap && this.usersMap.has(lowEmail)) {
            return this.usersMap.get(lowEmail);
        }

        // 2. Si ya viene como nombre y no tiene formato correo con '@'
        if (!str.includes('@') && str.length > 2) {
            return str.replace(/\b\w/g, c => c.toUpperCase());
        }

        // 3. Fallback inteligente: limpiar prefijo de correo y capitalizar
        // ej: "carlos.gomez@creaciones.com" -> "Carlos Gomez"
        const username = lowEmail.split('@')[0];
        const cleaned = username
            .replace(/[._\-+0-9]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        if (cleaned.length > 1) {
            return cleaned.replace(/\b\w/g, c => c.toUpperCase());
        }

        return str;
    }

    _getModalEl() {
        return this.filtersModalEl || document.getElementById('calidadFiltersModal') || this.container;
    }

    _renderError(message) {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Calidad</h1>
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
                <h1 class="page-title">Calidad</h1>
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
                                <p class="filters-modal-subtitle">Filtra por fecha, productora, auditor y tipo</p>
                            </div>
                            <button id="btn-export-csv" class="btn-export-csv-header" title="Exportar CSV">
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
                        <div class="filter-group" id="filterGroupProductora">
                            <label class="filter-label">Productora</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-industry input-icon"></i>
                                <select id="productoraFilter" class="filter-input">
                                    <option value="">Todas las productoras</option>
                                </select>
                            </div>
                        </div>
                        <div class="filter-group">
                            <label class="filter-label">Auditor</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-user-tie input-icon"></i>
                                <select id="filterAuditor" class="filter-input">
                                    <option value="">Todos los Auditores</option>
                                </select>
                            </div>
                        </div>
                        <div class="filter-group">
                            <label class="filter-label">Tipo de Visita</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-tasks input-icon"></i>
                                <select id="filterTipo" class="filter-input">
                                    <option value="">Todos los tipos</option>
                                    <option value="AUDITORIA">Auditoría</option>
                                    <option value="RONDA">Ronda</option>
                                    <option value="CONTRAMUESTRA">Contramuestra</option>
                                    <option value="SEGUIMIENTO">Seguimiento</option>
                                </select>
                            </div>
                        </div>
                        <div class="filter-group">
                            <label class="filter-label">Estado</label>
                            <div class="filter-input-wrap">
                                <i class="fas fa-tag input-icon"></i>
                                <select id="filterEstado" class="filter-input">
                                    <option value="">Todos los estados</option>
                                    <option value="APROBADO">Aprobado</option>
                                    <option value="RECHAZADO">Rechazado</option>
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

            <div id="calidad-dashboard" class="calidad-dashboard">
                <div class="stats-grid">
                    <div class="stat-card">
                        <i class="fas fa-clipboard-list stat-card-icon" style="color: #3b82f6;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background: rgba(59, 130, 246, 0.1); color: #3b82f6;">Total auditado</span>
                            <div class="stat-value" id="kpi-total" style="color: #3b82f6;">0</div>
                            <div class="stat-sub" id="kpi-total-sub">0 unidades</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-check-circle stat-card-icon" style="color: #10b981;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background: rgba(16, 185, 129, 0.1); color: #10b981;">Aprobados</span>
                            <div class="stat-value" id="kpi-ok" style="color: #10b981;">0</div>
                            <div class="stat-sub" id="kpi-ok-sub">0 unidades</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-times-circle stat-card-icon" style="color: #ef4444;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background: rgba(239, 68, 68, 0.1); color: #ef4444;">Rechazados</span>
                            <div class="stat-value" id="kpi-rejected" style="color: #ef4444;">0</div>
                            <div class="stat-sub" id="kpi-rejected-sub">0 unidades</div>
                        </div>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-industry stat-card-icon" style="color: #f97316;"></i>
                        <div class="stat-card-body">
                            <span class="stat-accent" style="background: rgba(249, 115, 22, 0.1); color: #f97316;">Plantas Auditadas</span>
                            <div class="stat-value" id="kpi-plants" style="color: #f97316;">0</div>
                            <div class="stat-sub" id="kpi-plants-sub">0 unidades</div>
                        </div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <h3 class="card-title"><i class="fas fa-chart-bar" style="color: #8b5cf6;"></i> Conformidad <span style="font-size:0.75rem;color:#94a3b8;font-weight:500;">(en unidades)</span></h3>
                        <div class="chart-frame"><canvas id="chartConformidad"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <h3 class="card-title"><i class="fas fa-tasks" style="color: #06b6d4;"></i> Tipos de Visita <span style="font-size:0.75rem;color:#94a3b8;font-weight:500;">(distribución por reportes)</span></h3>
                        <div class="chart-frame"><canvas id="chartTiposVisita"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <h3 class="card-title"><i class="fas fa-user-tie" style="color: #f59e0b;"></i> Productividad por Auditor <span style="font-size:0.75rem;color:#94a3b8;font-weight:500;">(en unidades)</span></h3>
                        <div class="chart-frame"><canvas id="chartAuditor"></canvas></div>
                    </div>
                </div>

                <div class="charts-grid" style="grid-template-columns: 1fr;">
                    <div class="card">
                        <div class="card-title-row">
                            <h3 class="card-title" style="margin-bottom: 0;">
                                <i class="fas fa-building" style="color: #ec4899;"></i> Top 10 Plantas
                                <span id="plantasProcesoSubtitle" style="font-size:0.75rem;color:#94a3b8;font-weight:500;">(por cantidad · Confección vs Terminación)</span>
                            </h3>
                            <div class="chart-toggle" id="togglePlantasProceso">
                                <button type="button" class="active" data-proceso="TODOS">Mixto</button>
                                <button type="button" data-proceso="CONFECCION">Confección</button>
                                <button type="button" data-proceso="TERMINACION">Terminación</button>
                            </div>
                        </div>
                        <div class="chart-frame"><canvas id="chartPlantas"></canvas></div>
                    </div>
                </div>
            </div>
        `;

        this.container.innerHTML = dashboardHtml;

        // Extraer el modal de filtros de this.container y anclarlo a document.body
        // para que sea un verdadero modal en el root stacking context (z-index 1100)
        // y nunca quede debajo de .bottom-nav
        const oldModal = document.getElementById('calidadFiltersModal');
        if (oldModal) oldModal.remove();

        const filtersModal = this.container.querySelector('#filtersModal');
        if (filtersModal) {
            filtersModal.id = 'calidadFiltersModal';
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

        // Toggle Confección / Terminación / Mixto en Top Plantas
        const toggleContainer = this.container.querySelector('#togglePlantasProceso');
        if (toggleContainer) {
            toggleContainer.querySelectorAll('button').forEach(btn => {
                btn.addEventListener('click', () => {
                    toggleContainer.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    this.filtroProcesoPlantas = btn.dataset.proceso || 'TODOS';
                    this._renderPlantasChart(this.filteredReportes);
                });
            });
        }

        // Cerrar al tocar por fuera del modal (backdrop)
        this.filtersModalEl?.addEventListener('click', (e) => {
            if (e.target === this.filtersModalEl) {
                this._closeFiltersModal();
            }
        });

        // Exponer instancia global
        window.calidadView = this;
    }

    _openFiltersModal() {
        this.filtersModalEl?.classList.add('visible');
    }

    _closeFiltersModal() {
        this.filtersModalEl?.classList.remove('visible');
    }

    descargarCSV() {
        if (!this.filteredReportes || this.filteredReportes.length === 0) {
            alert('No hay datos para exportar');
            return;
        }

        const headers = ['Fecha', 'Lote', 'Referencia', 'Planta', 'Productora', 'Auditor', 'Tipo Visita', 'Cantidad', 'Estado'];
        const rows = this.filteredReportes.map(r => [
            r._date && !isNaN(r._date) ? r._date.toISOString().split('T')[0] : '',
            r.lote || r.op || '',
            r.referencia || '',
            r._planta || '',
            r.productora || r._productora || '',
            r._auditorName || '',
            r._tipo || '',
            r._cantidad || 0,
            r._conclusion || ''
        ]);

        const csvContent = '\uFEFF' + [
            headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(';'),
            ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
        ].join('\r\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `reportes_calidad_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    async _initDashboard() {
        // Cargar librerías externas
        await this._loadExternalLibs();

        // Poblar filtros
        this._populateFilters();

        // Inicializar date picker
        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        this.selectedDateRange = [firstDay, today];

        this.dateRangePicker = flatpickr("#dateRangePicker", {
            mode: "range",
            dateFormat: "Y-m-d",
            locale: "es",
            defaultDate: [firstDay, today],
            onChange: (selectedDates) => {
                if (selectedDates.length === 2) {
                    this.selectedDateRange = selectedDates;
                } else if (selectedDates.length === 0) {
                    this.selectedDateRange = null;
                }
            }
        });

        await this.applyFilters();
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
                const reportes = await this._fetchReportes(desde, hasta);
                this.reportes = Array.isArray(reportes) ? reportes : [];
                this.filteredReportes = [...this.reportes];
                this._enrichReportes();
                this.reportes.sort((a, b) => b._date - a._date);
                this._populateFilters();
                return true;
            } catch (error) {
                console.error('[CalidadSubView] Error recargando rango:', error);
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

    _populateFilters() {
        const modal = this._getModalEl();
        const { currentUser } = Store.getState();
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        const isAdminOrMod = Boolean(
            currentUser?.isAdmin ||
            currentUser?.isModerator ||
            ['ADMIN', 'MODERATOR', 'MODERADOR', 'SUPERADMIN'].includes(normRol)
        );

        // Conservar las selecciones actuales antes de reconstruir las opciones
        const prevAuditor = modal.querySelector('#filterAuditor')?.value || '';
        const prevProductora = modal.querySelector('#productoraFilter')?.value || '';

        // Poblar auditor con nombres reales
        const auditores = [...new Set(this.reportes.map(r => r._auditorName))].filter(Boolean).sort();
        const selectAuditor = modal.querySelector('#filterAuditor');
        if (selectAuditor) {
            selectAuditor.innerHTML = '<option value="">Todos los Auditores</option>';
            auditores.forEach(a => {
                const opt = document.createElement('option');
                opt.value = a;
                opt.textContent = a;
                selectAuditor.appendChild(opt);
            });

            if (prevAuditor && Array.from(selectAuditor.options).some(o => o.value === prevAuditor)) {
                selectAuditor.value = prevAuditor;
            }
        }

        // Poblar productora
        const selectProductora = modal.querySelector('#productoraFilter');
        if (selectProductora) {
            selectProductora.innerHTML = '';
            const optionAll = document.createElement('option');
            optionAll.value = '';
            optionAll.textContent = 'Todas las productoras';
            selectProductora.appendChild(optionAll);

            const distinctValues = [...new Set(
                this.reportes.map(r => r._productora || r.productora || r.PRODUCTORA).filter(Boolean)
            )].sort();

            distinctValues.forEach(val => {
                const strVal = String(val).trim();
                const option = document.createElement('option');
                option.value = strVal;
                option.textContent = strVal;
                selectProductora.appendChild(option);
            });

            const hasPrev = prevProductora && Array.from(selectProductora.options).some(o => o.value === prevProductora);

            // Si es un perfil productor sin rol admin, preseleccionar su productora si existe
            if (!hasPrev && !isAdminOrMod && (currentUser?.productora || currentUser?.PRODUCTORA)) {
                const userProd = String(currentUser?.productora || currentUser?.PRODUCTORA).trim();
                if (distinctValues.includes(userProd)) {
                    selectProductora.value = userProd;
                }
            } else if (hasPrev) {
                selectProductora.value = prevProductora;
            }
        }
    }

    async applyFilters() {
        const modal = this._getModalEl();
        let aud = modal.querySelector('#filterAuditor')?.value || '';
        let tipo = modal.querySelector('#filterTipo')?.value || '';
        let estado = modal.querySelector('#filterEstado')?.value || '';
        let productora = modal.querySelector('#productoraFilter')?.value || '';

        let start = null;
        let end = null;
        if (this.selectedDateRange && this.selectedDateRange.length === 2) {
            start = new Date(this.selectedDateRange[0]);
            start.setHours(0, 0, 0, 0);
            end = new Date(this.selectedDateRange[1]);
            end.setHours(23, 59, 59, 999);

            // Si el rango elegido sale del rango ya consultado, volver a consultar
            // la base (local + fallback histórico) antes de filtrar en cliente.
            if (this._isRangeOutsideLoaded(start, end)) {
                const ok = await this._reloadRange(this._ymd(start), this._ymd(end));
                if (!ok) return;
                // Releer los filtros: las opciones se reconstruyeron con los nuevos datos
                aud = modal.querySelector('#filterAuditor')?.value || '';
                tipo = modal.querySelector('#filterTipo')?.value || '';
                estado = modal.querySelector('#filterEstado')?.value || '';
                productora = modal.querySelector('#productoraFilter')?.value || '';
            }
        }

        this.filteredReportes = this.reportes.filter(r => {
            let okAud = !aud || r._auditorName === aud;
            let okTipo = !tipo || r._tipo === tipo;

            let okDate = true;
            if (start && end) {
                const rDate = r._date;
                okDate = (rDate >= start && rDate <= end);
            }
            let okEstado = !estado || (String(r._conclusion || '').toUpperCase() === String(estado || '').toUpperCase());

            let okProductora = true;
            if (productora) {
                const rProd = String(r._productora || r.productora || r.PRODUCTORA || '').trim().toUpperCase();
                const target = String(productora).trim().toUpperCase();
                okProductora = rProd === target || rProd.includes(target) || target.includes(rProd);
            }

            return okAud && okTipo && okDate && okEstado && okProductora;
        });

        this.updateDashboard();
    }

    updateDashboard() {
        this.actualizarKPIs();
        this.updateCharts();
    }

    actualizarKPIs() {
        const total = this.filteredReportes.length;
        const totalUnidades = this.filteredReportes.reduce((s, r) => s + r._cantidad, 0);

        const elTotal = document.getElementById('kpi-total');
        const elTotalSub = document.getElementById('kpi-total-sub');
        if (elTotal) elTotal.innerText = totalUnidades.toLocaleString('es-CO');
        if (elTotalSub) elTotalSub.innerText = `${total.toLocaleString('es-CO')} reporte${total === 1 ? '' : 's'} en el periodo`;

        const oksReports = this.filteredReportes.filter(r => r._conclusion === 'APROBADO');
        const rejsReports = this.filteredReportes.filter(r => r._conclusion === 'RECHAZADO');
        const oks = oksReports.length;
        const rejs = rejsReports.length;
        const oksUnits = oksReports.reduce((s, r) => s + r._cantidad, 0);
        const rejsUnits = rejsReports.reduce((s, r) => s + r._cantidad, 0);

        const elOk = document.getElementById('kpi-ok');
        const elOkSub = document.getElementById('kpi-ok-sub');
        if (elOk) elOk.innerText = oksUnits.toLocaleString('es-CO');
        if (elOkSub) {
            const pct = totalUnidades > 0 ? ((oksUnits / totalUnidades) * 100).toFixed(1) : '0.0';
            elOkSub.innerText = `${oks.toLocaleString('es-CO')} reportes · ${pct}% unidades`;
        }

        const elRejected = document.getElementById('kpi-rejected');
        const elRejectedSub = document.getElementById('kpi-rejected-sub');
        if (elRejected) elRejected.innerText = rejsUnits.toLocaleString('es-CO');
        if (elRejectedSub) {
            const pct = totalUnidades > 0 ? ((rejsUnits / totalUnidades) * 100).toFixed(1) : '0.0';
            elRejectedSub.innerText = `${rejs.toLocaleString('es-CO')} reportes · ${pct}% unidades`;
        }

        const plantas = new Set(this.filteredReportes.map(r => r._planta));
        const elPlants = document.getElementById('kpi-plants');
        const elPlantsSub = document.getElementById('kpi-plants-sub');
        if (elPlants) elPlants.innerText = totalUnidades.toLocaleString('es-CO');
        if (elPlantsSub) elPlantsSub.innerText = `${plantas.size} planta${plantas.size === 1 ? '' : 's'} · ${total.toLocaleString('es-CO')} reportes`;
    }

    updateCharts() {
        const data = this.filteredReportes;

        // ── Gráfico 1: Conformidad (Aprobados vs Rechazados) ──
        this._renderConformidadChart(data);

        // ── Gráfico 2: Tipos de Visita ──
        this._renderTiposVisitaChart(data);

        // ── Gráfico 3: Productividad por Auditor ──
        this._renderAuditorChart(data);

        // ── Gráfico 4: Top 10 Plantas ──
        this._renderPlantasChart(data);
    }

    _renderConformidadChart(data) {
        const ctx = document.getElementById('chartConformidad');
        if (!ctx) return;

        const aprobados = data.filter(r => r._conclusion === 'APROBADO').length;
        const rechazados = data.filter(r => r._conclusion === 'RECHAZADO').length;

        if (this.charts.conformidad) this.charts.conformidad.destroy();

        this.charts.conformidad = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Aprobados', 'Rechazados'],
                datasets: [{
                    label: 'Unidades',
                    data: [aprobados, rechazados],
                    backgroundColor: ['rgba(16, 185, 129, 0.32)', 'rgba(239, 68, 68, 0.32)'],
                    borderRadius: 6,
                    maxBarThickness: 48
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
                    y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } }
                }
            }
        });
    }

    _renderTiposVisitaChart(data) {
        const ctx = document.getElementById('chartTiposVisita');
        if (!ctx) return;

        // Colores translúcidos suaves alineados al diseño de las demás gráficas
        const TIPO_COLORS = {
            'AUDITORIA':     { bg: 'rgba(59, 130, 246, 0.28)',  border: 'rgba(59, 130, 246, 0.65)' },
            'MUESTRA':       { bg: 'rgba(245, 158, 11, 0.28)',  border: 'rgba(245, 158, 11, 0.65)' },
            'CONTRAMUESTRA': { bg: 'rgba(139, 92, 246, 0.28)',  border: 'rgba(139, 92, 246, 0.65)' },
            'SEGUIMIENTO':   { bg: 'rgba(16, 185, 129, 0.28)',  border: 'rgba(16, 185, 129, 0.65)' },
            'RONDA':         { bg: 'rgba(236, 72, 153, 0.28)',  border: 'rgba(236, 72, 153, 0.65)' },
        };
        const DEFAULT_COLOR = { bg: 'rgba(100, 116, 139, 0.22)', border: 'rgba(100, 116, 139, 0.5)' };

        const tipos = {};
        data.forEach(r => {
            const tipo = r._tipo || 'OTRO';
            if (!tipos[tipo]) tipos[tipo] = { count: 0, cantidad: 0 };
            tipos[tipo].count++;
            tipos[tipo].cantidad += (r._cantidad || 0);
        });

        const labels = Object.keys(tipos);
        const values = labels.map(l => tipos[l].count);
        const cantidades = labels.map(l => tipos[l].cantidad);
        const bgColors = labels.map(l => (TIPO_COLORS[l] || DEFAULT_COLOR).bg);
        const borderColors = labels.map(l => (TIPO_COLORS[l] || DEFAULT_COLOR).border);

        if (this.charts.tiposVisita) this.charts.tiposVisita.destroy();

        this.charts.tiposVisita = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: values,
                    backgroundColor: bgColors,
                    borderWidth: 0,
                    borderColor: 'transparent',
                    hoverOffset: 0,
                    hoverBorderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '58%',
                animation: false,
                hover: {
                    mode: 'nearest',
                    intersect: true
                },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            padding: 16,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            font: { size: 11, weight: '600' },
                            color: '#475569'
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        titleFont: { size: 13, weight: '700' },
                        bodyFont: { size: 12 },
                        padding: 12,
                        cornerRadius: 10,
                        callbacks: {
                            label: function(context) {
                                const idx = context.dataIndex;
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const pct = total > 0 ? ((values[idx] / total) * 100).toFixed(1) : '0.0';
                                return [
                                    ` ${labels[idx]}: ${values[idx].toLocaleString('es-CO')} reportes (${pct}%)`,
                                    ` Cantidad auditada: ${cantidades[idx].toLocaleString('es-CO')} uds`
                                ];
                            }
                        }
                    }
                }
            }
        });
    }

    _renderAuditorChart(data) {
        const ctx = document.getElementById('chartAuditor');
        if (!ctx) return;

        const auditores = {};
        data.forEach(r => {
            const auditor = r._auditorName || 'Sin auditor';
            if (!auditores[auditor]) auditores[auditor] = { count: 0, cantidad: 0 };
            auditores[auditor].count++;
            auditores[auditor].cantidad += (r._cantidad || 0);
        });

        // Ordenar por productividad (reportes) descendente, top 10
        const sorted = Object.entries(auditores)
            .sort((a, b) => b[1].count - a[1].count)
            .slice(0, 10);

        const labels = sorted.map(l => l[0]);
        const values = sorted.map(l => l[1].count);
        const cantidades = sorted.map(l => l[1].cantidad);

        if (this.charts.auditor) this.charts.auditor.destroy();

        this.charts.auditor = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Reportes',
                    data: values,
                    backgroundColor: 'rgba(245, 158, 11, 0.28)',
                    borderColor: 'rgba(245, 158, 11, 0.65)',
                    borderWidth: 1,
                    borderRadius: 6,
                    maxBarThickness: 26
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        titleFont: { size: 13, weight: '700' },
                        bodyFont: { size: 12 },
                        padding: 12,
                        cornerRadius: 10,
                        callbacks: {
                            title: function(items) {
                                const idx = items[0]?.dataIndex;
                                return labels[idx] || ''; // Nombre completo siempre disponible al tocar/pasar el cursor
                            },
                            label: function(context) {
                                const idx = context.dataIndex;
                                return [
                                    ` Reportes: ${values[idx].toLocaleString('es-CO')}`,
                                    ` Cantidad auditada: ${cantidades[idx].toLocaleString('es-CO')} uds`
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: 'rgba(0,0,0,0.05)' },
                        ticks: {
                            precision: 0
                        }
                    },
                    y: {
                        beginAtZero: true,
                        grid: { display: false },
                        ticks: {
                            font: { size: 11, weight: '500' },
                            color: '#475569',
                            callback: function(val) {
                                const label = this.getLabelForValue(val) || '';
                                return label.length > 18 ? label.substring(0, 16) + '…' : label;
                            }
                        }
                    }
                }
            }
        });
    }

    _renderPlantasChart(data) {
        const ctx = document.getElementById('chartPlantas');
        if (!ctx) return;

        const subTitleEl = document.getElementById('plantasProcesoSubtitle');
        const modo = this.filtroProcesoPlantas || 'TODOS';

        // Agrupar por planta
        const plantasMap = {};
        data.forEach(r => {
            const planta = r._planta || 'SIN PLANTA';
            const proceso = String(r.proceso || r.PROCESO || '').toUpperCase().trim();
            const esConfeccion = proceso === 'CONFECCION' || proceso === 'CONFECCIÓN';
            const cant = r._cantidad || 0;

            if (!plantasMap[planta]) plantasMap[planta] = { confeccion: 0, terminacion: 0, total: 0 };
            if (esConfeccion) {
                plantasMap[planta].confeccion += cant;
            } else {
                plantasMap[planta].terminacion += cant;
            }
            plantasMap[planta].total += cant;
        });

        let sorted = [];
        let datasets = [];

        if (modo === 'CONFECCION') {
            if (subTitleEl) subTitleEl.textContent = '(por cantidad · Solo Confección)';
            // Filtrar y ordenar únicamente por Confección
            sorted = Object.entries(plantasMap)
                .filter(([_, val]) => val.confeccion > 0)
                .sort((a, b) => b[1].confeccion - a[1].confeccion)
                .slice(0, 10);

            const labels = sorted.map(p => p[0]);
            const confeccionValues = sorted.map(p => p[1].confeccion);

            datasets = [{
                label: 'Confección',
                data: confeccionValues,
                backgroundColor: 'rgba(59, 130, 246, 0.28)',
                borderColor: 'rgba(59, 130, 246, 0.65)',
                borderWidth: 1,
                borderRadius: 6,
                maxBarThickness: 28
            }];
        } else if (modo === 'TERMINACION') {
            if (subTitleEl) subTitleEl.textContent = '(por cantidad · Solo Terminación)';
            // Filtrar y ordenar únicamente por Terminación
            sorted = Object.entries(plantasMap)
                .filter(([_, val]) => val.terminacion > 0)
                .sort((a, b) => b[1].terminacion - a[1].terminacion)
                .slice(0, 10);

            const labels = sorted.map(p => p[0]);
            const terminacionValues = sorted.map(p => p[1].terminacion);

            datasets = [{
                label: 'Terminación',
                data: terminacionValues,
                backgroundColor: 'rgba(236, 72, 153, 0.28)',
                borderColor: 'rgba(236, 72, 153, 0.65)',
                borderWidth: 1,
                borderRadius: 6,
                maxBarThickness: 28
            }];
        } else {
            // Mixto (TODOS)
            if (subTitleEl) subTitleEl.textContent = '(por cantidad · Confección vs Terminación)';
            sorted = Object.entries(plantasMap)
                .filter(([_, val]) => val.total > 0)
                .sort((a, b) => b[1].total - a[1].total)
                .slice(0, 10);

            const labels = sorted.map(p => p[0]);
            const confeccionValues = sorted.map(p => p[1].confeccion);
            const terminacionValues = sorted.map(p => p[1].terminacion);

            datasets = [
                {
                    label: 'Confección',
                    data: confeccionValues,
                    backgroundColor: 'rgba(59, 130, 246, 0.28)',
                    borderColor: 'rgba(59, 130, 246, 0.65)',
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: 'Terminación',
                    data: terminacionValues,
                    backgroundColor: 'rgba(236, 72, 153, 0.28)',
                    borderColor: 'rgba(236, 72, 153, 0.65)',
                    borderWidth: 1,
                    borderRadius: 4
                }
            ];
        }

        const labels = sorted.map(p => p[0]);

        if (this.charts.plantas) this.charts.plantas.destroy();

        this.charts.plantas = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: {
                        position: 'top',
                        display: modo === 'TODOS',
                        labels: {
                            padding: 14,
                            usePointStyle: true,
                            pointStyle: 'circle',
                            font: { size: 11, weight: '600' },
                            color: '#475569'
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        titleFont: { size: 13, weight: '700' },
                        bodyFont: { size: 12 },
                        padding: 12,
                        cornerRadius: 10,
                        callbacks: {
                            afterBody: function(tooltipItems) {
                                if (modo !== 'TODOS') return '';
                                const idx = tooltipItems[0]?.dataIndex;
                                if (idx == null) return '';
                                const item = sorted[idx];
                                if (!item) return '';
                                return `Total: ${item[1].total.toLocaleString('es-CO')} uds`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        stacked: modo === 'TODOS',
                        beginAtZero: true,
                        grid: { color: 'rgba(0,0,0,0.05)' },
                        ticks: {
                            callback: function(val) {
                                return val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val;
                            }
                        }
                    },
                    y: {
                        stacked: modo === 'TODOS',
                        beginAtZero: true,
                        grid: { display: false },
                        ticks: {
                            font: { size: 10 },
                            callback: function(val) {
                                const label = this.getLabelForValue(val);
                                return label && label.length > 22 ? label.substring(0, 20) + '…' : label;
                            }
                        }
                    }
                }
            }
        });
    }

    async recargarDatos() {
        try {
            const reportes = await this._fetchReportes();
            this.reportes = reportes || [];
            this._enrichReportes();
            this.reportes.sort((a, b) => b._date - a._date);

            // Resetear filtros
            if (this.dateRangePicker) {
                const today = new Date();
                const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
                this.dateRangePicker.setDate([firstDay, today]);
                this.selectedDateRange = [firstDay, today];
            }

            const modal = this._getModalEl();
            if (modal.querySelector('#filterAuditor')) modal.querySelector('#filterAuditor').value = '';
            if (modal.querySelector('#filterTipo')) modal.querySelector('#filterTipo').value = '';
            if (modal.querySelector('#filterEstado')) modal.querySelector('#filterEstado').value = '';
            if (modal.querySelector('#productoraFilter')) modal.querySelector('#productoraFilter').value = '';

            await this.applyFilters();
        } catch (error) {
            console.error('Error al recargar:', error);
            alert('Error al recargar datos: ' + error.message);
        }
    }

    unmount() {
        // Destruir gráficos
        Object.values(this.charts).forEach(chart => {
            if (chart && chart.destroy) chart.destroy();
        });
        this.charts = {};

        // Destruir Flatpickr
        if (this.dateRangePicker) {
            this.dateRangePicker.destroy();
            this.dateRangePicker = null;
        }

        // Remover modal del body
        this._closeFiltersModal();
        if (this.filtersModalEl) {
            this.filtersModalEl.remove();
            this.filtersModalEl = null;
        }

        // Limpiar referencias globales
        if (window.calidadView === this) {
            window.calidadView = null;
        }
    }
}
