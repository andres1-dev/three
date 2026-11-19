import { Store } from '../../../state/Store.js';
import { Toast } from '../../../components/Toast.js';
import { appLoaderHtml } from '../../../components/AppLoader.js';
import { convertirNumeroALetras } from '../../../../core/report-entities/cuenta/CuentaDeCobroEntity.js';
import { ENV } from '../../../../infrastructure/config/env.js';
import { compartirODescargarCuentaPdf } from '../utils/generarPdfCuenta.js';

export const PRODUCTORAS_CUENTA = [
    {
        id: 'angeles',
        id_productora: 2,
        label: 'Ángeles',
        nombre: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.',
        nit: '900.692.469-3',
        valor: 30000,
        tipo: 'fijo'
    },
    {
        id: 'universo',
        id_productora: 1,
        label: 'Universo',
        nombre: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.',
        nit: '900.284.712-4',
        valor: 350000,
        tipo: 'fijo'
    },
    {
        id: 'hacemos_moda',
        id_productora: 3,
        label: 'Hacemos Moda',
        nombre: 'HACEMOS MODA S.A.S.',
        nit: '901.913.995-1',
        valor: 30000,
        tipo: 'fijo'
    },
    {
        id: 'inversiones',
        id_productora: 4,
        label: 'Inversiones',
        nombre: 'INVERSIONES URBANA S.A.S.',
        nit: '900.047.252-7',
        valor: '',
        tipo: 'personalizado'
    }
];

const PRODUCTORA_MANUAL = 'manual';
const CONCEPTO_DEFAULT = 'RODAMIENTO POR VISITA A TALLERES';

const REQS_DEFAULT = [
    { id: 'iva', descripcion: 'Es responsable de IVA', cumple: false },
    { id: 'declarante', descripcion: 'Soy declarante de renta', cumple: false },
    { id: 'costos', descripcion: 'En mi declaración de renta utilizó costos o gastos procedentes', cumple: false },
    { id: 'exentas', descripcion: 'En mi declaración de renta utilizó rentas exentas', cumple: false }
];

function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

/** Deja solo dígitos de un valor monetario. */
function soloDigitos(v) { return String(v ?? '').replace(/\D/g, ''); }

/** Formatea como "$ 30.000" (o cadena vacía si no hay valor). */
function formatPesos(v) {
    const n = Number(soloDigitos(v));
    if (!n) return '';
    return `$ ${n.toLocaleString('es-CO')}`;
}

/**
 * Archivo → Cuentas de Cobro
 *
 * Flujo tipo Liquidación:
 *   - Paso 'historia': Lista de cuentas guardadas (cards) con Ver / Editar / Eliminar
 *   - Paso 'form': Formulario con <select> para productora, toggle de firma, auto-guardado de perfil
 */
export class CuentasSubView {
    constructor({ container, currentUser = null, dataService = null, onBack = null }) {
        this.container = container;
        this.currentUser = currentUser || Store.getState().currentUser || {};
        this.dataService = dataService;
        this.onBack = onBack;

        // Estado
        this._cuentas = [];
        this._loadingHistoria = true;
        this._pasoActual = 'historia'; // 'historia' | 'form'
        this._editId = null; // null = nueva, string = editando existente

        // Form state (vacío al iniciar)
        this._formData = this._formVacio();

        this._renderMain();
        this._cargarCuentas();
    }

    _formVacio() {
        return {
            selectedProductoraId: '',
            empresaNombre: '',
            empresaNit: '',
            valor: '',
            concepto: '',
            nombres: '',
            cedula: '',
            direccion: '',
            telefono: '',
            correo: '',
            requerimientos: REQS_DEFAULT.map(r => ({ ...r })),
            incluirFirma: true,
        };
    }

    $(sel) { return this.container?.querySelector(sel) || null; }

    // ─────────────────────────────────────────────────────────
    //  Render Principal
    // ─────────────────────────────────────────────────────────
    _renderMain() {
        if (!this.container) return;
        this.container.style.display = 'flex';
        this.container.style.flexDirection = 'column';
        this.container.style.flex = '1';
        this.container.style.minHeight = '0';
        this.container.style.width = '100%';

        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" id="cc-btn-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                    </svg>
                </button>
                <h1 class="page-title" id="cc-page-title">Cuentas</h1>
                <div class="header-actions">
                    <button class="icon-btn" id="cc-btn-nueva" type="button"
                            aria-label="Nueva Cuenta" title="Nueva Cuenta">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                    </button>
                    <button class="icon-btn" id="cc-btn-guardar" type="button"
                            aria-label="Guardar Cuenta" title="Guardar Cuenta" style="display:none;">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
                             stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </button>
                </div>
            </div>
            <div id="cc-view-container" class="liq-view-container"></div>
        `;

        this.$('#cc-btn-back')?.addEventListener('click', () => this._handleBack());
        this.$('#cc-btn-nueva')?.addEventListener('click', () => {
            this._editId = null;
            this._formData = this._formVacio();
            this._precargarPerfil();
            this._pasoActual = 'form';
            this._renderPaso();
        });
        this.$('#cc-btn-guardar')?.addEventListener('click', () => this._guardarYGenerar());

        this._renderPaso();
    }

    _syncHeader() {
        const btnNueva = this.$('#cc-btn-nueva');
        const btnGuardar = this.$('#cc-btn-guardar');
        const title = this.$('#cc-page-title');

        if (btnNueva) btnNueva.style.display = this._pasoActual === 'historia' ? '' : 'none';
        if (btnGuardar) btnGuardar.style.display = this._pasoActual === 'form' ? '' : 'none';
        if (title) {
            title.textContent = this._pasoActual === 'historia'
                ? 'Cuentas'
                : (this._editId ? 'Editar Cuenta' : 'Nueva Cuenta');
        }
    }

    _handleBack() {
        if (this._pasoActual === 'form') {
            this._pasoActual = 'historia';
            this._renderPaso();
            return;
        }
        this.onBack?.();
    }

    _renderPaso() {
        const vc = this.$('#cc-view-container');
        if (!vc) return;
        this._syncHeader();
        if (this._pasoActual === 'historia') {
            this._renderHistoria(vc);
        } else {
            this._renderForm(vc);
        }
    }

    _precargarPerfil() {
        const u = this.currentUser || {};
        this._formData.nombres = u.full_name || u.nombre || u.USUARIO || '';
        this._formData.cedula = u.cedula || u.CEDULA || '';
        this._formData.direccion = u.direccion || u.DIRECCION || '';
        this._formData.telefono = u.telefono || u.TELEFONO || '';
        this._formData.correo = u.email || u.correo || u.EMAIL || '';
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 0: Historia — Lista de cuentas guardadas
    // ─────────────────────────────────────────────────────────
    async _cargarCuentas() {
        this._loadingHistoria = true;
        const loader = this.$('#cc-hist-loader');
        if (loader) loader.style.display = 'flex';

        try {
            const u = this.currentUser || {};
            const res = await this.dataService.listarCuentas({
                email: u.email || u.correo || '',
                rol: u.rol || u.ROL || ''
            });
            const raw = Array.isArray(res) ? res : (res?.data || []);
            this._cuentas = raw.sort((a, b) => {
                const fa = new Date(a.fecha_generacion || a.created_at || 0).getTime();
                const fb = new Date(b.fecha_generacion || b.created_at || 0).getTime();
                return fb - fa;
            });
        } catch (err) {
            console.error('[CuentasSubView] Error al cargar cuentas:', err);
            this._cuentas = [];
        } finally {
            this._loadingHistoria = false;
            if (this._pasoActual === 'historia') this._renderPaso();
        }
    }

    _renderHistoria(container) {
        const loading = this._loadingHistoria;
        const cuentas = this._cuentas || [];

        const formatFecha = (iso) => {
            if (!iso) return '—';
            try {
                return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
            } catch (_) { return iso; }
        };

        const cardsHtml = cuentas.map((c, idx) => {
            const valor = c.valor ? `$${Number(c.valor).toLocaleString('es-CO')}` : '—';
            return `
                <div class="liq-hist-card ar-report-card ar-card-clickable" data-idx="${idx}" role="button" tabindex="0">
                    <div class="ar-card-top">
                        <span style="font-size:12px;font-weight:700;color:#047857;letter-spacing:0.02em;">
                            ${esc(c.empresa_nombre || '—')}
                        </span>
                        <span class="ar-card-fecha">${formatFecha(c.fecha_generacion || c.created_at)}</span>
                    </div>
                    <div class="ar-card-body">
                        <p class="ar-card-lote" style="font-size:13px;font-weight:700;color:#0f172a;margin:0 0 2px;">${esc(c.nombre_beneficiario || '—')}</p>
                        <p class="ar-card-ref" style="font-size:12px;color:#64748b;margin:0;">
                            NIT <strong>${esc(c.empresa_nit || '—')}</strong> · <strong>${valor}</strong>
                        </p>
                    </div>
                    <div class="ar-card-footer">
                        <div class="ar-card-actions-left">
                            <button class="ar-card-btn-basica cc-hist-btn-ver" data-idx="${idx}" title="Ver e imprimir">
                                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                    <circle cx="12" cy="12" r="3"/>
                                </svg>
                                <span>Ver</span>
                            </button>
                        </div>
                        <button class="ar-card-btn-editar cc-hist-btn-editar" data-idx="${idx}" title="Editar cuenta">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                            </svg>
                            <span>Editar</span>
                        </button>
                        <button class="ar-card-btn-basica cc-hist-btn-eliminar" data-idx="${idx}" title="Eliminar cuenta"
                                style="color:#dc2626;">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                            <span>Eliminar</span>
                        </button>
                        <button class="ar-card-btn-enviar cc-hist-btn-enviar" data-idx="${idx}" title="Compartir / Enviar cuenta de cobro">
                            <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                            </svg>
                            <span>Enviar</span>
                        </button>
                    </div>
                    <div class="ar-card-overlay" id="cc-overlay-${idx}" style="display:none;">
                        <div class="ar-spinner" style="width:20px;height:20px;border-width:2px;"></div>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="liq-hist-screen">
                <div id="cc-hist-loader" style="display:${loading ? 'flex' : 'none'};width:100%">
                    ${appLoaderHtml()}
                </div>

                ${!loading && cuentas.length === 0 ? `
                    <div class="liq-hist-empty">
                        <div class="ar-empty-icon">
                            <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                                <polyline points="14 2 14 8 20 8"/>
                                <line x1="16" y1="13" x2="8" y2="13"/>
                                <line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                        </div>
                        <p class="ar-empty-title">Sin cuentas de cobro</p>
                        <p class="ar-empty-sub">Aún no tienes cuentas registradas.<br>Toca <strong>+</strong> para crear una.</p>
                    </div>
                ` : ''}

                ${!loading && cuentas.length > 0 ? `
                    <div class="liq-hist-list">
                        ${cardsHtml}
                    </div>
                ` : ''}
            </div>
        `;

        // Bind: Ver
        container.querySelectorAll('.cc-hist-btn-ver').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const c = cuentas[parseInt(btn.dataset.idx)];
                if (c) this._verCuenta(c);
            });
        });

        // Bind: Editar
        container.querySelectorAll('.cc-hist-btn-editar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const c = cuentas[parseInt(btn.dataset.idx)];
                if (c) this._editarCuenta(c);
            });
        });

        // Bind: Eliminar
        container.querySelectorAll('.cc-hist-btn-eliminar').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const c = cuentas[idx];
                if (!c) return;
                if (!confirm(`¿Eliminar la cuenta de cobro para ${c.empresa_nombre || '—'}?`)) return;
                const overlay = container.querySelector(`#cc-overlay-${idx}`);
                if (overlay) overlay.style.display = 'flex';
                try {
                    await this.dataService.eliminarCuenta(c.id);
                    Toast.success('Cuenta eliminada.');
                    this._cargarCuentas();
                } catch (err) {
                    Toast.error('Error al eliminar: ' + (err.message || err));
                    if (overlay) overlay.style.display = 'none';
                }
            });
        });

        // Bind: Enviar / Compartir
        container.querySelectorAll('.cc-hist-btn-enviar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx);
                const c = cuentas[idx];
                const card = btn.closest('.liq-hist-card');
                if (c && card) this._enviarCuenta(c, idx, card);
            });
        });

        // Click en card → Ver
        container.querySelectorAll('.liq-hist-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('button')) return;
                const c = cuentas[parseInt(card.dataset.idx)];
                if (c) this._verCuenta(c);
            });
        });
    }

    _verCuenta(cuenta) {
        const payload = {
            id: cuenta.id,
            fecha: cuenta.fecha_generacion || new Date().toISOString(),
            firma_svg: cuenta.incluir_firma !== false ? (cuenta.firma_svg || '') : '',
            empresa: { nombre: cuenta.empresa_nombre, nit: cuenta.empresa_nit },
            beneficiario: {
                nombres: cuenta.nombre_beneficiario,
                cedula: cuenta.cedula,
                direccion: cuenta.direccion,
                telefono: cuenta.telefono,
                correo: cuenta.email_beneficiario
            },
            concepto: cuenta.concepto,
            valor: cuenta.valor,
            requerimientos: cuenta.requerimientos || REQS_DEFAULT
        };
        try {
            localStorage.setItem('temp_cuenta_cobro', JSON.stringify(payload));
            window.open('reports/cuenta.html', '_blank');
        } catch (e) {
            Toast.error('Error al abrir la cuenta.');
        }
    }

    async _enviarCuenta(cuenta, idx, cardEl) {
        const overlay = cardEl.querySelector(`#cc-overlay-${idx}`);
        if (overlay) overlay.style.display = 'flex';
        cardEl.style.pointerEvents = 'none';

        try {
            Toast.info('Preparando PDF de la cuenta de cobro...');

            const payload = {
                id: cuenta.id,
                fecha: cuenta.fecha_generacion || new Date().toISOString(),
                firma_svg: cuenta.incluir_firma !== false ? (cuenta.firma_svg || '') : '',
                incluir_firma: cuenta.incluir_firma !== false,
                empresa: { nombre: cuenta.empresa_nombre, nit: cuenta.empresa_nit },
                beneficiario: {
                    nombres: cuenta.nombre_beneficiario,
                    cedula: cuenta.cedula,
                    direccion: cuenta.direccion,
                    telefono: cuenta.telefono,
                    correo: cuenta.email_beneficiario
                },
                concepto: cuenta.concepto,
                valor: cuenta.valor,
                requerimientos: cuenta.requerimientos || REQS_DEFAULT
            };

            const prodLimpia = (cuenta.empresa_nombre || 'Empresa')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9_-]/g, '_');
            const idLimpio = String(cuenta.id || `CC_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_');
            const filename = `CuentaCobro_${prodLimpia}_${idLimpio}.pdf`;

            const valorFormateado = `$${Number(cuenta.valor || 0).toLocaleString('es-CO')}`;
            const mensajeTexto = `*Cuenta de Cobro - Grupo TDM*\n*Empresa:* ${cuenta.empresa_nombre}\n*NIT:* ${cuenta.empresa_nit}\n*Beneficiario:* ${cuenta.nombre_beneficiario}\n*Cédula:* ${cuenta.cedula}\n*Total:* ${valorFormateado}\n*Concepto:* ${cuenta.concepto}`;

            const result = await compartirODescargarCuentaPdf({
                cuenta: payload,
                filename,
                title: `Cuenta de Cobro - ${cuenta.empresa_nombre}`,
                text: mensajeTexto
            });

            if (result.shared) {
                Toast.success('¡Cuenta de cobro compartida exitosamente!');
            } else if (result.downloaded) {
                Toast.success(`PDF descargado: ${filename}`);
            }
        } catch (err) {
            console.error('[CuentasSubView._enviarCuenta]', err);
            Toast.error('Error al generar PDF: ' + (err?.message || err));
        } finally {
            if (overlay) overlay.style.display = 'none';
            cardEl.style.pointerEvents = '';
        }
    }

    _editarCuenta(cuenta) {
        this._editId = cuenta.id;

        // Buscar la productora por nombre para pre-seleccionar en el select
        const prod = PRODUCTORAS_CUENTA.find(p =>
            p.nombre.toUpperCase() === (cuenta.empresa_nombre || '').toUpperCase()
        );

        this._formData = {
            selectedProductoraId: prod?.id || (cuenta.empresa_nombre ? PRODUCTORA_MANUAL : ''),
            empresaNombre: cuenta.empresa_nombre || '',
            empresaNit: cuenta.empresa_nit || '',
            valor: cuenta.valor || '',
            concepto: cuenta.concepto || '',
            nombres: cuenta.nombre_beneficiario || '',
            cedula: cuenta.cedula || '',
            direccion: cuenta.direccion || '',
            telefono: cuenta.telefono || '',
            correo: cuenta.email_beneficiario || '',
            requerimientos: Array.isArray(cuenta.requerimientos) && cuenta.requerimientos.length > 0
                ? cuenta.requerimientos.map(r => ({ ...r }))
                : REQS_DEFAULT.map(r => ({ ...r })),
            incluirFirma: cuenta.incluir_firma !== false,
        };

        this._pasoActual = 'form';
        this._renderPaso();
    }

    // ─────────────────────────────────────────────────────────
    //  Paso 1: Formulario de Cuenta de Cobro
    // ─────────────────────────────────────────────────────────
    _renderForm(container) {
        const f = this._formData;

        const optionsProductora = PRODUCTORAS_CUENTA.map(p => `
            <option value="${p.id}" ${p.id === f.selectedProductoraId ? 'selected' : ''}>${esc(p.nombre)}</option>
        `).join('');

        const esManual = f.selectedProductoraId === PRODUCTORA_MANUAL;
        const prodSeleccionada = PRODUCTORAS_CUENTA.find(p => p.id === f.selectedProductoraId);
        const mostrarEmpresa = esManual || !!prodSeleccionada;
        const mostrarLetras = mostrarEmpresa && Number(soloDigitos(f.valor)) > 0;
        const valorLetras = f.valor ? convertirNumeroALetras(Number(soloDigitos(f.valor))) : '';

        container.innerHTML = `
            <form id="cc-form" class="f-subform-body cc-form-body" novalidate>
                <!-- ── Grupo 1: Productora, NIT, Valor y Concepto ── -->
                <section class="cc-group">
                    <div class="cc-group-title">
                        <span class="cc-group-num">1</span>
                        <span>Datos del Cobro</span>
                    </div>

                    <div class="f-form-grid">
                        <div class="f-form-group f-form-group--full" id="cc-prod-select-group" style="${esManual ? 'display:none;' : ''}">
                            <label class="f-label" for="cc-select-prod">Seleccionar Productora <span class="req">*</span></label>
                            <select id="cc-select-prod" class="f-input cc-select-prod">
                                <option value="">Seleccionar...</option>
                                <option value="${PRODUCTORA_MANUAL}" ${esManual ? 'selected' : ''}>Manual (otra empresa)</option>
                                ${optionsProductora}
                            </select>
                        </div>

                        <div class="f-form-group" data-cc-manual-field style="${esManual ? '' : 'display:none;'}">
                            <label class="f-label">Nombre de la Empresa <span class="req">*</span></label>
                            <div class="cc-input-icon-wrap">
                                <input type="text" id="cc-empresa-nombre" class="f-input" value="${esc(f.empresaNombre)}" required />
                                <button type="button" class="cc-input-icon-btn" id="cc-btn-volver-lista"
                                        title="Elegir productora de la lista" aria-label="Elegir productora de la lista">
                                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <line x1="8" y1="6" x2="21" y2="6"/>
                                        <line x1="8" y1="12" x2="21" y2="12"/>
                                        <line x1="8" y1="18" x2="21" y2="18"/>
                                        <circle cx="4" cy="6" r="1"/>
                                        <circle cx="4" cy="12" r="1"/>
                                        <circle cx="4" cy="18" r="1"/>
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <div class="f-form-group" data-cc-empresa-field style="${mostrarEmpresa ? '' : 'display:none;'}">
                            <label class="f-label">NIT de la Empresa <span class="req">*</span></label>
                            <input type="text" id="cc-empresa-nit" class="f-input" value="${esc(f.empresaNit)}" required />
                        </div>

                        <div class="f-form-group" data-cc-valor-field style="${mostrarEmpresa ? '' : 'display:none;'}">
                            <label class="f-label">Valor del Cobro ($ COP) <span class="req">*</span></label>
                            <input type="text" id="cc-valor" class="f-input cc-input-highlight" value="${esc(formatPesos(f.valor))}" placeholder="Ej: $ 30.000" inputmode="numeric" autocomplete="off" required />
                        </div>

                        <div class="f-form-group" id="cc-valor-letras-group" style="${mostrarLetras ? '' : 'display:none;'}">
                            <label class="f-label">Valor en Letras</label>
                            <input type="text" id="cc-valor-letras" class="f-input cc-valor-letras-input" value="${esc(valorLetras)}" readonly tabindex="-1" />
                        </div>

                        <div class="f-form-group f-form-group--full">
                            <label class="f-label">Por Concepto de: <span class="req">*</span></label>
                            <input type="text" id="cc-concepto" class="f-input" value="${esc(f.concepto)}" required />
                        </div>
                    </div>
                </section>

                <!-- ── Grupo 2: Datos del Beneficiario ── -->
                <section class="cc-group">
                    <div class="cc-group-title">
                        <span class="cc-group-num">2</span>
                        <span>Datos del Beneficiario</span>
                    </div>

                    <div class="f-form-grid">
                        <div class="f-form-group">
                            <label class="f-label">Nombres y Apellidos <span class="req">*</span></label>
                            <input type="text" id="cc-nombres" class="f-input" value="${esc(f.nombres)}" placeholder="Tus nombres completos..." required />
                        </div>

                        <div class="f-form-group">
                            <label class="f-label">Cédula o NIT <span class="req">*</span></label>
                            <input type="text" id="cc-cedula" class="f-input" value="${esc(f.cedula)}" placeholder="Ej: 1.151.944.996" required />
                        </div>

                        <div class="f-form-group f-form-group--full">
                            <label class="f-label">Dirección de Residencia <span class="req">*</span></label>
                            <input type="text" id="cc-direccion" class="f-input" value="${esc(f.direccion)}" placeholder="Ej: Tv. 25C # 25-68 Apto 201" required />
                        </div>

                        <div class="f-form-group">
                            <label class="f-label">Teléfono de Contacto</label>
                            <input type="tel" id="cc-telefono" class="f-input" value="${esc(f.telefono)}" placeholder="Ej: +57 310 899 6687" />
                        </div>

                        <div class="f-form-group">
                            <label class="f-label">Correo Electrónico</label>
                            <input type="email" id="cc-correo" class="f-input" value="${esc(f.correo)}" placeholder="Ej: correo@ejemplo.com" />
                        </div>
                    </div>
                </section>

                <!-- ── Grupo 3: Requisitos Tributarios ── -->
                <section class="cc-group">
                    <div class="cc-group-title">
                        <span class="cc-group-num">3</span>
                        <span>Requisitos Tributarios</span>
                    </div>

                    <div class="cc-req-list">
                        ${f.requerimientos.map(r => `
                            <div class="cc-req-row" data-req="${r.id}">
                                <div class="cc-req-desc">${esc(r.descripcion)}</div>
                                <div class="cc-req-options">
                                    <label class="cc-radio-label">
                                        <input type="radio" name="req_${r.id}" value="SI" ${r.cumple ? 'checked' : ''} />
                                        <span>SI</span>
                                    </label>
                                    <label class="cc-radio-label">
                                        <input type="radio" name="req_${r.id}" value="NO" ${!r.cumple ? 'checked' : ''} />
                                        <span>NO</span>
                                    </label>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </section>

                <!-- ── Grupo 4: Firma ── -->
                <section class="cc-group">
                    <div class="cc-group-title">
                        <span class="cc-group-num">4</span>
                        <span>Firma Digital</span>
                        <label class="cc-toggle-label cc-toggle-label--title">
                            <input type="checkbox" id="cc-incluir-firma" ${f.incluirFirma ? 'checked' : ''} />
                            <span class="cc-toggle-track"><span class="cc-toggle-thumb"></span></span>
                        </label>
                    </div>

                    <div class="cc-firma-toggle">
                        <div class="cc-firma-preview" id="cc-firma-preview" style="display:${f.incluirFirma ? 'flex' : 'none'};">
                            <div id="cc-firma-svg-box" class="cc-firma-svg-box">
                                <span style="color:#94a3b8;font-size:12px;">Cargando firma...</span>
                            </div>
                        </div>
                    </div>
                </section>
            </form>
        `;

        this._bindFormEvents();
        this._syncEmpresaSeccion();
        this._cargarFirmaPreview();
    }

    // Muestra u oculta empresa/NIT/valor según la selección de productora
    _syncEmpresaSeccion() {
        const f = this._formData;
        const esManual = f.selectedProductoraId === PRODUCTORA_MANUAL;
        const prod = PRODUCTORAS_CUENTA.find(p => p.id === f.selectedProductoraId);
        const mostrarEmpresa = esManual || !!prod;
        const valor = Number(soloDigitos(this.$('#cc-valor')?.value)) || 0;

        const grupoSel = this.$('#cc-prod-select-group');
        if (grupoSel) grupoSel.style.display = esManual ? 'none' : '';

        // Nombre de la empresa solo en ingreso manual (con productora, el select es el campo).
        this.container?.querySelectorAll('[data-cc-manual-field]').forEach(el => {
            el.style.display = esManual ? '' : 'none';
        });

        // NIT y Valor: editables con productora seleccionada o en manual.
        this.container?.querySelectorAll('[data-cc-empresa-field]').forEach(el => {
            el.style.display = mostrarEmpresa ? '' : 'none';
        });

        this.container?.querySelectorAll('[data-cc-valor-field]').forEach(el => {
            el.style.display = mostrarEmpresa ? '' : 'none';
        });

        const grupoLetras = this.$('#cc-valor-letras-group');
        if (grupoLetras) grupoLetras.style.display = (mostrarEmpresa && valor > 0) ? '' : 'none';
    }

    _bindFormEvents() {
        // Select productora
        this.$('#cc-select-prod')?.addEventListener('change', (e) => {
            const prodId = e.target.value;
            this._formData.selectedProductoraId = prodId;
            const prod = PRODUCTORAS_CUENTA.find(p => p.id === prodId);
            const inpNombre = this.$('#cc-empresa-nombre');
            const inpNit = this.$('#cc-empresa-nit');
            const inpValor = this.$('#cc-valor');
            const inpLetras = this.$('#cc-valor-letras');
            const inpConcepto = this.$('#cc-concepto');

            if (prod) {
                if (inpNombre) inpNombre.value = prod.nombre;
                if (inpNit) inpNit.value = prod.nit;
                this._formData.empresaNombre = prod.nombre;
                this._formData.empresaNit = prod.nit;

                // Concepto estándar al elegir una productora del catálogo
                if (inpConcepto) inpConcepto.value = CONCEPTO_DEFAULT;
                this._formData.concepto = CONCEPTO_DEFAULT;

                if (prod.tipo === 'fijo') {
                    if (inpValor) inpValor.value = formatPesos(prod.valor);
                    this._formData.valor = prod.valor;
                    if (inpLetras) inpLetras.value = convertirNumeroALetras(prod.valor);
                } else {
                    if (inpValor) { inpValor.value = ''; inpValor.focus(); }
                    this._formData.valor = '';
                    if (inpLetras) inpLetras.value = '';
                }
            } else {
                // Sin selección o ingreso manual: campos vacíos
                if (inpNombre) inpNombre.value = '';
                if (inpNit) inpNit.value = '';
                if (inpValor) inpValor.value = '';
                if (inpLetras) inpLetras.value = '';
                if (inpConcepto) inpConcepto.value = '';
                this._formData.empresaNombre = '';
                this._formData.empresaNit = '';
                this._formData.valor = '';
                this._formData.concepto = '';
            }

            this._syncEmpresaSeccion();
            if (prodId === PRODUCTORA_MANUAL) this.$('#cc-empresa-nombre')?.focus();
        });

        // Volver a la lista de productoras desde el ingreso manual
        this.$('#cc-btn-volver-lista')?.addEventListener('click', () => {
            this._formData.selectedProductoraId = '';
            const sel = this.$('#cc-select-prod');
            if (sel) sel.value = '';
            this._syncEmpresaSeccion();
            this.$('#cc-select-prod')?.focus();
        });

        // Valor → Letras (formato $ con miles)
        this.$('#cc-valor')?.addEventListener('input', (e) => {
            const v = Number(soloDigitos(e.target.value)) || 0;
            e.target.value = v > 0 ? formatPesos(v) : '';
            this._formData.valor = v;
            const inpLetras = this.$('#cc-valor-letras');
            if (inpLetras) inpLetras.value = v > 0 ? convertirNumeroALetras(v) : '';
            this._syncEmpresaSeccion();
        });

        // Requerimientos
        this.container?.querySelectorAll('.cc-req-row input[type="radio"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                const reqId = e.target.closest('.cc-req-row')?.dataset.req;
                const r = this._formData.requerimientos.find(x => x.id === reqId);
                if (r) r.cumple = e.target.value === 'SI';
            });
        });

        // Toggle firma
        this.$('#cc-incluir-firma')?.addEventListener('change', (e) => {
            this._formData.incluirFirma = e.target.checked;
            const preview = this.$('#cc-firma-preview');
            if (preview) preview.style.display = e.target.checked ? 'flex' : 'none';
        });

        // Submit
        this.$('#cc-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await this._guardarYGenerar();
        });
    }

    async _cargarFirmaPreview() {
        const box = this.$('#cc-firma-svg-box');
        if (!box) return;

        const firma = await this._obtenerFirmaSvg();
        if (firma && firma.includes('<svg')) {
            box.innerHTML = firma.replace(/<svg\b/i, '<svg style="max-width:200px;max-height:48px;width:100%;height:auto;display:block;"');
        } else {
            box.innerHTML = `
                <span style="color:#94a3b8;font-size:12px;display:flex;align-items:center;gap:6px;">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                    Sin firma registrada — registra una en Perfil
                </span>
            `;
        }
    }

    async _obtenerFirmaSvg() {
        let firma = this.currentUser?.firma_svg || this.currentUser?.firmaSvg || this.currentUser?.FIRMA_SVG || '';
        if (firma) return firma;

        const storeUser = Store.getState().currentUser || {};
        firma = storeUser.firma_svg || storeUser.firmaSvg || storeUser.FIRMA_SVG || '';
        if (firma) {
            this.currentUser = { ...this.currentUser, firma_svg: firma, firmaSvg: firma };
            return firma;
        }

        try {
            let accessToken = null;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && k.includes('-auth-token')) {
                    const s = JSON.parse(localStorage.getItem(k) || 'null');
                    if (s?.access_token) { accessToken = s.access_token; break; }
                }
            }
            if (accessToken && ENV.FUNCTIONS_URL) {
                const resp = await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`
                    },
                    body: JSON.stringify({ accion: 'OBTENER_PERFIL' })
                });
                if (resp.ok) {
                    const resJson = await resp.json();
                    const extra = resJson?.data || resJson?.perfil || resJson;
                    if (extra?.firma_svg) {
                        firma = extra.firma_svg;
                        this.currentUser = { ...this.currentUser, firma_svg: firma, firmaSvg: firma };
                        const su = Store.getState().currentUser || {};
                        Store.setState({ currentUser: { ...su, firma_svg: firma, firmaSvg: firma } });
                    }
                }
            }
        } catch (_) { }

        return firma;
    }

    // ─────────────────────────────────────────────────────────
    //  Guardar, auto-sync perfil y abrir plantilla
    // ─────────────────────────────────────────────────────────
    async _guardarYGenerar() {
        // Leer valores actuales del DOM
        const empresaNombre = this.$('#cc-empresa-nombre')?.value.trim() || '';
        const empresaNit = this.$('#cc-empresa-nit')?.value.trim() || '';
        const valorNum = Number(soloDigitos(this.$('#cc-valor')?.value)) || 0;
        const concepto = this.$('#cc-concepto')?.value.trim() || '';
        const nombres = this.$('#cc-nombres')?.value.trim() || '';
        const cedula = this.$('#cc-cedula')?.value.trim() || '';
        const direccion = this.$('#cc-direccion')?.value.trim() || '';
        const telefono = this.$('#cc-telefono')?.value.trim() || '';
        const correo = this.$('#cc-correo')?.value.trim() || '';

        // Validaciones
        if (!this._formData.selectedProductoraId) {
            Toast.warning('Por favor seleccione una productora o elija "Manual".');
            return;
        }
        if (!empresaNombre || !empresaNit) {
            Toast.warning('Por favor seleccione o ingrese la productora y NIT.');
            return;
        }
        if (valorNum <= 0) {
            Toast.warning('El valor del cobro debe ser mayor a cero.');
            return;
        }
        if (!nombres || !cedula || !direccion) {
            Toast.warning('Nombres, cédula y dirección son obligatorios.');
            return;
        }

        // Recoger requerimientos del DOM
        this.container?.querySelectorAll('.cc-req-row').forEach(row => {
            const reqId = row.dataset.req;
            const checked = row.querySelector('input[type="radio"]:checked');
            const r = this._formData.requerimientos.find(x => x.id === reqId);
            if (r && checked) r.cumple = checked.value === 'SI';
        });

        const incluirFirma = this.$('#cc-incluir-firma')?.checked ?? true;
        const firmaSvg = incluirFirma ? await this._obtenerFirmaSvg() : '';

        // Encontrar productora para id_productora
        const prod = PRODUCTORAS_CUENTA.find(p => p.id === this._formData.selectedProductoraId);

        const btn = this.$('#cc-btn-guardar');
        if (btn) btn.disabled = true;

        try {
            // 1. Auto-guardar perfil si cambió (sin email/teléfono)
            const perfilCambio = (
                nombres !== (this.currentUser.full_name || this.currentUser.nombre || '') ||
                cedula !== (this.currentUser.cedula || '') ||
                direccion !== (this.currentUser.direccion || '')
            );
            if (perfilCambio && this.dataService?.updateUser) {
                try {
                    const iden = this.currentUser.cedula || this.currentUser.id || cedula;
                    await this.dataService.updateUser(iden, {
                        full_name: nombres, nombre: nombres, cedula, direccion
                    });
                    this.currentUser = { ...this.currentUser, full_name: nombres, nombre: nombres, cedula, direccion };
                    Store.setState({ currentUser: { ...Store.getState().currentUser, full_name: nombres, nombre: nombres, cedula, direccion } });
                } catch (e) {
                    console.warn('[CuentasSubView] No se pudo actualizar el perfil:', e.message);
                }
            }

            // 2. Guardar cuenta en Supabase
            const payload = {
                id: this._editId || undefined,
                correo: this.currentUser.email || this.currentUser.correo || correo,
                nombre_beneficiario: nombres,
                cedula,
                direccion,
                telefono,
                email_beneficiario: correo,
                empresa_nombre: empresaNombre.toUpperCase(),
                empresa_nit: empresaNit,
                id_productora: prod?.id_productora ?? null,
                concepto: concepto,
                valor: valorNum,
                requerimientos: this._formData.requerimientos,
                firma_svg: firmaSvg,
                incluir_firma: incluirFirma,
                estado: 'GENERADA'
            };

            const res = await this.dataService.guardarCuenta(payload);
            const savedId = res?.data?.id || this._editId || payload.id;

            Toast.success(this._editId ? 'Cuenta actualizada.' : 'Cuenta guardada.');

            // 3. Abrir plantilla de impresión
            const printPayload = {
                id: savedId,
                fecha: new Date().toISOString(),
                firma_svg: firmaSvg,
                empresa: { nombre: empresaNombre.toUpperCase(), nit: empresaNit },
                beneficiario: { nombres, cedula, direccion, telefono, correo },
                concepto: concepto,
                valor: valorNum,
                requerimientos: this._formData.requerimientos
            };
            localStorage.setItem('temp_cuenta_cobro', JSON.stringify(printPayload));
            window.open('reports/cuenta.html', '_blank');

            // 4. Volver a historia y recargar
            this._pasoActual = 'historia';
            this._cargarCuentas();

        } catch (err) {
            console.error('[CuentasSubView] Error:', err);
            Toast.error('Error al guardar: ' + (err.message || err));
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    unmount() {
        this.container = null;
    }
}

