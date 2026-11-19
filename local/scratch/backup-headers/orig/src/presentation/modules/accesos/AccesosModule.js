import { Store } from '../../state/Store.js';
import { Toast } from '../../components/Toast.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { Roles, RoleMetadata } from '../../../core/domain/constants/Roles.js';
import {
    AccessConfig,
    ALL_MODULES,
    ALWAYS_VISIBLE,
    ADMIN_ONLY
} from '../../../core/domain/constants/AccessConfig.js';

// Roles que el ADMIN puede configurar
const ROLES_GESTIONABLES = [
    Roles.MODERATOR,
    Roles.USER_C,
    Roles.USER_P,
    Roles.USER_I,
    Roles.GUEST,
];

export class AccesosModule {
    constructor({ router, dataService }) {
        this.router       = router;
        this.dataService  = dataService;
        this.container    = null;
        this.currentTab   = 'roles'; // 'roles' | 'fallbacks' | 'usuarios'
        this._rolActivo   = Roles.USER_C;
        this._config      = null;
        this._pendientes  = {};
        this.fallbackConfig = Store.getState().fallbackConfig || {
            master: true,
            calidad: true,
            metricas: true,
            mis_reportes: true,
            sync: true
        };
        this.usuariosList = [];
        this.searchQuery  = '';
    }

    async mount(viewport) {
        const { currentUser } = Store.getState();
        const normRol = String(currentUser?.rol || currentUser?.ROL || '').toUpperCase().trim();
        const isAdmin = Boolean(currentUser?.isAdmin || ['ADMIN', 'SUPERADMIN'].includes(normRol));

        if (!currentUser || !isAdmin) {
            viewport.innerHTML = `
                <div style="padding:48px 24px;text-align:center;">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#94a3b8" stroke-width="1.5" style="margin-bottom:16px;display:block;margin-inline:auto;">
                        <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                    <p style="font-weight:600;margin:0 0 6px;">Acceso restringido</p>
                    <p style="font-size:.875rem;color:#64748b;margin:0;">Solo el administrador puede gestionar accesos y seguridad.</p>
                </div>`;
            return;
        }

        this.container = document.createElement('div');
        this.container.className = 'mod-accesos';
        this.container.innerHTML = this._html();

        viewport.innerHTML = '';
        viewport.appendChild(this.container);
        this._bindEvents();

        // Cargar configuración de accesos y fallbacks en paralelo
        await this._cargarDatosIniciales();
    }

    // ─── HTML Base con Tabs ───────────────────────────────────────────────────
    _html() {
        return `
            <div class="page-header">
                <button class="icon-btn back-btn" id="acc-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Accesos</h1>
            </div>

            <!-- Navegación por Tabs (oculta durante la carga inicial) -->
            <div class="acc-tabs" id="acc-tabs" style="display:none;">
                <button class="acc-tab active" data-tab="roles">Roles</button>
                <button class="acc-tab" data-tab="fallbacks">Fallbacks</button>
                <button class="acc-tab" data-tab="usuarios">Usuarios</button>
            </div>

            <!-- Loader global (SVG animado) -->
            <div id="acc-skeleton">
                ${appLoaderHtml()}
            </div>

            <!-- TAB 1: Roles y Módulos -->
            <div id="acc-view-roles" style="display:none;">
                <div class="acc-role-card" id="acc-role-card">
                    <div class="acc-role-icon-box" id="acc-role-icon-box">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                            <circle cx="9" cy="7" r="4"/>
                            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                        </svg>
                    </div>
                    <div class="acc-role-picker-body">
                        <span class="acc-role-picker-caption">Rol a configurar</span>
                        <div class="acc-role-select-wrap">
                            <select id="acc-role-select" class="acc-role-select" aria-label="Seleccionar rol"></select>
                            <svg class="acc-role-select-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </div>
                    </div>
                </div>
                <div class="acc-permisos-list" id="acc-permisos-list"></div>
            </div>

            <!-- TAB 2: Control de Fallbacks & Egreso -->
            <div id="acc-view-fallbacks" class="acc-fallbacks-view" style="display:none;">
                <!-- Master Principal -->
                <div class="acc-master-card" id="acc-master-card">
                    <div class="acc-master-content">
                        <h4 class="acc-master-title">Fallbacks Externos Globales</h4>
                        <p class="acc-master-desc">Control maestro de integración con base de datos externa</p>
                    </div>
                    <label class="acc-toggle" style="--toggle-color:#6366f1;">
                        <input type="checkbox" id="fb-toggle-master">
                        <span class="acc-toggle-slider"></span>
                    </label>
                </div>

                <!-- Subvistas Individuales -->
                <div class="acc-fallbacks-subview">
                    <div class="acc-fallback-subview-header">
                        <span class="acc-fallback-subview-label">Integraciones individuales</span>
                    </div>

                    <div class="acc-fallback-item">
                        <div class="acc-fallback-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                <polyline points="14 2 14 8 20 8"/>
                                <line x1="16" y1="13" x2="8" y2="13"/>
                                <line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                        </div>
                        <div class="acc-fallback-text">
                            <div class="acc-fallback-name">Reportes de Calidad</div>
                            <div class="acc-fallback-desc">KPIs y gráficas históricas</div>
                        </div>
                        <label class="acc-toggle" style="--toggle-color:#6366f1;">
                            <input type="checkbox" id="fb-toggle-calidad" data-fb="calidad">
                            <span class="acc-toggle-slider"></span>
                        </label>
                    </div>

                    <div class="acc-fallback-item">
                        <div class="acc-fallback-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="18" y1="20" x2="18" y2="10"/>
                                <line x1="12" y1="20" x2="12" y2="4"/>
                                <line x1="6" y1="20" x2="6" y2="14"/>
                            </svg>
                        </div>
                        <div class="acc-fallback-text">
                            <div class="acc-fallback-name">Métricas de Novedades</div>
                            <div class="acc-fallback-desc">KPIs de órdenes y cobros</div>
                        </div>
                        <label class="acc-toggle" style="--toggle-color:#6366f1;">
                            <input type="checkbox" id="fb-toggle-metricas" data-fb="metricas">
                            <span class="acc-toggle-slider"></span>
                        </label>
                    </div>

                    <div class="acc-fallback-item">
                        <div class="acc-fallback-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                            </svg>
                        </div>
                        <div class="acc-fallback-text">
                            <div class="acc-fallback-name">Archivo — Mis Reportes</div>
                            <div class="acc-fallback-desc">Reportes del día por auditor</div>
                        </div>
                        <label class="acc-toggle" style="--toggle-color:#6366f1;">
                            <input type="checkbox" id="fb-toggle-mis-reportes" data-fb="mis_reportes">
                            <span class="acc-toggle-slider"></span>
                        </label>
                    </div>

                    <div class="acc-fallback-item">
                        <div class="acc-fallback-icon">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M17.5 19c0-1.7-1.3-3-3-3h-11c-1.7 0-3 1.3-3 3"/>
                                <path d="M17.5 9c0-1.7-1.3-3-3-3h-11c-1.7 0-3 1.3-3 3"/>
                                <path d="M19 10.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z"/>
                            </svg>
                        </div>
                        <div class="acc-fallback-text">
                            <div class="acc-fallback-name">Sincronización Automática</div>
                            <div class="acc-fallback-desc">Lotes y producciones en segundo plano</div>
                        </div>
                        <label class="acc-toggle" style="--toggle-color:#6366f1;">
                            <input type="checkbox" id="fb-toggle-sync" data-fb="sync">
                            <span class="acc-toggle-slider"></span>
                        </label>
                    </div>
                </div>
            </div>

            <!-- TAB 3: Usuarios, Sesiones & Baneo -->
            <div id="acc-view-usuarios" class="acc-users-view" style="display:none;">
                <div class="acc-users-toolbar">
                    <div class="acc-search-wrap">
                        <svg class="acc-search-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"></circle>
                            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                        </svg>
                        <input type="text" id="acc-users-search" class="acc-search-input" placeholder="Buscar colaborador por nombre, email o rol..." autocomplete="off">
                    </div>
                    <button id="acc-btn-panic" class="acc-btn-panic" title="Cerrar todas las sesiones activas">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/>
                            <line x1="12" y1="2" x2="12" y2="12"/>
                        </svg>
                    </button>
                </div>

                <div id="acc-users-list" style="display:flex;flex-direction:column;gap:10px;">
                    <!-- Se puebla dinámicamente -->
                </div>
            </div>

            <!-- Footer de Guardar Cambios (Solo pestaña Roles) -->
            <div class="acc-footer" id="acc-footer" style="display:none;">
                <button class="btn btn-secondary" id="acc-btn-cancelar">Cancelar</button>
                <button class="btn btn-primary" id="acc-btn-guardar">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                        <polyline points="17 21 17 13 7 13 7 21"/>
                        <polyline points="7 3 7 8 15 8"/>
                    </svg>
                    Guardar cambios
                </button>
            </div>
        `;
    }

    // ─── Carga Inicial ────────────────────────────────────────────────────────
    async _cargarDatosIniciales() {
        try {
            const [configRes, fallbacksRes] = await Promise.allSettled([
                AccessConfig.fetch(this.dataService),
                this.dataService.getConfigFallbacks()
            ]);

            if (configRes.status === 'fulfilled' && configRes.value) {
                this._config = configRes.value;
            } else {
                this._config = AccessConfig.fromDefaults();
            }

            if (fallbacksRes.status === 'fulfilled' && fallbacksRes.value) {
                this.fallbackConfig = fallbacksRes.value;
                Store.setFallbackConfig(this.fallbackConfig);
            }
        } catch (_) {
            this._config = AccessConfig.fromDefaults();
        } finally {
            const sk = this.container?.querySelector('#acc-skeleton');
            if (sk) sk.style.display = 'none';
            const tabs = this.container?.querySelector('#acc-tabs');
            if (tabs) tabs.style.display = '';

            this._switchTab(this.currentTab);
            this._renderSelectRoles();
            this._renderPermisos();
            this._renderFallbacks();
        }
    }

    // ─── Manejo de Pestañas ───────────────────────────────────────────────────
    _switchTab(tabName) {
        this.currentTab = tabName;

        this.container?.querySelectorAll('.acc-tab').forEach(t => {
            t.classList.toggle('active', t.dataset.tab === tabName);
        });

        const vRoles = this.container?.querySelector('#acc-view-roles');
        const vFallbacks = this.container?.querySelector('#acc-view-fallbacks');
        const vUsuarios = this.container?.querySelector('#acc-view-usuarios');
        const footer = this.container?.querySelector('#acc-footer');

        if (vRoles) vRoles.style.display = tabName === 'roles' ? 'block' : 'none';
        if (vFallbacks) vFallbacks.style.display = tabName === 'fallbacks' ? 'flex' : 'none';
        if (vUsuarios) vUsuarios.style.display = tabName === 'usuarios' ? 'flex' : 'none';

        if (tabName !== 'roles' && footer) {
            footer.style.display = 'none';
        } else if (tabName === 'roles' && Object.keys(this._pendientes).length > 0 && footer) {
            footer.style.display = 'flex';
        }

        if (tabName === 'usuarios' && this.usuariosList.length === 0) {
            this._cargarUsuariosSeguridad();
        }
    }

    // ─── TAB 1: Roles y Permisos ─────────────────────────────────────────────
    _renderSelectRoles() {
        const select  = this.container?.querySelector('#acc-role-select');
        const iconBox = this.container?.querySelector('#acc-role-icon-box');
        if (!select) return;

        select.innerHTML = ROLES_GESTIONABLES.map(rol => {
            const meta     = RoleMetadata[rol] || {};
            const selected = rol === this._rolActivo ? 'selected' : '';
            return `<option value="${rol}" ${selected}>${meta.label || rol}</option>`;
        }).join('');

        const updateTheme = (rol) => {
            const meta = RoleMetadata[rol] || {};
            if (iconBox) {
                iconBox.style.background = (meta.color || '#6366f1') + '15';
                iconBox.style.color = meta.color || '#6366f1';
            }
        };

        updateTheme(this._rolActivo);

        select.onchange = (e) => {
            this._rolActivo = e.target.value;
            updateTheme(this._rolActivo);
            this._renderPermisos();
        };
    }

    _renderPermisos() {
        const container = this.container?.querySelector('#acc-permisos-list');
        if (!container || !this._config) return;

        const rol       = this._rolActivo;
        const allConfig = this._config.getAll();
        const rolConfig = allConfig[rol] || {};
        const pending   = this._pendientes[rol] || {};
        const effective = { ...rolConfig, ...pending };
        const meta      = RoleMetadata[rol] || {};
        const grupos    = {};

        const modulosConfigurables = ALL_MODULES.filter(mod => !ADMIN_ONLY.has(mod.id));

        for (const mod of modulosConfigurables) {
            if (!grupos[mod.grupo]) grupos[mod.grupo] = [];
            grupos[mod.grupo].push(mod);
        }

        let html = '';
        for (const [grupo, mods] of Object.entries(grupos)) {
            html += `<div class="acc-group-label">${grupo}</div>`;
            for (const mod of mods) {
                const locked   = ALWAYS_VISIBLE.has(mod.id);
                const checked  = locked ? true : (effective[mod.id] === true);
                const modified = !locked && (pending[mod.id] !== undefined);

                html += `
                    <div class="acc-perm-row ${locked ? 'acc-perm-locked' : ''}">
                        <div class="acc-perm-info">
                            <span class="acc-perm-label">${mod.label}</span>
                            ${modified ? '<span class="acc-perm-badge">Sin guardar</span>' : ''}
                            ${locked   ? '<span class="acc-perm-badge acc-perm-badge-lock">Sistema</span>' : ''}
                        </div>
                        <label class="acc-toggle ${locked ? 'acc-toggle-disabled' : ''}" style="--toggle-color:${meta.color || '#10b981'}">
                            <input type="checkbox"
                                data-module="${mod.id}"
                                data-rol="${rol}"
                                ${checked  ? 'checked'  : ''}
                                ${locked   ? 'disabled' : ''}
                            />
                            <span class="acc-toggle-slider"></span>
                        </label>
                    </div>`;
            }
        }

        container.innerHTML = html;

        container.querySelectorAll('input[type="checkbox"]:not([disabled])').forEach(chk => {
            chk.addEventListener('change', () => {
                this._onToggle(chk.dataset.rol, chk.dataset.module, chk.checked);
            });
        });
    }

    _onToggle(rol, moduleId, value) {
        if (!this._pendientes[rol]) this._pendientes[rol] = {};
        this._pendientes[rol][moduleId] = value;

        const footer = this.container?.querySelector('#acc-footer');
        if (footer && this.currentTab === 'roles') footer.style.display = 'flex';

        this._renderPermisos();
    }

    async _guardar() {
        const btn = this.container?.querySelector('#acc-btn-guardar');
        if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }

        try {
            for (const [rol, cambios] of Object.entries(this._pendientes)) {
                if (Object.keys(cambios).length === 0) continue;
                const allConfig = this._config.getAll();
                const rolConfig = allConfig[rol] || {};
                const permisos  = { ...rolConfig, ...cambios };
                await this.dataService.setRolAccesos(rol, permisos);
            }

            this._config     = await AccessConfig.fetch(this.dataService);
            this._pendientes = {};

            const footer = this.container?.querySelector('#acc-footer');
            if (footer) footer.style.display = 'none';

            Toast.success('Accesos guardados en Supabase.');
            this._renderPermisos();
            this.router?.invalidatePreload?.('apps');
        } catch (err) {
            Toast.error('Error al guardar: ' + (err.message || 'Sin conexión.'));
        } finally {
            if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
        }
    }

    _cancelar() {
        this._pendientes = {};
        const footer = this.container?.querySelector('#acc-footer');
        if (footer) footer.style.display = 'none';
        this._renderPermisos();
        Toast.info('Cambios descartados.');
    }

    _confirmarReset() {
        const id = 'acc-reset-modal';
        document.getElementById(id)?.remove();

        const backdrop = document.createElement('div');
        backdrop.id    = id;
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;';
        backdrop.innerHTML = `
            <div style="background:#fff;border-radius:16px 16px 0 0;padding:28px 24px 36px;width:100%;max-width:480px;box-shadow:0 -4px 24px rgba(0,0,0,.12);">
                <p style="font-weight:700;font-size:1rem;margin:0 0 8px;">¿Restaurar valores por defecto?</p>
                <p style="font-size:.875rem;color:#64748b;margin:0 0 24px;">Todos los permisos personalizados de roles volverán a los valores de fábrica.</p>
                <div style="display:flex;gap:12px;">
                    <button id="acc-reset-cancel"  class="btn btn-secondary" style="flex:1;">Cancelar</button>
                    <button id="acc-reset-confirm" class="btn btn-primary"   style="flex:1;background:#ef4444;">Restaurar</button>
                </div>
            </div>`;

        document.body.appendChild(backdrop);

        backdrop.querySelector('#acc-reset-cancel').addEventListener('click', () => backdrop.remove());
        backdrop.querySelector('#acc-reset-confirm').addEventListener('click', async () => {
            const confirmBtn = backdrop.querySelector('#acc-reset-confirm');
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Restaurando...';
            try {
                await this.dataService.resetAccesos();
                this._config     = await AccessConfig.fetch(this.dataService);
                this._pendientes = {};
                backdrop.remove();
                const footer = this.container?.querySelector('#acc-footer');
                if (footer) footer.style.display = 'none';
                this._renderPermisos();
                Toast.success('Accesos restaurados.');
                this.router?.invalidatePreload?.('apps');
            } catch (err) {
                Toast.error('Error al restaurar: ' + (err.message || 'Sin conexión.'));
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Restaurar';
            }
        });
        backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.remove(); });
    }

    // ─── TAB 2: Control de Fallbacks ──────────────────────────────────────────
    _renderFallbacks() {
        const cfg = this.fallbackConfig || {};
        const isMaster = cfg.master !== false;

        const masterCard = this.container?.querySelector('#acc-master-card');
        const chkMaster  = this.container?.querySelector('#fb-toggle-master');
        if (chkMaster) chkMaster.checked = isMaster;
        if (masterCard) masterCard.classList.toggle('active', isMaster);

        const keys = ['calidad', 'metricas', 'mis_reportes', 'sync'];
        keys.forEach(key => {
            const chk = this.container?.querySelector(`#fb-toggle-${key.replace('_', '-')}`);
            if (chk) {
                chk.checked = isMaster && cfg[key] !== false;
                chk.disabled = !isMaster;
            }
        });
    }

    async _onFallbackToggle(key, value) {
        const nextCfg = { ...this.fallbackConfig };

        if (key === 'master') {
            nextCfg.master = value;
        } else {
            nextCfg[key] = value;
        }

        this.fallbackConfig = nextCfg;
        Store.setFallbackConfig(nextCfg);
        this._renderFallbacks();

        try {
            await this.dataService.setConfigFallbacks(nextCfg);
            Toast.success(value ? `Fallback "${key}" activado.` : `Fallback "${key}" desactivado.`);
        } catch (err) {
            Toast.error('Error al sincronizar switches: ' + err.message);
        }
    }

    // ─── TAB 3: Usuarios, Sesiones y Seguridad ────────────────────────────────
    async _cargarUsuariosSeguridad() {
        const listContainer = this.container?.querySelector('#acc-users-list');
        if (listContainer) {
            listContainer.innerHTML = `
                <div style="padding:32px;text-align:center;color:#64748b;">
                    <div class="spinner" style="margin:0 auto 12px;width:28px;height:28px;border:3px solid #e2e8f0;border-top-color:#6366f1;border-radius:50%;animation:spin 1s linear infinite;"></div>
                    <p style="font-size:0.875rem;">Cargando colaboradores y sesiones activas...</p>
                </div>`;
        }

        try {
            const users = await this.dataService.listarUsuariosSeguridad();
            this.usuariosList = users || [];

            this._renderUsuariosList();
        } catch (err) {
            if (listContainer) {
                listContainer.innerHTML = `
                    <div style="padding:32px;text-align:center;color:#ef4444;">
                        <p style="font-weight:600;margin:0 0 6px;">Error al cargar usuarios</p>
                        <p style="font-size:0.8125rem;color:#64748b;">${err.message}</p>
                        <button class="btn btn-secondary" id="acc-btn-retry-users" style="margin-top:12px;">Reintentar</button>
                    </div>`;
                listContainer.querySelector('#acc-btn-retry-users')?.addEventListener('click', () => this._cargarUsuariosSeguridad());
            }
        }
    }

    _renderUsuariosList() {
        const listContainer = this.container?.querySelector('#acc-users-list');
        if (!listContainer) return;

        const query = this.searchQuery.toLowerCase().trim();
        const filtered = this.usuariosList.filter(u => {
            if (!query) return true;
            const name  = String(u.nombre || '').toLowerCase();
            const email = String(u.email || '').toLowerCase();
            const rol   = String(u.rol || '').toLowerCase();
            return name.includes(query) || email.includes(query) || rol.includes(query);
        });

        if (filtered.length === 0) {
            listContainer.innerHTML = `
                <div style="padding:40px 20px;text-align:center;color:#94a3b8;">
                    <p style="font-weight:600;margin:0 0 4px;">No se encontraron usuarios</p>
                    <p style="font-size:0.8125rem;">Intenta con otro término de búsqueda.</p>
                </div>`;
            return;
        }

        // Normalizar campo has_biometry (puede venir como booleano o truthy string)
        filtered.forEach(u => { u.has_biometry = Boolean(u.has_biometry); });

        listContainer.innerHTML = filtered.map(u => {
            const nombreCompleto = String(u.nombre || u.email || 'U');
            const parts = nombreCompleto.trim().split(/\s+/).filter(Boolean);
            const initials = parts.length >= 2
                ? (parts[0][0] + parts[1][0]).toUpperCase()
                : nombreCompleto.substring(0, 2).toUpperCase();
            const displayNombre = u.nombre || u.email || '—';
            const metaRol  = RoleMetadata[u.rol] || {};
            const isBanned = Boolean(u.banned);

            return `
                <div class="acc-user-card ${isBanned ? 'is-banned' : ''}" data-user-id="${u.id}">
                    <div class="acc-user-top">
                        <span class="acc-badge badge-role" style="background:${(metaRol.color || '#6366f1')}15;color:${metaRol.color || '#4f46e5'};">
                            ${metaRol.label || u.rol}
                        </span>
                        <div class="acc-user-top-right">
                            <span class="acc-bio-dot ${u.has_biometry ? 'bio-on' : 'bio-off'}" title="${u.has_biometry ? 'Biometría activa' : 'Sin biometría'}"></span>
                            ${isBanned ? `<span class="acc-badge badge-banned">Baneado</span>` : ''}
                        </div>
                    </div>
                    <div class="acc-user-body">
                        <div class="acc-user-avatar" style="background:${(metaRol.color || '#6366f1')}18;color:${metaRol.color || '#6366f1'};">
                            ${initials}
                        </div>
                        <div class="acc-user-info">
                            <h4 class="acc-user-name">${displayNombre}${u.is_current ? ' <span class="acc-user-current">(Tú)</span>' : ''}</h4>
                            <p class="acc-user-email">${u.email}</p>
                        </div>
                    </div>
                    ${!u.is_current ? `
                    <div class="acc-user-actions">
                        <button class="acc-action-btn btn-signout" data-action="signout" data-id="${u.id}" data-email="${u.email}" title="Cerrar sesiones activas">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                            Cerrar sesión
                        </button>
                        <button class="acc-action-btn ${isBanned ? 'btn-unban' : 'btn-ban'}" data-action="toggle-ban" data-id="${u.id}" data-banned="${isBanned}">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                            ${isBanned ? 'Desbanear' : 'Banear'}
                        </button>
                        <button class="acc-action-btn btn-delete" data-action="delete" data-id="${u.id}" data-email="${u.email}" title="Eliminar usuario">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                    ` : ''}
                </div>
            `;
        }).join('');

        // Vincular acciones de usuarios
        listContainer.querySelectorAll('.acc-action-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                const targetId = btn.dataset.id;
                const targetEmail = btn.dataset.email;

                if (action === 'signout') {
                    this._cerrarSesionUsuario(targetId, targetEmail);
                } else if (action === 'toggle-ban') {
                    const isBanned = btn.dataset.banned === 'true';
                    this._toggleBanUsuario(targetId, !isBanned, targetEmail);
                } else if (action === 'delete') {
                    this._confirmarEliminarUsuario(targetId, targetEmail);
                }
            });
        });
    }

    _cerrarSesionUsuario(userId, email) {
        const id = 'acc-signout-modal';
        document.getElementById(id)?.remove();

        const backdrop = document.createElement('div');
        backdrop.id    = id;
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;';
        backdrop.innerHTML = `
            <div style="background:#fff;border-radius:16px 16px 0 0;padding:28px 24px 36px;width:100%;max-width:480px;box-shadow:0 -4px 24px rgba(0,0,0,.12);">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
                    <div style="width:40px;height:40px;border-radius:12px;background:#fef3c7;color:#d97706;display:flex;align-items:center;justify-content:center;">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                            <polyline points="16 17 21 12 16 7"/>
                            <line x1="21" y1="12" x2="9" y2="12"/>
                        </svg>
                    </div>
                    <div>
                        <h3 style="font-weight:700;font-size:1.0625rem;margin:0 0 2px;color:#0f172a;">¿Cerrar sesión remota?</h3>
                        <p style="font-size:0.8125rem;color:#d97706;font-weight:600;margin:0;">${email}</p>
                    </div>
                </div>
                <p style="font-size:.875rem;color:#64748b;margin:0 0 24px;line-height:1.5;">
                    El usuario será desconectado de todos sus dispositivos inmediatamente y deberá iniciar sesión de nuevo.
                </p>
                <div style="display:flex;gap:12px;">
                    <button id="acc-so-cancel" class="btn btn-secondary" style="flex:1;">Cancelar</button>
                    <button id="acc-so-confirm" class="btn btn-primary" style="flex:1;background:#d97706;">Cerrar Sesión</button>
                </div>
            </div>`;

        document.body.appendChild(backdrop);

        backdrop.querySelector('#acc-so-cancel').addEventListener('click', () => backdrop.remove());
        backdrop.querySelector('#acc-so-confirm').addEventListener('click', async () => {
            const btnConfirm = backdrop.querySelector('#acc-so-confirm');
            btnConfirm.disabled = true;
            btnConfirm.textContent = 'Revocando...';

            try {
                await this.dataService.cerrarSesionUsuario(userId);
                backdrop.remove();
                Toast.success(`Sesión revocada para ${email || 'usuario'}. El usuario será redirigido al login.`);
            } catch (err) {
                Toast.error('Error al cerrar sesión: ' + err.message);
                btnConfirm.disabled = false;
                btnConfirm.textContent = 'Cerrar Sesión';
            }
        });
        backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.remove(); });
    }

    async _toggleBanUsuario(userId, banear, email) {
        try {
            await this.dataService.banearUsuario(userId, banear);
            const user = this.usuariosList.find(u => u.id === userId);
            if (user) user.banned = banear;
            this._renderUsuariosList();
            Toast.success(banear ? `Usuario ${email || ''} suspendido.` : `Usuario ${email || ''} reactivado.`);
        } catch (err) {
            Toast.error('Error al actualizar baneo: ' + err.message);
        }
    }

    _confirmarEliminarUsuario(userId, email) {
        const id = 'acc-delete-modal';
        document.getElementById(id)?.remove();

        const backdrop = document.createElement('div');
        backdrop.id    = id;
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;';
        backdrop.innerHTML = `
            <div style="background:#fff;border-radius:16px 16px 0 0;padding:28px 24px 36px;width:100%;max-width:480px;box-shadow:0 -4px 24px rgba(0,0,0,.15);">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
                    <div style="width:40px;height:40px;border-radius:12px;background:#fee2e2;color:#dc2626;display:flex;align-items:center;justify-content:center;">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                    </div>
                    <div>
                        <h3 style="font-weight:700;font-size:1.0625rem;margin:0 0 2px;color:#0f172a;">¿Eliminar usuario definitivamente?</h3>
                        <p style="font-size:0.8125rem;color:#dc2626;font-weight:600;margin:0;">Esta acción es irreversible</p>
                    </div>
                </div>
                <p style="font-size:.875rem;color:#64748b;margin:0 0 24px;line-height:1.5;">
                    Se eliminará a <strong>${email}</strong> de Supabase Auth, sus credenciales biométricas (huella/FaceID) y sus datos de perfil.
                </p>
                <div style="display:flex;gap:12px;">
                    <button id="acc-del-cancel" class="btn btn-secondary" style="flex:1;">Cancelar</button>
                    <button id="acc-del-confirm" class="btn btn-primary" style="flex:1;background:#dc2626;">Eliminar</button>
                </div>
            </div>`;

        document.body.appendChild(backdrop);

        backdrop.querySelector('#acc-del-cancel').addEventListener('click', () => backdrop.remove());
        backdrop.querySelector('#acc-del-confirm').addEventListener('click', async () => {
            const btnConfirm = backdrop.querySelector('#acc-del-confirm');
            btnConfirm.disabled = true;
            btnConfirm.textContent = 'Eliminando...';

            try {
                await this.dataService.eliminarUsuarioTotal(userId, email);
                this.usuariosList = this.usuariosList.filter(u => u.id !== userId);
                backdrop.remove();
                this._renderUsuariosList();
                Toast.success(`Usuario ${email} eliminado completamente.`);
            } catch (err) {
                Toast.error('Error al eliminar usuario: ' + err.message);
                btnConfirm.disabled = false;
                btnConfirm.textContent = 'Eliminar';
            }
        });
        backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.remove(); });
    }

    _confirmarCerrarTodasSesiones() {
        const id = 'acc-panic-modal';
        document.getElementById(id)?.remove();

        const backdrop = document.createElement('div');
        backdrop.id    = id;
        backdrop.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;';
        backdrop.innerHTML = `
            <div style="background:#fff;border-radius:16px 16px 0 0;padding:28px 24px 36px;width:100%;max-width:480px;box-shadow:0 -4px 24px rgba(0,0,0,.15);">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
                    <div style="width:40px;height:40px;border-radius:12px;background:#fee2e2;color:#b91c1c;display:flex;align-items:center;justify-content:center;">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/>
                            <line x1="12" y1="2" x2="12" y2="12"/>
                        </svg>
                    </div>
                    <div>
                        <h3 style="font-weight:700;font-size:1.0625rem;margin:0 0 2px;color:#0f172a;">Cerrar todas las sesiones</h3>
                        <p style="font-size:0.8125rem;color:#b91c1c;font-weight:600;margin:0;">Revocación masiva de sesiones activas</p>
                    </div>
                </div>
                <p style="font-size:.875rem;color:#64748b;margin:0 0 24px;line-height:1.5;">
                    Todos los usuarios conectados en dispositivos móviles o navegadores serán desconectados inmediatamente y deberán volver a iniciar sesión.
                </p>
                <div style="display:flex;gap:12px;">
                    <button id="acc-panic-cancel" class="btn btn-secondary" style="flex:1;">Cancelar</button>
                    <button id="acc-panic-confirm" class="btn btn-primary" style="flex:1;background:#b91c1c;">Cerrar Todas</button>
                </div>
            </div>`;

        document.body.appendChild(backdrop);

        backdrop.querySelector('#acc-panic-cancel').addEventListener('click', () => backdrop.remove());
        backdrop.querySelector('#acc-panic-confirm').addEventListener('click', async () => {
            const btnConfirm = backdrop.querySelector('#acc-panic-confirm');
            btnConfirm.disabled = true;
            btnConfirm.textContent = 'Revocando...';

            try {
                await this.dataService.cerrarTodasSesiones();
                backdrop.remove();
                Toast.success('Todas las sesiones activas han sido cerradas.');
            } catch (err) {
                Toast.error('Error al revocar sesiones: ' + err.message);
                btnConfirm.disabled = false;
                btnConfirm.textContent = 'Cerrar Todas';
            }
        });
        backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.remove(); });
    }

    // ─── Bind Eventos Generales ───────────────────────────────────────────────
    _bindEvents() {
        // Volver
        this.container.querySelector('#acc-btn-back')?.addEventListener('click', () => {
            this.router.navigate('apps');
        });

        // Tabs
        this.container.querySelectorAll('.acc-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                this._switchTab(tab.dataset.tab);
            });
        });

        // Guardar y cancelar roles
        this.container.querySelector('#acc-btn-guardar')?.addEventListener('click', () => {
            this._guardar();
        });
        this.container.querySelector('#acc-btn-cancelar')?.addEventListener('click', () => {
            this._cancelar();
        });

        // Fallbacks toggles
        this.container.querySelector('#fb-toggle-master')?.addEventListener('change', (e) => {
            this._onFallbackToggle('master', e.target.checked);
        });

        ['calidad', 'metricas', 'mis-reportes', 'sync'].forEach(idKey => {
            const chk = this.container.querySelector(`#fb-toggle-${idKey}`);
            chk?.addEventListener('change', (e) => {
                const fbKey = idKey.replace('-', '_');
                this._onFallbackToggle(fbKey, e.target.checked);
            });
        });

        // Buscador de usuarios
        const searchInput = this.container.querySelector('#acc-users-search');
        searchInput?.addEventListener('input', (e) => {
            this.searchQuery = e.target.value;
            this._renderUsuariosList();
        });

        // Pánico: Cerrar todas las sesiones
        this.container.querySelector('#acc-btn-panic')?.addEventListener('click', () => {
            this._confirmarCerrarTodasSesiones();
        });
    }

    unmount() {
        document.getElementById('acc-reset-modal')?.remove();
        document.getElementById('acc-delete-modal')?.remove();
        document.getElementById('acc-panic-modal')?.remove();
        document.getElementById('acc-signout-modal')?.remove();
        this.container = null;
    }
}
