import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { generarReporteCalidadHtml } from '../utils/generarReporteCalidadHtml.js';
import { generarReporteCalidadHtmlStatico } from '../utils/generarReporteCalidadHtmlStatico.js';
import { generarAprobacionHtmlStatico } from '../utils/generarAprobacionHtmlStatico.js';
import { generarMensajeWhatsAppCalidad, generarConsolidadoDiarioWhatsApp, compartirWhatsApp } from '../utils/generarMensajeWhatsAppCalidad.js';
import { compartirODescargarPdf } from '../utils/generarPdfCliente.js';
import { AprobacionesSubForm } from '../../formularios/forms/AprobacionesSubForm.js';
import { CalidadSubForm } from '../../formularios/forms/CalidadSubForm.js';
import { sincronizarMisReportesFallback, obtenerReporteFallback } from '../utils/fallbackMisReportesService.js';

const TIPO_CONFIG = {
    AUDITORIA: { color: '#8b5cf6', bg: '#f5f3ff', label: 'Auditoría' },
    RONDA: { color: '#06b6d4', bg: '#ecfeff', label: 'Ronda' },
    CONTRAMUESTRA: { color: '#f59e0b', bg: '#fffbeb', label: 'Contramuestra' },
    SEGUIMIENTO: { color: '#ec4899', bg: '#fdf2f8', label: 'Seguimiento' },
    APROBACION: { color: '#10b981', bg: '#f0fdf4', label: 'Aprobación' },
    CALIDAD: { color: '#3b82f6', bg: '#eff6ff', label: 'Calidad' },
    NOVEDAD: { color: '#f97316', bg: '#fff7ed', label: 'Novedad' }
};

const MESES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export class MisReportesSubView {
    constructor({ container, currentUser, dataService, submitAprobacionUseCase = null, submitCalidadUseCase = null, router = null, highlightId = '', onBack }) {
        this.container = container;
        this.currentUser = currentUser;
        this.dataService = dataService;
        this.submitAprobacionUseCase = submitAprobacionUseCase;
        this.submitCalidadUseCase = submitCalidadUseCase;
        this.router = router;
        this.onBack = onBack;
        // ID del reporte recién creado: su tarjeta se resalta SOLO cuando se
        // llega por esta ruta (Archivo → Mis Reportes tras guardar).
        this._highlightId = String(highlightId || '');
        this._aprobacionEditorInstance = null;
        this._calidadEditorInstance = null;

        this._reportes = [];
        this._filtrados = [];
        this._loading = false;

        // ¿Es admin o moderator?
        const _rol = (currentUser?.rol || currentUser?.ROL || '').toUpperCase();
        this._esAdmin = ['ADMIN', 'MODERATOR', 'MODERADOR'].includes(_rol);

        // Por defecto, buscar SIEMPRE por hoy (YYYY-MM-DD en hora local)
        const pad = (n) => String(n).padStart(2, '0');
        const hoy = new Date();
        this._filtroFecha = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${pad(hoy.getDate())}`;

        // Filtro de email: por defecto el del usuario actual (admins pueden cambiarlo)
        this._filtroEmail = currentUser?.email || '';
        this._auditorSeleccionado = null; // null = "Mis reportes" (usuario actual)

        this._render();
        this._cargarReportes();

        // Precalentar la EF /archivo al abrir el módulo: lanza getPlants en background
        // para que cuando el usuario abra el modal de soporte, la EF ya esté caliente.
        if (typeof this.dataService?.getPlants === 'function') {
            this.dataService.getPlants().catch(() => {/* silencioso */});
        }
    }

    // ─────────────────────────────────────────────────────────
    _render() {
        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="ar-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                         stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title">Mis Reportes</h1>
                <div class="header-actions">
                    ${this._esAdmin ? `
                    <button type="button" class="icon-btn" id="ar-btn-config" aria-label="Configuración" title="Configuración">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <circle cx="12" cy="12" r="3"/>
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                        </svg>
                    </button>
                    ` : `
                    <div class="ar-cal-wrap" style="position:relative;display:inline-flex;align-items:center;justify-content:center;">
                        <button type="button" class="icon-btn" id="ar-btn-cal" aria-label="Seleccionar fecha" title="Cambiar fecha" tabindex="0">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                                 stroke="currentColor" stroke-width="2">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                                <line x1="16" y1="2" x2="16" y2="6"/>
                                <line x1="8" y1="2" x2="8" y2="6"/>
                                <line x1="3" y1="10" x2="21" y2="10"/>
                            </svg>
                        </button>
                        <input type="date" id="ar-fecha" value="${this._filtroFecha}"
                               aria-label="Fecha de reportes"
                               title="Cambiar fecha"
                               style="position:absolute;top:0;left:0;width:100%;height:100%;opacity:0.001;cursor:pointer;z-index:3;margin:0;padding:0;border:none;background:transparent;font-size:16px;">
                    </div>
                    `}
                </div>
            </div>

            ${this._esAdmin ? `<div id="ar-subtitulo-fecha" style="display:none;padding:4px 16px 0;font-size:.78rem;color:#64748b;font-weight:500;text-align:center;"></div>` : ''}

            <!-- Loader global (SVG animado) -->
            <div id="ar-loader" style="display:flex;width:100%;">
                ${appLoaderHtml()}
            </div>

            <!-- Estado Vacío (fuera del ar-content, ocupa flex:1) -->
            <div id="ar-empty" class="ar-empty" style="display:none;">
                <div class="ar-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="16" y1="13" x2="8" y2="13"/>
                        <line x1="16" y1="17" x2="8" y2="17"/>
                    </svg>
                </div>
                <p class="ar-empty-title">Sin reportes</p>
                <p class="ar-empty-sub" id="ar-empty-sub">No hay reportes registrados para la fecha seleccionada</p>
            </div>

            <div class="ar-content">
                <div id="ar-list" class="ar-list" style="display:none;"></div>
            </div>

            <!-- FAB: Consolidado WhatsApp -->
            <button class="ar-fab-wa" id="ar-btn-wa-consolidado" style="display:none;" aria-label="Enviar consolidado diario por WhatsApp" title="Enviar consolidado diario por WhatsApp">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                    <path d="M11.999 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.979-1.418A9.953 9.953 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18a7.963 7.963 0 0 1-4.065-1.112l-.291-.173-3.007.857.844-2.948-.19-.302A7.944 7.944 0 0 1 4 12c0-4.411 3.589-8 8-8s8 3.589 8 8-3.589 8-8 8z"/>
                </svg>
            </button>
        `;

        this._bindEvents();
        this._actualizarSubtituloFecha();
    }

    _bindEvents() {
        this.container.querySelector('#ar-btn-back')
            ?.addEventListener('click', () => this.onBack?.());

        // Admin/Moderator: botón engranaje abre panel de configuración
        const btnConfig = this.container.querySelector('#ar-btn-config');
        btnConfig?.addEventListener('click', () => this._openConfigPanel());

        const inputFecha = this.container.querySelector('#ar-fecha');
        const btnCal = this.container.querySelector('#ar-btn-cal');
        const btnWaConsolidado = this.container.querySelector('#ar-btn-wa-consolidado');

        // Consolidado de WhatsApp del día (o fecha filtrada)
        btnWaConsolidado?.addEventListener('click', async () => {
            if (!this._reportes || !this._reportes.length) {
                Toast.info('No hay reportes registrados para la fecha seleccionada');
                return;
            }

            try {
                const mensaje = generarConsolidadoDiarioWhatsApp({
                    reportes: this._reportes,
                    currentUser: this.currentUser,
                    fecha: this._filtroFecha
                });

                if (!mensaje) {
                    Toast.error('No se pudo generar el consolidado de WhatsApp');
                    return;
                }

                const telefono = this.currentUser?.telefono || this.currentUser?.TELEFONO || '';
                const { metodo } = await compartirWhatsApp(telefono, mensaje);
                Toast.success(metodo === 'share'
                    ? 'Elige WhatsApp para enviar el consolidado completo'
                    : 'Consolidado copiado: pégalo en WhatsApp si se ve recortado');
            } catch (err) {
                if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
                console.error('[MisReportesSubView.consolidadoWA]', err);
                Toast.error('Error al generar consolidado de WhatsApp: ' + err.message);
            }
        });

        const abrirPicker = () => {
            if (!inputFecha) return;
            try {
                if (typeof inputFecha.showPicker === 'function') {
                    inputFecha.showPicker();
                    return;
                }
            } catch (err) {
                // Si el navegador ya abrió el selector nativo o lanza NotAllowedError
            }
            try {
                inputFecha.focus();
                inputFecha.click();
            } catch (err) { }
        };

        // Tanto en PC como en móviles:
        // - En móviles (iOS/Android): el input sobrepuesto recibe el tap nativo directo abriendo el picker nativo
        // - En PC: el click invoca showPicker() abriendo de inmediato el calendario flotante
        inputFecha?.addEventListener('click', abrirPicker);
        btnCal?.addEventListener('click', abrirPicker);

        // Soporte de accesibilidad por teclado
        btnCal?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                abrirPicker();
            }
        });

        // Búsqueda instantánea en cuanto el usuario selecciona cualquier fecha
        inputFecha?.addEventListener('change', () => {
            const v = inputFecha.value;
            if (!v) return;
            this._filtroFecha = v;
            this._actualizarSubtituloFecha();
            this._cargarReportes();
        });
    }

    _actualizarSubtituloFecha() {
        const sub = this.container?.querySelector('#ar-subtitulo-fecha');
        if (!sub) return;

        // Solo mostrar cuando hay un auditor distinto al usuario logueado
        const miEmail = (this.currentUser?.email || '').toLowerCase().trim();
        const auditorEmail = (this._auditorSeleccionado?.email || '').toLowerCase().trim();
        const esAuditorExterno = auditorEmail && auditorEmail !== miEmail;

        if (!this._esAdmin || !esAuditorExterno) {
            sub.style.display = 'none';
            sub.textContent = '';
            return;
        }

        const pad = (n) => String(n).padStart(2, '0');
        const hoy = new Date();
        const hoyStr = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}-${pad(hoy.getDate())}`;

        let fechaTxt = '';
        if (this._filtroFecha) {
            const parts = this._filtroFecha.split('-');
            if (parts.length === 3) {
                const pad = (n) => String(n).padStart(2, '0');
                fechaTxt = `${pad(Number(parts[2]))}/${pad(Number(parts[1]))}/${parts[0]}`;
            } else {
                fechaTxt = this._filtroFecha;
            }
        } else {
            fechaTxt = 'fecha seleccionada';
        }

        const auditorTxt = this._auditorSeleccionado.nombre || auditorEmail;
        sub.textContent = `${auditorTxt} · ${fechaTxt}`;
        sub.style.display = 'block';
    }

    // ─────────────────────────────────────────────────────────
    //  Panel de configuración (solo Admin/Moderator)
    //  Permite seleccionar auditor y cambiar fecha
    // ─────────────────────────────────────────────────────────
    async _openConfigPanel() {
        const id = 'ar-config-panel';
        document.getElementById(id)?.remove();

        const backdrop = document.createElement('div');
        backdrop.id = id;
        backdrop.className = 'f-modal-backdrop';

        backdrop.innerHTML = `
            <div class="f-modal-sheet">
                <div class="f-sheet-header">
                    <div class="f-sheet-pill"></div>
                    <div class="f-sheet-title-row">
                        <div class="f-sheet-title-icon">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="3"/>
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                            </svg>
                        </div>
                        <div>
                            <h3 class="f-sheet-title">Configuración</h3>
                            <p class="f-sheet-subtitle">Selecciona auditor y fecha</p>
                        </div>
                    </div>
                </div>
                <div class="f-sheet-body" style="padding-bottom:0;">
                    <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin-bottom:6px;">Auditor</label>
                    <div id="ar-cfg-auditor-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:16px;max-height:280px;overflow-y:auto;-webkit-overflow-scrolling:touch;">
                        <div style="text-align:center;color:#94a3b8;font-size:.82rem;padding:12px;">Cargando auditores...</div>
                    </div>
                    <label style="font-size:.8rem;font-weight:600;color:#475569;display:block;margin-bottom:6px;">Fecha</label>
                    <input type="date" id="ar-cfg-fecha" value="${this._filtroFecha}"
                           style="width:100%;padding:10px 12px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:.9rem;font-family:var(--font);color:#0f172a;background:#fff;" />
                </div>
                <div class="p-sheet-actions">
                    <button id="ar-cfg-aplicar" style="width:100%;padding:13px;background:var(--color-primary);color:#fff;border:none;border-radius:var(--radius-sm);font-size:.9rem;font-weight:700;font-family:var(--font);cursor:pointer;box-shadow:0 4px 16px var(--color-primary-glow);">
                        Aplicar filtros
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        requestAnimationFrame(() => backdrop.classList.add('visible'));

        const sheetPill = backdrop.querySelector('.f-sheet-pill');
        const close = () => {
            backdrop.classList.remove('visible');
            setTimeout(() => backdrop.remove(), 260);
        };
        backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
        sheetPill?.addEventListener('click', close);

        const auditorList = backdrop.querySelector('#ar-cfg-auditor-list');
        let selectedEmail = this._filtroEmail || '';
        let selectedNombre = this._auditorSeleccionado?.nombre || '';
        let opciones = [];

        // Función para renderizar la lista de auditores con estado de selección visual
        const renderOpciones = () => {
            auditorList.innerHTML = opciones.map(opt => {
                const isSelected = (opt.email === selectedEmail);
                return `
                    <div class="ar-cfg-auditor-item" data-email="${opt.email}" data-nombre="${opt.nombre}"
                         style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;border:1.5px solid ${isSelected ? 'var(--color-primary)' : '#e2e8f0'};background:${isSelected ? 'var(--color-primary-dim)' : '#fff'};transition:border-color .15s,background .15s;">
                        <div style="width:34px;height:34px;border-radius:50%;background:${isSelected ? 'var(--color-primary)' : '#f1f5f9'};color:${isSelected ? '#fff' : '#64748b'};display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:700;flex-shrink:0;">
                            ${(opt.nombre || opt.email).charAt(0).toUpperCase()}
                        </div>
                        <div style="flex:1;min-width:0;">
                            <div style="font-size:.84rem;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${opt.esActual ? 'Mis reportes' : opt.nombre}</div>
                            <div style="font-size:.71rem;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${opt.email}</div>
                        </div>
                        ${isSelected ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--color-primary)" stroke-width="2.5" style="flex-shrink:0;"><polyline points="20 6 9 17 4 12"/></svg>` : ''}
                    </div>
                `;
            }).join('');

            // Click en auditor: actualizar selección y re-renderizar
            auditorList.querySelectorAll('.ar-cfg-auditor-item').forEach(item => {
                item.addEventListener('click', () => {
                    selectedEmail = item.dataset.email;
                    selectedNombre = item.dataset.nombre;
                    renderOpciones();
                });
            });
        };

        try {
            const users = await this.dataService.getUsers();
            // Filtrar SOLO USER-C (rol de Calidad / auditores)
            const auditores = users.filter(u => {
                const rol = String(u.rol || u.ROL || '').toUpperCase();
                return rol === 'USER-C';
            });

            const miEmail = (this.currentUser?.email || '').toLowerCase().trim();
            opciones = [];

            // Opción "Mis reportes" (usuario actual) siempre primera
            const yaEnLista = auditores.find(a => (a.email || '').toLowerCase().trim() === miEmail);
            if (!yaEnLista) {
                opciones.push({ email: miEmail, nombre: this.currentUser?.nombre || this.currentUser?.full_name || 'Mis reportes', esActual: true });
            }

            auditores.forEach(u => {
                const email = (u.email || '').toLowerCase().trim();
                if (email) {
                    opciones.push({
                        email,
                        nombre: u.nombre || u.full_name || email,
                        esActual: email === miEmail
                    });
                }
            });

            renderOpciones();
        } catch (err) {
            console.warn('[MisReportesSubView] Error cargando auditores:', err);
            auditorList.innerHTML = `<div style="text-align:center;color:#f43f5e;font-size:.82rem;padding:12px;">Error al cargar auditores</div>`;
        }

        // Botón Aplicar
        backdrop.querySelector('#ar-cfg-aplicar')?.addEventListener('click', () => {
            const fechaInput = backdrop.querySelector('#ar-cfg-fecha');
            const nuevaFecha = fechaInput?.value || this._filtroFecha;

            this._filtroFecha = nuevaFecha;
            this._filtroEmail = selectedEmail || '';
            this._auditorSeleccionado = selectedEmail ? { email: selectedEmail, nombre: selectedNombre } : null;

            close();
            this._actualizarSubtituloFecha();
            this._cargarReportes();
        });
    }

    // ─────────────────────────────────────────────────────────
    //  Carga de la lista por fecha específica (HOY por defecto)
    // ─────────────────────────────────────────────────────────
    async _cargarReportes() {
        if (this._loading) return;
        this._loading = true;
        this._showLoader(true);

        try {
            const params = {
                fecha: this._filtroFecha,
                email: this._filtroEmail || this.currentUser?.email || '',
                rol: this.currentUser?.rol || this.currentUser?.ROL || ''
            };

            // Consulta fallback y local EN PARALELO (no se bloquean entre sí)
            const [fbRes, localRes] = await Promise.allSettled([
                sincronizarMisReportesFallback(params),
                this.dataService.listarReportes(params)
            ]);

            const registrosFallback = (fbRes.status === 'fulfilled' && fbRes.value?.data) || [];
            const registrosActuales = (localRes.status === 'fulfilled')
                ? (Array.isArray(localRes.value) ? localRes.value : (localRes.value?.data || []))
                : [];

            // Fusionar sin duplicar IDs (los datos locales prevalecen)
            // _origen permite saber si el registro vive en Supabase ('local') o
            // solo en la base externa legacy ('fallback').
            const mapa = new Map();
            registrosFallback.forEach(r => {
                const id = String(r.ID || r.id_reporte || r.id || '');
                if (id) mapa.set(id, { ...r, _origen: 'fallback' });
            });
            registrosActuales.forEach(r => {
                const id = String(r.ID || r.id_reporte || r.id || '');
                if (id) {
                    const prev = mapa.get(id) || {};
                    mapa.set(id, { ...prev, ...r, _origen: 'local' });
                }
            });

            this._reportes = Array.from(mapa.values());
            this._aplicarFiltros();
        } catch (err) {
            console.error('[MisReportesSubView]', err);
            Toast.error('Error al cargar reportes: ' + err.message);
            this._showEmpty();
        } finally {
            this._loading = false;
            this._showLoader(false);
        }
    }

    _aplicarFiltros() {
        this._filtrados = [...this._reportes];
        // Sort por fecha y hora (más recientes primero)
        this._filtrados.sort((a, b) => {
            const fechaA = new Date(a.FECHA || a.fecha_hora || a.fecha || a.created_at || 0).getTime();
            const fechaB = new Date(b.FECHA || b.fecha_hora || b.fecha || b.created_at || 0).getTime();
            return fechaB - fechaA;
        });
        this._renderLista();
    }

    // ─────────────────────────────────────────────────────────
    //  Lista de cards — cada una abre el reporte al tocarla
    // ─────────────────────────────────────────────────────────
    _renderLista() {
        const listEl = this.container?.querySelector('#ar-list');
        const emptyEl = this.container?.querySelector('#ar-empty');
        const contentEl = this.container?.querySelector('.ar-content');
        if (!listEl || !emptyEl) return;

        if (!this._filtrados.length) {
            listEl.style.display = 'none';
            if (contentEl) contentEl.style.display = 'none';
            emptyEl.style.display = 'flex';
            return;
        }

        emptyEl.style.display = 'none';
        if (contentEl) contentEl.style.display = '';

        emptyEl.style.display = 'none';
        listEl.style.display = 'flex';

        listEl.innerHTML = this._filtrados.map((r, idx) => {
            const tipo = (r.TIPO_VISITA || r.tipo_visita || 'AUDITORIA').toUpperCase();
            const cfg = TIPO_CONFIG[tipo] || TIPO_CONFIG.AUDITORIA;
            const fecha = this._formatFecha(r.FECHA || r.fecha_hora || r.created_at || '');
            const isAprobacion = tipo === 'APROBACION';

            const lote = r.LOTE || r.ID || r.id_aprobacion || '—';
            const ref = r.REFERENCIA || r.productora || '—';
            const planta = r.PLANTA || r.nombre_planta || '—';
            const concl = r.CONCLUSION || r.ESTADO || r.estado || '—';
            const clower = concl.toLowerCase();
            const conclColor = clower.includes('aprobado') || clower.includes('satisfactorio') || clower.includes('cumple')
                ? '#10b981'
                : clower.includes('rechazado') || clower.includes('no cumple') ? '#f43f5e' : '#64748b';

            // Resaltado SOLO del reporte recién creado (llegada desde el formulario)
            const idCard = String(r.ID || r.id_reporte || r.id_aprobacion || r.id || '');
            const isHighlighted = !!this._highlightId && idCard === this._highlightId;

            return `
                <div class="ar-report-card ar-card-clickable${isHighlighted ? ' ar-card-highlight' : ''}" data-idx="${idx}" data-id="${r.ID || r.id_reporte || r.id_aprobacion || r.id || ''}" data-tipo="${tipo}"${isHighlighted ? ' data-highlight="1"' : ''} role="button" tabindex="0">
                    <div class="ar-card-top">
                        <span class="ar-tipo-badge" style="background:${cfg.bg};color:${cfg.color};">
                            ${cfg.label}
                        </span>
                        <span class="ar-card-fecha">${fecha}</span>
                    </div>
                    <div class="ar-card-body">
                        ${isAprobacion ? `
                            <p class="ar-card-lote">ID: <strong>${lote}</strong></p>
                            <p class="ar-card-ref">Productora: ${ref}</p>
                            <p class="ar-card-planta">Establecimiento: <strong>${planta}</strong></p>
                            <p class="ar-card-concl">
                                <span class="ar-concl-label">Estado:</span>
                                <span class="ar-concl-val" style="color:${conclColor};font-weight:600;">${concl}</span>
                            </p>
                        ` : `
                            <p class="ar-card-lote">OP: <strong>${lote}</strong></p>
                            <p class="ar-card-ref">Ref: ${ref}</p>
                            <p class="ar-card-planta">Planta: <strong>${planta}</strong></p>
                            <p class="ar-card-concl">
                                <span class="ar-concl-label">Conclusión:</span>
                                <span class="ar-concl-val" style="color:${conclColor};font-weight:600;">${concl}</span>
                            </p>
                        `}
                    </div>
                    <div class="ar-card-footer">
                        <div class="ar-card-actions-left">
                            <button class="ar-card-btn-basica" data-idx="${idx}" data-id="${r.ID || r.id_reporte || r.id_aprobacion || r.id || ''}" data-tipo="${tipo}" title="Ver reporte en plantilla oficial">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                    <circle cx="12" cy="12" r="3"/>
                                </svg>
                                <span>Ver</span>
                            </button>
                        </div>
                        <button class="ar-card-btn-editar" data-idx="${idx}" data-id="${r.ID || r.id_reporte || r.id_aprobacion || r.id || ''}" data-tipo="${tipo}" title="Editar reporte">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                                <circle cx="12" cy="7" r="4"/>
                            </svg>
                            <span>Editar</span>
                        </button>
                        ${!isAprobacion ? `
                        <button class="ar-card-btn-cita" data-idx="${idx}" data-id="${r.ID || r.id_reporte || r.id_aprobacion || r.id || ''}" data-tipo="${tipo}" title="Agendar cita de pedido para esta OP">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="3" y="4" width="18" height="18" rx="2"/>
                                <line x1="16" y1="2" x2="16" y2="6"/>
                                <line x1="8" y1="2" x2="8" y2="6"/>
                                <line x1="3" y1="10" x2="21" y2="10"/>
                                <line x1="12" y1="14" x2="12" y2="20"/>
                                <line x1="9" y1="17" x2="15" y2="17"/>
                            </svg>
                            <span>Cita</span>
                        </button>` : ''}
                        <button class="ar-card-btn-enviar" data-idx="${idx}" data-id="${r.ID || r.id_reporte || r.id_aprobacion || r.id || ''}" data-tipo="${tipo}" title="Compartir reporte (WhatsApp / PDF)">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                            </svg>
                            <span>Enviar</span>
                        </button>
                    </div>
                    <div class="ar-card-overlay" id="ar-overlay-${idx}" style="display:none;">
                        <div class="ar-spinner" style="width:20px;height:20px;border-width:2px;"></div>
                    </div>
                </div>
            `;
        }).join('');

        // Bind click en botón "Ver"
        listEl.querySelectorAll('.ar-card-btn-basica').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const id = btn.dataset.id;
                const tipo = (btn.dataset.tipo || '').toUpperCase();
                const card = btn.closest('.ar-report-card');
                if (tipo === 'APROBACION') {
                    this._abrirAprobacion(idx, id, card);
                } else {
                    this._abrirReporte(idx, id, card, 'calidad.html');
                }
            });
        });

        // Bind click en botón de editar
        listEl.querySelectorAll('.ar-card-btn-editar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const id = btn.dataset.id;
                const tipo = (btn.dataset.tipo || '').toUpperCase();
                const card = btn.closest('.ar-report-card');
                if (tipo === 'APROBACION') {
                    this._editarAprobacion(idx, id, card);
                } else {
                    this._editarCalidad(idx, id, card);
                }
            });
        });

        // Bind click en botón de enviar (Compartir WhatsApp / PDF)
        listEl.querySelectorAll('.ar-card-btn-enviar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const id = btn.dataset.id;
                const card = btn.closest('.ar-report-card');
                this._abrirModalEnviar(idx, id, card);
            });
        });

        // Bind click en botón "Cita" (abre Citas → Nueva Cita con la OP precargada)
        listEl.querySelectorAll('.ar-card-btn-cita').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                this._abrirNuevaCitaDesdeReporte(idx);
            });
        });

        // Bind click en cada card para ver / imprimir
        listEl.querySelectorAll('.ar-card-clickable').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('.ar-card-btn-editar') || e.target.closest('.ar-card-btn-basica') || e.target.closest('.ar-card-btn-cita') || e.target.closest('.ar-card-btn-enviar')) return;
                const idx = parseInt(card.dataset.idx);
                const id = card.dataset.id;
                const tipo = (card.dataset.tipo || '').toUpperCase();
                if (tipo === 'APROBACION') {
                    this._abrirAprobacion(idx, id, card);
                } else {
                    this._abrirReporte(idx, id, card, 'calidad.html');
                }
            });
        });

        // Llegada tras guardar: llevar la tarjeta resaltada a la vista
        if (this._highlightId) {
            const hl = listEl.querySelector('.ar-card-highlight');
            if (hl) {
                requestAnimationFrame(() => {
                    try { hl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
                });
            }
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Cita desde una tarjeta de reporte
    //  Abre Citas → Nueva Cita con la OP del reporte ya precargada.
    // ─────────────────────────────────────────────────────────
    _abrirNuevaCitaDesdeReporte(idx) {
        const r = this._filtrados[idx] || {};
        const op = String(r.LOTE || r.op || r.OP || r.lote || r.id || '').trim();
        if (!op) {
            Toast.warning('El reporte no tiene una OP válida para agendar la cita.');
            return;
        }
        if (typeof this.router?.navigate !== 'function') {
            Toast.error('No se pudo abrir el módulo de Citas.');
            return;
        }

        const lotePrefill = {
            lote:             op,
            op:               op,
            referencia:       r.REFERENCIA || r.referencia || '',
            planta:           r.PLANTA || r.planta || r.nombre_planta || '',
            cantidad:         Number(r.CANTIDAD || r.cantidad || r.cantidadTotal || 0) || 0,
            cuento:           r.CUENTO || r.cuento || r.MODULO || r.modulo || r.LINEA || r.linea || '',
            modulo:           r.MODULO || r.modulo || r.CUENTO || r.cuento || r.LINEA || r.linea || '',
            linea:            r.LINEA || r.linea || r.MODULO || r.modulo || '',
            genero:           r.GENERO || r.genero || '',
            proceso:          r.PROCESO || r.proceso || '',
            prenda:           r.PRENDA || r.prenda || r.tipoPrenda || '',
            tipoPrenda:       r.PRENDA || r.prenda || r.tipoPrenda || '',
            descripcion:      r.descripcion || r.PRENDA || r.prenda || '',
            tejido:           r.TEJIDO || r.tejido || '',
            fechaSalida:      r.SALIDA || r.salida || '',
            fechaEntrega:     r.ENTRADA || r.entrada || '',
            idProductora:     r.ID_PRODUCTORA || r.id_productora || r.idProductora || '',
            id_productora:    r.ID_PRODUCTORA || r.id_productora || r.idProductora || '',
            nombreProductora: r.PRODUCTORA || r.productora || ''
        };

        this.router.navigate('citas', {
            params: {
                nuevaCita: true,
                lotePrefill,
                // Al guardar (o volver) regresa a esta misma pantalla, no a
                // la lista de citas. Solo aplica a este flujo.
                returnTo: {
                    route: 'archivo',
                    params: {
                        view: 'mis-reportes',
                        highlightId: this._highlightId || String(r.ID || r.id_reporte || '')
                    }
                }
            }
        });
    }

    // ─────────────────────────────────────────────────────────
    //  Obtención resiliente de reporte completo (local + fallback)
    // ─────────────────────────────────────────────────────────
    async _obtenerReporteCompleto(idReporte, itemEnMemoria = null) {
        let reporte = null;

        const idValido = !!idReporte && idReporte !== 'undefined' && idReporte !== 'null';
        if (!idValido) return itemEnMemoria || null;

        // Los reportes que solo existen en la base externa (históricos legacy)
        // no están en Supabase: pedirlos a /archivo devuelve HTTP 400
        // "Reporte no encontrado" y ensucia la consola. En ese caso se resuelven
        // directo por el servicio fallback.
        if (itemEnMemoria?._origen === 'fallback') {
            try {
                reporte = await obtenerReporteFallback(idReporte);
            } catch (err) {
                console.warn('[MisReportesSubView] fallback directo falló:', err?.message || err);
            }
            if (reporte) return reporte;
        }

        // Si hay un auditor externo seleccionado (admin viendo reportes de otro),
        // usar OBTENER_REPORTE_HISTORIAL que no tiene check de propietario.
        const esVistaAuditorExterno = this._esAdmin &&
            this._auditorSeleccionado &&
            (this._auditorSeleccionado.email || '').toLowerCase().trim() !==
            (this.currentUser?.email || '').toLowerCase().trim();

        try {
            const res = esVistaAuditorExterno
                ? await this.dataService.obtenerReporteHistorial(idReporte)
                : await this.dataService.obtenerReporte(idReporte);
            reporte = res?.data || res;
        } catch (errLocal) {
            console.warn('[MisReportesSubView] obtenerReporte local falló:', errLocal?.message || errLocal);
        }

        // Si la BD local no lo encontró o vino incompleto, recurrir al fallback histórico
        if (!reporte || !reporte.id_reporte) {
            const fb = await obtenerReporteFallback(idReporte);
            if (fb) reporte = fb;
        }

        // Si aún no está, usar el ítem en memoria que ya vino enriquecido
        if (!reporte && itemEnMemoria) {
            reporte = itemEnMemoria;
        }

        return reporte;
    }

    // ─────────────────────────────────────────────────────────
    //  Abrir reporte: obtener datos completos bajo demanda
    //  y pasar a la plantilla de impresión de calidad
    // ─────────────────────────────────────────────────────────
    async _abrirReporte(idx, idReporte, cardEl, plantilla = 'calidad.html') {
        const overlay = cardEl.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            const reporte = await this._obtenerReporteCompleto(idReporte, this._filtrados[idx]);

            if (!reporte) throw new Error('No se recibieron datos del reporte');

            localStorage.setItem('printReporteCalidad', JSON.stringify(reporte));

            const pathname = window.location.pathname.replace(/\/[^/]*\.html$/, '/').replace(/\/$/, '');
            const url = `${window.location.origin}${pathname}/reports/${plantilla}`;
            window.open(url, '_blank');

        } catch (err) {
            console.error('[MisReportesSubView._abrirReporte]', err);
            Toast.error('Error al cargar el reporte: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Abrir Aprobación de Establecimiento independiente
    // ─────────────────────────────────────────────────────────
    async _abrirAprobacion(idx, idAprobacion, cardEl) {
        const overlay = cardEl.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            let aprobacion = this._filtrados[idx];
            try {
                const completo = await this._obtenerReporteCompleto(idAprobacion, aprobacion);
                if (completo) aprobacion = completo;
            } catch (fetchErr) {
                console.warn('[_abrirAprobacion] fetch parcial, usando caché:', fetchErr);
            }

            if (!aprobacion) throw new Error('No se recibieron datos de la aprobación');

            localStorage.setItem('printAprobacion', JSON.stringify(aprobacion));

            const pathname = window.location.pathname.replace(/\/[^/]*\.html$/, '/').replace(/\/$/, '');
            const url = `${window.location.origin}${pathname}/reports/aprobacion.html`;
            window.open(url, '_blank');

        } catch (err) {
            console.error('[MisReportesSubView._abrirAprobacion]', err);
            Toast.error('Error al cargar la aprobación: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Enviar reporte (Compartir por WhatsApp / PDF)
    // ─────────────────────────────────────────────────────────
    async _abrirModalEnviar(idx, idReporte, cardEl) {
        const overlay = cardEl.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            let reporte = this._filtrados[idx];
            let tipo = (reporte?.tipo_visita || reporte?.TIPO_VISITA || 'AUDITORIA').toUpperCase();

            if (tipo !== 'APROBACION' || !reporte?.direccion) {
                const res = await this._obtenerReporteCompleto(idReporte, reporte);
                reporte = res || reporte;
                tipo = (reporte?.tipo_visita || reporte?.TIPO_VISITA || 'AUDITORIA').toUpperCase();
            }

            if (!reporte) throw new Error('No se pudo obtener la información completa del reporte');

            // ── Flujo independiente para APROBACION ──
            if (tipo === 'APROBACION') {
                const idAprobFinal = reporte.id_aprobacion || reporte.ID || reporte.id || 'S/N';
                const plantaNombre = reporte.nombre_planta || reporte.planta || 'Establecimiento';
                const estadoAprob = reporte.estado || reporte.ESTADO || '—';

                Toast.info('Preparando reporte de aprobación...');
                const plantillaHtml = await generarAprobacionHtmlStatico(reporte);
                const filename = `${idAprobFinal}.pdf`;
                const mensajeWhatsApp = `*APROBACIÓN DE ESTABLECIMIENTO*\n`
                    + `*ID:* ${idAprobFinal}\n`
                    + `*Establecimiento:* ${plantaNombre}\n`
                    + `*Estado:* ${estadoAprob}\n`
                    + `*Auditor:* ${reporte.auditor || '—'}\n`
                    + `*Fecha:* ${this._formatFecha(reporte.fecha_hora || reporte.created_at || '')}`;

                const result = await compartirODescargarPdf({
                    html: plantillaHtml,
                    filename,
                    title: `Aprobación #${idAprobFinal}`,
                    text: mensajeWhatsApp
                });

                if (result.shared) {
                    Toast.success('¡Aprobación y PDF compartidos exitosamente!');
                } else if (result.downloaded) {
                    Toast.success(`PDF descargado como ${filename}`);
                }
                return;
            }

            // ── Flujo para Calidad ──
            const idReporteFinal = reporte.id_reporte || reporte.ID || 'S/N';
            const op = reporte.op || reporte.lote || 'N/A';
            const ref = reporte.referencia || 'N/A';

            Toast.info('Preparando reporte...');
            // Se renderiza la MISMA plantilla que abre el botón «Ver» (calidad.html)
            const plantillaHtml = await generarReporteCalidadHtmlStatico(reporte, { plantilla: 'calidad.html' });
            const filename = `${idReporteFinal}.pdf`;
            const mensajeFormateado = generarMensajeWhatsAppCalidad(reporte);
            const result = await compartirODescargarPdf({
                html: plantillaHtml,
                filename,
                title: `Reporte de Calidad #${idReporteFinal}`,
                text: mensajeFormateado
            });

            if (result.shared) {
                Toast.success('¡Reporte y PDF compartidos exitosamente!');
            } else if (result.downloaded) {
                Toast.success(`PDF descargado como ${filename}`);
            }
        } catch (err) {
            console.error('[MisReportesSubView._abrirModalEnviar]', err);
            Toast.error('Error al generar PDF: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Envío explícito de soporte (WhatsApp / Correo con .html)
    // ─────────────────────────────────────────────────────────
    async _abrirModalSoporte(idx, idReporte, cardEl) {
        const overlay = cardEl.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            const [reporte, plantsRaw] = await Promise.all([
                this._obtenerReporteCompleto(idReporte, this._filtrados[idx]),
                (typeof this.dataService.getPlants === 'function')
                    ? this.dataService.getPlants()
                    : Promise.resolve([])
            ]);

            if (!reporte) throw new Error('No se pudo obtener la información completa del reporte');

            const plantaReporte = String(reporte.planta || reporte.PLANTA || '').trim().toUpperCase();
            let idPlanta = '';
            let nombrePlanta = plantaReporte;
            let telefono = '';
            let correo = '';
            let isCreated = false;

            if (plantaReporte) {
                const plants = plantsRaw || [];
                const match = plants.find(p => {
                    const pPlanta = String(p.planta || p.nombre || '').trim().toUpperCase();
                    return pPlanta === plantaReporte;
                });

                if (match) {
                    isCreated = true;
                    idPlanta = String(match.id || match.nit || match.id_planta || '').trim();
                    nombrePlanta = String(match.nombre || match.planta || '').trim().toUpperCase();
                    telefono = String(match.telefono || match.tel || '').trim();
                    correo = String(match.email || match.correo || '').trim();
                } else {
                    idPlanta = String(reporte.id_planta || reporte.ID_PLANTA || reporte.nit || '').trim();
                    nombrePlanta = String(plantaReporte || reporte.planta || '').trim().toUpperCase();
                    telefono = String(reporte.telefono || reporte.TELEFONO || '').trim();
                    correo = String(reporte.correo || reporte.CORREO || reporte.email || '').trim();
                    isCreated = false;
                }
            }

            this._mostrarModalSoporte(reporte, { idPlanta, nombrePlanta, telefono, correo, isCreated });

        } catch (err) {
            console.error('[MisReportesSubView._abrirModalSoporte]', err);
            Toast.error('Error al preparar soporte: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    _mostrarModalSoporte(reporte, plantaInfo) {
        // Limpiar backdrops/sheets anteriores si existieran
        document.getElementById('ar-modal-soporte-backdrop')?.remove();
        document.getElementById('ar-modal-soporte-sheet')?.remove();
        document.getElementById('ar-modal-soporte-dialog')?.remove();

        const idReporte = reporte.id_reporte || reporte.ID || 'S/N';
        const op = reporte.op || reporte.lote || 'N/A';
        const ref = reporte.referencia || 'N/A';
        const asuntoDefault = `Reporte de Calidad — OP ${op} / Ref. ${ref}`;

        const backdropEl = document.createElement('div');
        backdropEl.id = 'ar-modal-soporte-backdrop';
        backdropEl.className = 'p-backdrop';

        const sheetEl = document.createElement('div');
        sheetEl.id = 'ar-modal-soporte-sheet';
        sheetEl.className = 'p-sheet';
        sheetEl.innerHTML = `
            <div class="p-sheet-handle"></div>
            <div id="ar-soporte-sheet-body"></div>
        `;

        document.body.appendChild(backdropEl);
        document.body.appendChild(sheetEl);

        // Animar apertura desde abajo (idéntico a Personas)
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

        const onEscape = (e) => {
            if (e.key === 'Escape') {
                cerrar();
            }
        };
        document.addEventListener('keydown', onEscape);
        backdropEl.addEventListener('click', cerrar);
        sheetEl.querySelector('.p-sheet-handle')?.addEventListener('click', cerrar);

        // SVGs reutilizables (estilo Personas)
        const SVG_WA = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>`;
        const SVG_MAIL = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="2,4 12,13 22,4"/></svg>`;
        const SVG_EDIT = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
        const SVG_CHECK = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
        const SVG_CLOSE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        const SVG_TELEGRAM = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>`;

        const getPlantInits = (nombre) => {
            return (nombre || 'Taller').trim().split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'P';
        };

        // Función para guardar en Supabase
        const sincronizarPlanta = async (idVal, nomVal, telVal, corVal, validarContacto = false) => {
            idVal = (idVal || '').trim();
            nomVal = (nomVal || '').trim().toUpperCase();
            telVal = (telVal || '').trim();
            corVal = (corVal || '').trim();

            if (!idVal) {
                Toast.error('Por favor ingresa la cédula o NIT del taller');
                return null;
            }
            if (!nomVal) {
                Toast.error('Por favor ingresa el nombre de la planta/taller');
                return null;
            }
            if (validarContacto && !telVal && !corVal) {
                Toast.error('Se requiere registrar al menos teléfono o correo para el taller');
                return null;
            }

            if (this.dataService && typeof this.dataService.guardarOActualizarPlanta === 'function') {
                try {
                    const res = await this.dataService.guardarOActualizarPlanta({
                        id_planta: idVal,
                        planta: nomVal,
                        correo: corVal,
                        telefono: telVal,
                        rol: 'GUEST',
                        originalId: plantaInfo.idPlanta,
                        originalPlanta: plantaInfo.nombrePlanta
                    });

                    if (res && res.error) {
                        throw new Error(res.error || 'Error al guardar');
                    }

                    // Actualizar datos locales
                    plantaInfo.idPlanta = idVal;
                    plantaInfo.nombrePlanta = nomVal;
                    plantaInfo.telefono = telVal;
                    plantaInfo.correo = corVal;
                    plantaInfo.isCreated = true;

                    reporte.planta = nomVal;
                    reporte.id_planta = idVal;
                    reporte.telefono = telVal;
                    reporte.correo = corVal;

                    return { idVal, nomVal, telVal, corVal };
                } catch (err) {
                    console.error('[MisReportesSubView.guardarPlanta]', err);
                    Toast.error('Error al guardar taller en Supabase: ' + err.message);
                    return null;
                }
            }

            return { idVal, nomVal, telVal, corVal };
        };

        // ── Vista de Detalle (Modo Lectura / Acciones) ──
        const renderVistaDetalle = () => {
            const body = sheetEl.querySelector('#ar-soporte-sheet-body');
            if (!body) return;
            const inits = getPlantInits(plantaInfo.nombrePlanta);

            body.innerHTML = `
                <div class="p-sheet-head">
                    <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#0284c7,#2563eb);border-radius:50%;font-size:1.15rem;font-weight:800;color:#fff;width:52px;height:52px;min-width:52px;min-height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                        ${inits}
                    </div>
                    <div style="min-width:0; overflow:hidden;">
                        <p class="p-sheet-name" style="margin:0 0 3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${plantaInfo.nombrePlanta || 'Taller Sin Registrar'}</p>
                        <p class="p-sheet-email" style="margin:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${plantaInfo.correo || 'Sin correo registrado'}</p>
                    </div>
                </div>

                <div class="p-section">
                    <div class="p-section-title">Identificación</div>
                    <div class="p-row">
                        <span class="p-row-label">Cédula o Nit</span>
                        <span class="p-row-value" style="max-width:none; word-break:break-word; white-space:normal;">${plantaInfo.idPlanta || '—'}</span>
                    </div>
                    <div class="p-row">
                        <span class="p-row-label">Nombre de la Planta</span>
                        <span class="p-row-value" style="max-width:none; word-break:break-word; white-space:normal; text-align:right;">${plantaInfo.nombrePlanta || '—'}</span>
                    </div>
                </div>

                <div class="p-section">
                    <div class="p-section-title">Contacto</div>
                    <div class="ar-contact-row">
                        ${plantaInfo.telefono ? `
                        <button type="button" class="ar-contact-btn" id="ar-row-btn-wa" title="Enviar soporte por WhatsApp" aria-label="WhatsApp">
                            ${SVG_WA}
                        </button>
                        ` : '<span class="ar-contact-btn-placeholder"></span>'}
                        <div class="ar-contact-text">
                            <span class="ar-contact-lbl">Teléfono</span>
                            <span class="ar-contact-val">${plantaInfo.telefono || '—'}</span>
                        </div>
                    </div>
                    <div class="ar-contact-row">
                        ${plantaInfo.correo ? `
                        <button type="button" class="ar-contact-btn" id="ar-row-btn-mail" title="Enviar soporte por correo" aria-label="Correo">
                            ${SVG_MAIL}
                        </button>
                        ` : '<span class="ar-contact-btn-placeholder"></span>'}
                        <div class="ar-contact-text">
                            <span class="ar-contact-lbl">Correo</span>
                            <span class="ar-contact-val">${plantaInfo.correo || '—'}</span>
                        </div>
                    </div>
                </div>

                <div class="p-sheet-actions">
                    <button type="button" class="p-btn-primary" id="ar-btn-switch-edit" title="Editar reporte">
                        ${SVG_EDIT} <span>Editar reporte</span>
                    </button>
                    <button type="button" class="p-btn-secondary" id="ar-btn-sheet-close" title="Cerrar">
                        Cerrar
                    </button>
                </div>
            `;

            body.querySelector('#ar-btn-switch-edit')?.addEventListener('click', () => renderVistaEdicion());
            body.querySelector('#ar-btn-sheet-close')?.addEventListener('click', cerrar);

            // Enviar por WhatsApp desde el icono en fila de Teléfono
            const btnWA = body.querySelector('#ar-row-btn-wa');
            btnWA?.addEventListener('click', async () => {
                if (!plantaInfo.telefono) {
                    Toast.error('El taller no tiene teléfono registrado. Haz clic en Editar para agregarlo.');
                    renderVistaEdicion();
                    return;
                }
                const origHtml = btnWA.innerHTML;
                btnWA.disabled = true;
                btnWA.innerHTML = '<span style="font-size:10px;">...</span>';
                try {
                    const mensaje = generarMensajeWhatsAppCalidad(reporte);
                    console.log('[WA-DEBUG] largo mensaje:', mensaje.length);
                    const { metodo } = await compartirWhatsApp(plantaInfo.telefono, mensaje);
                    Toast.success(metodo === 'share'
                        ? 'Elige WhatsApp: el mensaje va completo, con instrucciones'
                        : 'Mensaje copiado: si en WhatsApp se ve recortado, pégalo completo');
                } catch (err) {
                    if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
                        // Usuario canceló el share nativo, no es error
                    } else {
                        console.error('[MisReportesSubView.enviarWA]', err);
                        Toast.error('Error al preparar WhatsApp: ' + (err.message || err));
                    }
                } finally {
                    btnWA.disabled = false;
                    btnWA.innerHTML = origHtml;
                }
            });

            // Enviar por Correo desde el icono en fila de Correo (.html adjunto)
            const btnMail = body.querySelector('#ar-row-btn-mail');
            btnMail?.addEventListener('click', async () => {
                if (!plantaInfo.correo || !plantaInfo.correo.includes('@')) {
                    Toast.error('El taller no tiene correo válido registrado. Haz clic en Editar para agregarlo.');
                    renderVistaEdicion();
                    return;
                }
                const origHtml = btnMail.innerHTML;
                btnMail.disabled = true;
                btnMail.innerHTML = `<div class="ar-spinner" style="width:12px;height:12px;border-width:2px;border-top-color:#fff;"></div>`;

                try {
                    // Mismo documento que el botón «Ver» (calidad.html)
                    const plantillaHtml = await generarReporteCalidadHtmlStatico(reporte, { plantilla: 'calidad.html' });
                    if (!this.dataService || typeof this.dataService.enviarEmailReporte !== 'function') {
                        throw new Error('Servicio de envío de correo no disponible');
                    }
                    await this.dataService.enviarEmailReporte({
                        idReporte,
                        email: plantaInfo.correo,
                        subject: asuntoDefault,
                        nombre: plantaInfo.nombrePlanta,
                        reporte,
                        attachmentHtml: plantillaHtml,
                        attachmentName: `${idReporte}.pdf`
                    });
                    Toast.success(`Reporte ${idReporte} enviado a ${plantaInfo.correo}`);
                    cerrar();
                } catch (err) {
                    console.error('[MisReportesSubView.enviarEmail]', err);
                    Toast.error('Error al enviar correo: ' + err.message);
                    btnMail.disabled = false;
                    btnMail.innerHTML = origHtml;
                }
            });
        };

        // ── Vista de Edición (Formulario editable estilo Personas) ──
        const renderVistaEdicion = () => {
            const body = sheetEl.querySelector('#ar-soporte-sheet-body');
            if (!body) return;
            const inits = getPlantInits(plantaInfo.nombrePlanta);

            body.innerHTML = `
                <div class="p-sheet-head">
                    <div class="p-sheet-avatar" style="background:linear-gradient(135deg,#0284c7,#2563eb);border-radius:50%;font-size:1.15rem;font-weight:800;color:#fff;width:52px;height:52px;min-width:52px;min-height:52px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 3px 8px rgba(0,0,0,.12);">
                        ${inits}
                    </div>
                    <div style="min-width:0; overflow:hidden;">
                        <p class="p-sheet-name" style="margin:0 0 3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Editar Datos del Taller</p>
                        <p class="p-sheet-email" style="margin:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Actualizar información en Supabase</p>
                    </div>
                </div>

                <div style="padding:14px 20px 0;">
                    <div class="p-field">
                        <div class="p-field-label">Cédula o Nit</div>
                        <input class="p-field-input" id="ar-soporte-id" value="${plantaInfo.idPlanta || ''}" placeholder="Ej: 1144167164">
                    </div>

                    <div class="p-field">
                        <div class="p-field-label">Nombre de la Planta</div>
                        <input class="p-field-input" id="ar-soporte-nombre" value="${plantaInfo.nombrePlanta || ''}" placeholder="Ej: TALLER MENDOZA">
                    </div>

                    <div class="p-field">
                        <div class="p-field-label">Teléfono</div>
                        <input class="p-field-input" id="ar-soporte-tel" type="tel" maxlength="10" inputmode="numeric" value="${plantaInfo.telefono ? String(plantaInfo.telefono).replace(/\D/g, '').slice(0, 10) : ''}" placeholder="Ej: 3168007979">
                    </div>

                    <div class="p-field">
                        <div class="p-field-label">Correo</div>
                        <input class="p-field-input" id="ar-soporte-email" type="email" value="${plantaInfo.correo || ''}" placeholder="taller@ejemplo.com">
                    </div>
                </div>

                <div class="p-sheet-actions">
                    <button type="button" class="p-btn-primary" id="ar-soporte-save-btn">
                        ${SVG_CHECK} <span>Guardar</span>
                    </button>
                    <button type="button" class="p-btn-secondary" id="ar-soporte-cancel-btn">
                        Cancelar
                    </button>
                </div>
            `;

            // Restricción numérica de 10 dígitos (idéntico a PersonasModule)
            const peTel = body.querySelector('#ar-soporte-tel');
            if (peTel) {
                peTel.addEventListener('input', (e) => {
                    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                });
                peTel.addEventListener('keydown', (e) => {
                    if (e.key === '+' || e.key === 'e' || e.key === '.' || e.key === '-') {
                        e.preventDefault();
                    }
                });
            }

            body.querySelector('#ar-soporte-cancel-btn')?.addEventListener('click', () => {
                if (plantaInfo.idPlanta || plantaInfo.nombrePlanta) {
                    renderVistaDetalle();
                } else {
                    cerrar();
                }
            });

            const saveBtn = body.querySelector('#ar-soporte-save-btn');
            saveBtn?.addEventListener('click', async () => {
                const idVal = body.querySelector('#ar-soporte-id')?.value;
                const nomVal = body.querySelector('#ar-soporte-nombre')?.value;
                const telVal = body.querySelector('#ar-soporte-tel')?.value;
                const corVal = body.querySelector('#ar-soporte-email')?.value;

                saveBtn.disabled = true;
                const origHtml = saveBtn.innerHTML;
                saveBtn.innerHTML = '<span>Guardando...</span>';

                const res = await sincronizarPlanta(idVal, nomVal, telVal, corVal, false);
                if (res) {
                    Toast.success(`Taller "${res.nomVal}" actualizado`);
                    renderVistaDetalle();
                } else {
                    saveBtn.disabled = false;
                    saveBtn.innerHTML = origHtml;
                }
            });
        };

        // Si ya está registrada en Supabase muestra Detalle; de lo contrario abre directamente Edición
        if (plantaInfo.isCreated && (plantaInfo.idPlanta || plantaInfo.nombrePlanta)) {
            renderVistaDetalle();
        } else {
            renderVistaEdicion();
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Helpers UI
    // ─────────────────────────────────────────────────────────
    _showLoader(show) {
        const loader = this.container?.querySelector('#ar-loader');
        const list = this.container?.querySelector('#ar-list');
        const empty = this.container?.querySelector('#ar-empty');
        const content = this.container?.querySelector('.ar-content');
        if (!loader) return;
        const fab = this.container?.querySelector('#ar-btn-wa-consolidado');
        if (show) {
            loader.style.display = 'flex';
            if (list) list.style.display = 'none';
            if (empty) empty.style.display = 'none';
            if (content) content.style.display = 'none';
            if (fab) fab.style.display = 'none';
        } else {
            // Vaciar el loader antes de ocultarlo — libera GPU layers de las
            // animaciones de skeleton en iOS WebKit (contain:strict no es suficiente
            // cuando el elemento se oculta con display:none en vez de removeChild)
            loader.innerHTML = '';
            loader.style.display = 'none';
            if (fab) fab.style.display = '';
        }
    }

    _showEmpty() {
        const listEl = this.container?.querySelector('#ar-list');
        const emptyEl = this.container?.querySelector('#ar-empty');
        if (listEl) listEl.style.display = 'none';
        if (emptyEl) emptyEl.style.display = 'flex';
    }

    _formatFecha(raw) {
        if (!raw) return '—';
        try {
            const d = new Date(raw);
            if (isNaN(d)) return raw;
            return d.toLocaleDateString('es-CO', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
        } catch (_) { return raw; }
    }

    unmount() {
        document.getElementById('ar-config-panel')?.remove();
        document.getElementById('ar-modal-soporte-backdrop')?.remove();
        document.getElementById('ar-modal-soporte-sheet')?.remove();
        if (this._aprobacionEditorInstance?.unmount) {
            try { this._aprobacionEditorInstance.unmount(); } catch (_) {}
        }
        this._aprobacionEditorInstance = null;
        if (this._calidadEditorInstance?.destroy) {
            try { this._calidadEditorInstance.destroy(); } catch (_) {}
        }
        this._calidadEditorInstance = null;
        this.container = null;
    }

    // ─────────────────────────────────────────────────────────
    //  Editar Aprobación existente (formulario completo)
    // ─────────────────────────────────────────────────────────
    async _editarAprobacion(idx, idAprobacion, cardEl) {
        const overlay = cardEl?.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        if (cardEl) cardEl.style.pointerEvents = 'none';

        try {
            // Obtener datos completos de la aprobación
            let aprobacion = this._filtrados[idx];
            if (!aprobacion || !aprobacion.direccion) {
                const res = await this._obtenerReporteCompleto(idAprobacion, aprobacion);
                aprobacion = res || aprobacion;
            }

            if (!aprobacion) throw new Error('No se pudieron obtener los datos de la aprobación');

            this._mostrarEditorAprobacion(aprobacion);
        } catch (err) {
            console.error('[MisReportesSubView._editarAprobacion]', err);
            Toast.error('Error al cargar la aprobación para editar: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            if (cardEl) cardEl.style.pointerEvents = '';
        }
    }

    _mostrarEditorAprobacion(aprobacion) {
        if (!this.submitAprobacionUseCase) {
            Toast.error('No se puede editar: falta el caso de uso de aprobación.');
            return;
        }

        if (this._aprobacionEditorInstance?.unmount) {
            try { this._aprobacionEditorInstance.unmount(); } catch (_) {}
            this._aprobacionEditorInstance = null;
        }

        // Montar en el mismo contenedor del módulo con la clase oficial del subformulario
        this.container.innerHTML = `<div id="subform-viewport" class="f-subform-viewport"></div>`;
        const subViewport = this.container.querySelector('#subform-viewport');

        const restaurarVista = () => {
            if (this._aprobacionEditorInstance?.unmount) {
                try { this._aprobacionEditorInstance.unmount(); } catch (_) {}
            }
            this._aprobacionEditorInstance = null;
            this._render();
            this._renderLista();
        };

        try {
            let productorasPrecargadas = [];
            try {
                const c1 = localStorage.getItem('cache_productoras_catalogo');
                if (c1) productorasPrecargadas = JSON.parse(c1);
                if (!productorasPrecargadas?.length) {
                    const c2 = localStorage.getItem('busint_productoras_cache');
                    if (c2) productorasPrecargadas = JSON.parse(c2);
                }
            } catch (_) {}

            this._aprobacionEditorInstance = new AprobacionesSubForm({
                container: subViewport,
                dataService: this.dataService,
                submitUseCase: this.submitAprobacionUseCase,
                currentUser: this.currentUser,
                productoras: Array.isArray(productorasPrecargadas) ? productorasPrecargadas : [],
                initialData: aprobacion,
                isEdit: true,
                onBack: restaurarVista,
                onSuccess: () => {
                    restaurarVista();
                    this._cargarReportes();
                    Toast.success('Aprobación actualizada. Lista refrescada.');
                }
            });

            // Revalidar productoras en segundo plano sin bloquear la UI
            if (typeof this.dataService.getProductoras === 'function') {
                this.dataService.getProductoras()
                    .then(prods => {
                        if (this._aprobacionEditorInstance?.setProductoras && Array.isArray(prods) && prods.length > 0) {
                            this._aprobacionEditorInstance.setProductoras(prods);
                        }
                    })
                    .catch(() => {});
            }
        } catch (err) {
            console.error('[MisReportesSubView._mostrarEditorAprobacion]', err);
            restaurarVista();
            Toast.error('Error al abrir el editor de aprobación: ' + err.message);
        }
    }

    // ─────────────────────────────────────────────────────────
    //  Editar reporte de Calidad existente (formulario completo)
    // ─────────────────────────────────────────────────────────
    async _editarCalidad(idx, idReporte, cardEl) {
        const overlay = cardEl?.querySelector(`#ar-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        if (cardEl) cardEl.style.pointerEvents = 'none';

        try {
            let reporte = this._filtrados[idx];
            // Obtener datos completos si la tarjeta solo tiene campos resumidos
            if (!reporte || !reporte.conclusion || !reporte.observaciones) {
                const res = await this._obtenerReporteCompleto(idReporte, reporte);
                reporte = res || reporte;
            }
            if (!reporte) throw new Error('No se pudieron obtener los datos del reporte');

            this._mostrarEditorCalidad(reporte);
        } catch (err) {
            console.error('[MisReportesSubView._editarCalidad]', err);
            Toast.error('Error al cargar el reporte para editar: ' + err.message);
        } finally {
            if (overlay) overlay.style.display = 'none';
            if (cardEl) cardEl.style.pointerEvents = '';
        }
    }

    _mostrarEditorCalidad(reporte) {
        if (!this.submitCalidadUseCase) {
            Toast.error('No se puede editar: falta el caso de uso de calidad.');
            return;
        }

        if (this._calidadEditorInstance?.destroy) {
            try { this._calidadEditorInstance.destroy(); } catch (_) {}
            this._calidadEditorInstance = null;
        }

        this.container.innerHTML = `<div id="subform-viewport-cal" class="f-subform-viewport"></div>`;
        const subViewport = this.container.querySelector('#subform-viewport-cal');

        const restaurarVista = () => {
            if (this._calidadEditorInstance?.destroy) {
                try { this._calidadEditorInstance.destroy(); } catch (_) {}
            }
            this._calidadEditorInstance = null;
            this._render();
            this._renderLista();
        };

        try {
            // Reconstruir lote activo desde los campos del reporte para que
            // el LoteSelectorCard muestre la OP preseleccionada
            const loteActivo = {
                lote:             reporte.lote        || reporte.LOTE        || '',
                op:               reporte.op          || reporte.OP          || reporte.lote || '',
                planta:           reporte.planta      || reporte.PLANTA      || '',
                modulo:           reporte.modulo      || reporte.MODULO      || reporte.linea || '',
                linea:            reporte.linea       || reporte.LINEA       || reporte.modulo || '',
                cuento:           reporte.cuento      || reporte.CUENTO      || reporte.modulo || '',
                referencia:       reporte.referencia  || reporte.REFERENCIA  || '',
                tipoPrenda:       reporte.tipoPrenda  || reporte.prenda      || reporte.descripcion || '',
                descripcion:      reporte.descripcion || reporte.tipoPrenda  || '',
                proceso:          reporte.proceso     || reporte.PROCESO     || '',
                genero:           reporte.genero      || reporte.GENERO      || '',
                tejido:           reporte.tejido      || reporte.TEJIDO      || '',
                fechaSalida:      reporte.fechaSalida || reporte.salida      || reporte.SALIDA  || '',
                fechaEntrega:     reporte.fechaEntrega|| reporte.entrada     || reporte.ENTRADA || '',
                idProductora:     reporte.idProductora     || reporte.id_productora    || '',
                nombreProductora: reporte.nombreProductora || reporte.productora_nombre || reporte.productora || '',
                cantidad:         reporte.cantidadTotal    || reporte.cantidad          || 0,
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

            this._calidadEditorInstance = new CalidadSubForm({
                container:   subViewport,
                activeLote:  loteActivo,
                productoras: Array.isArray(productorasPrecargadas) ? productorasPrecargadas : [],
                submitUseCase: this.submitCalidadUseCase,
                dataService:   this.dataService,
                currentUser:   this.currentUser,
                initialData:   reporte,
                isEdit:        true,
                // Carga de extensiones/curva igual que en FormulariosModule
                onFetchExtensiones: async ({ op, idProductora }) => {
                    try {
                        const pid = String(idProductora || '').trim();
                        const opNum = Number(op) || 0;
                        if (!opNum || !pid) return [];
                        return await this.dataService.getCurvaOP({ op: opNum, idProductora: pid });
                    } catch (err) {
                        console.warn('[MisReportesSubView] Error consultando curva:', err);
                        return [];
                    }
                },
                onExtensionesLoaded: (loteConExts) => {
                    if (this._calidadEditorInstance && loteConExts && Array.isArray(loteConExts.extensiones)) {
                        if (this._calidadEditorInstance.activeLote) {
                            this._calidadEditorInstance.activeLote.extensiones = loteConExts.extensiones;
                        }
                    }
                },
                onBack: restaurarVista,
                onSuccess: () => {
                    restaurarVista();
                    this._cargarReportes();
                    Toast.success('Reporte actualizado. Lista refrescada.');
                }
            });
        } catch (err) {
            console.error('[MisReportesSubView._mostrarEditorCalidad]', err);
            restaurarVista();
            Toast.error('Error al abrir el editor de calidad: ' + err.message);
        }
    }
}
