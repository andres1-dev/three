/**
 * Módulo: NUBE — Programación de Taller
 * Migrado desde legacy `migracion [ Imput ]/map/` (programacionView.js).
 * Flujo: pegar/ingresar tabla → revisar → Asentar a la tabla `extensiones`
 * (Supabase, vía Edge Function dedicada `/nube`).
 */
import { Toast } from '../../components/Toast.js';
import { Modal } from '../../components/Modal.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { Store } from '../../state/Store.js';
import {
    MAPPED_COLUMNS,
    parseHTMLTable,
    parseTabularLines,
    buildProgramacionJSON,
    buildColeccionJSON,
    jsonDataToGroups,
    validateClipboardPositions,
    validateExcelColeccionHeaders,
    detectUploadType,
    buildMasterJSON,
    validateMasterHeaders,
    detectProductoraDesdeCuento,
    isGeneralTdmHeaders,
    buildGeneralTdmJSON
} from '../../../core/services/ProgramacionEngine.js';

/**
 * Paletas de color idénticas al catálogo de Apps de Calidad.
 */
const PALETTES = {
    'Morado':   { light: '#ebe7fe', dark: '#a599f5' },
    'Azul':     { light: '#e0edff', dark: '#8aacf0' },
    'Celeste':  { light: '#e4f7ff', dark: '#7dc9f0' },
    'Verde':    { light: '#ddf8ea', dark: '#75d0a5' },
    'Turquesa': { light: '#dff9f7', dark: '#70ccc7' },
    'Naranja':  { light: '#fff0dd', dark: '#f0b070' },
    'Rojo':     { light: '#ffe0e7', dark: '#f08a9f' },
    'Rosa':     { light: '#feeaf7', dark: '#f0a0ca' },
    'Amarillo': { light: '#fff8dd', dark: '#e8ca60' }
};

/**
 * Íconos por PRODUCTORA (Streamline plump-color) para las tarjetas del HUB.
 * La clave se normaliza (mayúsculas, sin tildes, sin espacios ni signos):
 * así "Ángeles", "ANGELES" o "angeles " resuelven igual.
 * Todas las productoras usan el mismo ícono de nube con diferentes colores.
 */
const PRODUCTORA_ICON_MAP = {
    'UNIVERSO':          { icon: 'cloud-data-transfer-flat', palette: 'Celeste' },
    'ANGELES':           { icon: 'cloud-data-transfer-flat', palette: 'Amarillo' },
    'HACEMOSMODA':       { icon: 'cloud-data-transfer-flat', palette: 'Rosa' },
    'INVERSIONESURBANA': { icon: 'cloud-data-transfer-flat', palette: 'Morado' }
};

/**
 * Fallback cíclico para productoras sin entrada en PRODUCTORA_ICON_MAP:
 * todas usan el mismo ícono de nube con diferentes paletas.
 */
const PRODUCTORA_ICON_FALLBACK = [
    { icon: 'cloud-data-transfer-flat', palette: 'Turquesa' },
    { icon: 'cloud-data-transfer-flat', palette: 'Azul' },
    { icon: 'cloud-data-transfer-flat', palette: 'Morado' },
    { icon: 'cloud-data-transfer-flat', palette: 'Verde' },
    { icon: 'cloud-data-transfer-flat', palette: 'Naranja' },
    { icon: 'cloud-data-transfer-flat', palette: 'Celeste' },
    { icon: 'cloud-data-transfer-flat', palette: 'Rosa' },
    { icon: 'cloud-data-transfer-flat', palette: 'Amarillo' },
    { icon: 'cloud-data-transfer-flat', palette: 'Rojo' },
    { icon: 'cloud-data-transfer-flat', palette: 'Verde' },
    { icon: 'cloud-data-transfer-flat', palette: 'Morado' },
    { icon: 'cloud-data-transfer-flat', palette: 'Celeste' }
];

const ICON_API = 'https://api.iconify.design';
const hubSvgCache = new Map();

function fetchHubSVG(prefix, iconName) {
    const key = `${prefix}:${iconName}`;
    // L1: resultado ya resuelto o petición en vuelo (se comparte, no se duplica).
    if (hubSvgCache.has(key)) return hubSvgCache.get(key);

    const request = (async () => {
        const url = `${ICON_API}/${prefix}/${encodeURIComponent(iconName)}.svg`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('SVG no encontrado');
        return await res.text();
    })().catch(err => {
        hubSvgCache.delete(key); // permite reintento si la red falla
        throw err;
    });

    hubSvgCache.set(key, request);
    return request;
}

function hubExtractColors(svg) {
    const found = new Set();
    (svg.match(/#[0-9a-fA-F]{3,8}/g) || []).forEach(c => {
        if (c.length === 4 || c.length === 7) found.add(c.toUpperCase());
    });
    return [...found];
}

function hubLum(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    return parseInt(hex.slice(0, 2), 16) * 0.299
         + parseInt(hex.slice(2, 4), 16) * 0.587
         + parseInt(hex.slice(4, 6), 16) * 0.114;
}

function hubRecolor(svg, palette) {
    const colors = hubExtractColors(svg);
    if (!colors.length) return svg;
    if (colors.length === 1) return svg.replaceAll(colors[0], palette.light);
    const sorted = [...colors].sort((a, b) => hubLum(a) - hubLum(b));
    const darkRef = sorted[0];
    let result = svg;
    colors.forEach(color => {
        const rep = color === darkRef ? palette.dark : palette.light;
        result = result.replace(new RegExp(color, 'gi'), rep);
    });
    return result;
}

function hubToElement(svgText, size = '100%') {
    const parser = new DOMParser();
    const el = parser.parseFromString(svgText, 'image/svg+xml').documentElement;
    el.setAttribute('width', size);
    el.setAttribute('height', size);
    el.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    el.style.display = 'block';
    return el;
}

/**
 * Normaliza nombres de productora para el mapeo de íconos:
 * mayúsculas, sin tildes/diéresis y sin espacios ni signos.
 * "Inversiones Urbana" → "INVERSIONESURBANA".
 */
function hubNormName(s) {
    return String(s || '')
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]/g, '');
}

/**
 * Resuelve ícono + paleta de una productora: mapeo explícito por nombre
 * (Universo, Ángeles, Hacemos Moda, Inversiones Urbana...) probando
 * nombre_corto → productora → nombre, con fallback cíclico determinista.
 * Compartido por el HUB y por la precarga de íconos.
 */
function iconParaProductora(p, index) {
    for (const key of [p?.nombre_corto, p?.productora, p?.nombre]) {
        const norm = hubNormName(key);
        if (norm && PRODUCTORA_ICON_MAP[norm]) return PRODUCTORA_ICON_MAP[norm];
    }
    return PRODUCTORA_ICON_FALLBACK[index % PRODUCTORA_ICON_FALLBACK.length];
}

/**
 * NOMBRE DE PRODUCTORA EN FORMATO ORACIÓN (ej. "INVERSIONES URBANA" → "Inversiones Urbana").
 * Regla:
 *  · Mezcla de mayúsculas/minúsculas ("Inversiones Urbana") → se respeta tal cual.
 *  · Todo mayúsculas (dato legacy) o todo minúsculas → se normaliza a oración.
 *  · Siglas y razones sociales ("S.A.S", "LTDA", "NIT") se conservan en mayúsculas.
 *  · Conectores ("de", "la", "y"…) en minúscula salvo al inicio.
 * @param {string} name
 * @returns {string}
 */
export function nombreProductoraLegible(name) {
    const raw = String(name ?? '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';

    const tieneMinus = /[a-záéíóúüñ]/.test(raw);
    const tieneMayus = /[A-ZÁÉÍÓÚÜÑ]/.test(raw);
    // Ya viene en formato oración (mezcla) → no tocar.
    if (tieneMinus && tieneMayus) return raw;

    const CONECTORES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'o', 'u', 'en', 'por', 'para', 'con', 'al']);
    // Siglas y razones sociales que se conservan en mayúsculas.
    const SIGLAS = new Set(['ltda', 'sas', 'sa', 'nit', 'tdm', 'eu', 'sca', 'cia', 's.a', 's.a.s']);

    return raw.split(' ').map((orig, i) => {
        const tok = orig.toLowerCase();
        if (!tok) return '';
        // Siglas / razones sociales: "S.A.S", "S.A", "LTDA", "SAS"…
        if (tok.includes('.') || SIGLAS.has(tok)) return orig.toUpperCase();
        // Conectores en minúscula salvo al inicio.
        if (i > 0 && CONECTORES.has(tok)) return tok;
        return tok.charAt(0).toUpperCase() + tok.slice(1);
    }).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Tarjetas de resumen que pertenecen a UNA sola productora.
 * Se usa al entrar desde el HUB: la vista muestra únicamente esa productora.
 * @param {Array} list
 * @param {string} idProductora
 * @returns {Array}
 */
export function filtrarResumenPorProductora(list, idProductora) {
    const rows = Array.isArray(list) ? list : [];
    const pid = String(idProductora ?? '').trim();
    if (!pid) return rows;
    return rows.filter(r => String(r?.id_productora ?? '').trim() === pid);
}

export class NubeModule {
    constructor({ router, guardarProgramacionUseCase, listarProgramacionUseCase, getProductorasNubeUseCase, resumenProgramacionUseCase, syncConfeccionUseCase, syncProcesosUseCase, listarMasterUseCase }) {
        this.router = router;
        this.guardarProgramacionUseCase = guardarProgramacionUseCase;
        this.listarProgramacionUseCase = listarProgramacionUseCase;
        this.getProductorasNubeUseCase = getProductorasNubeUseCase;
        this.resumenProgramacionUseCase = resumenProgramacionUseCase;
        this.syncConfeccionUseCase = syncConfeccionUseCase;
        this.syncProcesosUseCase = syncProcesosUseCase;
        this.listarMasterUseCase = listarMasterUseCase;
        this.container = null;
        this._docPaste = null;
        this._docKey = null;

        // Estado (legacy programacionView)
        this.rawHeaders = [];
        this.rawGrid = [];
        this.colMapping = {};
        this.jsonData = [];
        this.dataMode = '';
        this.sourceName = '';
        this.viewMode = 'lotes';
        this.productoras = [];

        this.idProductora = '';
        this.productoraNombre = '';
        // Productora bloqueada por defecto (candado cerrado) en NUBE.
        // Se desbloquea con clic en el candado para cambiar de productora
        // y se vuelve a bloquear al elegir o al auto-detectarse por CUENTO.
        // USER-P (Producción): fija siempre, sin candado visible.
        this._productoraBloqueada = true;

        // Vista actual dentro del módulo: 'HUB' (tarjetas de productoras)
        // o 'PRODUCTORA' (módulo filtrado por la productora elegida en el HUB).
        this._view = 'HUB';

        // Datos de Confección y Procesos
        this.confeccionData = [];
        this.procesosData = [];
        // Interfaz limpia: la carga solo se confirma en la ventana de confirmación.
        // Hasta entonces los botones Asentar/Limpiar permanecen ocultos.
        this._cargaConfirmada = false;
    }

    // Nombre CORTO de la productora (columna nombre_corto): SOLO visual para el
    // header (nube-page-title). Los datos guardados y el label siguen usando el
    // nombre completo (this.productoraNombre).
    productoraNombreCorto = '';

    _LOCK_ICON_LOCKED = `
        <svg class="lock-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
        </svg>`;

    _LOCK_ICON_UNLOCKED = `
        <svg class="lock-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 9.9-1"></path>
        </svg>`;

    _setProductoraBloqueada(bloqueada) {
        // USER-P (Producción): la productora es fija → SIEMPRE bloqueada, nunca desbloqueable.
        if (this._isUserP()) bloqueada = true;
        this._productoraBloqueada = !!bloqueada;
        const sel = this.$('nubeProveedor');
        const btn = this.$('btn-clear-productora');
        if (sel) sel.disabled = this._productoraBloqueada;
        if (btn) {
            btn.dataset.state = this._productoraBloqueada ? 'locked' : 'unlocked';
            btn.title = this._productoraBloqueada
                ? 'Productora bloqueada — clic para desbloquear'
                : 'Productora desbloqueada — clic para bloquear';
            btn.setAttribute('aria-label', btn.title);
            btn.innerHTML = this._productoraBloqueada ? this._LOCK_ICON_LOCKED : this._LOCK_ICON_UNLOCKED;
        }
        this._syncProductoraUI();
    }

    $(id) { return this.container ? this.container.querySelector('#' + id) : null; }
    _user() { return Store.getState().currentUser || {}; }
    _userEmail() { const u = this._user(); return u.email || u.correo || ''; }
    _userNombre() { const u = this._user(); return u.displayName || u.nombre || u.email || u.correo || ''; }
    _userRole() { const u = this._user(); return u.rol || u.role || ''; }
    _isUserP() { return String(this._userRole()).toUpperCase() === 'USER-P'; }
    _userProductoraId() { const u = this._user(); return u.idProductora || u.id_productora || null; }
    _userProductoraName() { const u = this._user(); return u.productora || ''; }
    _escapeHtml(s) {
        if (s === null || s === undefined) return '';
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    async mount(vp) {
        this.viewport = vp;
        this.container = document.createElement('div');
        this.container.className = 'mod-nube';
        vp.innerHTML = '';
        vp.appendChild(this.container);

        // Cargar directamente la productora del perfil del usuario
        // Para ADMIN/MODERATOR: mostrar selector en header para cambiar
        // Para USER-P: productora fija sin selector
        await this._loadProductoraFromProfile();
    }

    _showSkeleton(on) {
        const sk = this.container?.querySelector('#nube-skeleton');
        const real = this.container?.querySelector('#nube-real');
        if (sk) sk.style.display = on ? 'flex' : 'none';
        if (real) real.style.display = on ? 'none' : 'flex';
    }

    // ── CARGAR PRODUCTORA DESDE PERFIL ─────────────────────────────────────
    async _loadProductoraFromProfile() {
        this._view = 'PRODUCTORA';

        try {
            this.productoras = await this.getProductorasNubeUseCase.execute();
        } catch (err) {
            console.error('[NubeModule] Error al cargar productoras:', err);
            this.productoras = [];
        }

        // Determinar productora según el rol y perfil del usuario
        const role = String(this._userRole()).toUpperCase();
        let productoraInicial = null;

        if (role === 'USER-P') {
            // USER-P: solo su productora asignada
            const uid = this._userProductoraId() != null ? String(this._userProductoraId()) : '';
            const uname = String(this._userProductoraName() || '').trim();
            productoraInicial = uid
                ? (this.productoras || []).find(p => String(p.id_productora ?? p.nit ?? p.id ?? '') === uid)
                : null;
            if (!productoraInicial && uname) {
                productoraInicial = (this.productoras || []).find(p => {
                    const prodName = String(p.productora || p.nombre_corto || p.nombre || '').toUpperCase().trim();
                    return prodName === uname.toUpperCase();
                });
            }
            if (!productoraInicial && (uid || uname)) {
                productoraInicial = { id_productora: uid || uname, productora: uname || uid };
            }
            this._productoraBloqueada = true; // USER-P siempre bloqueado
        } else {
            // ADMIN/MODERATOR: productora del perfil si existe, sino la primera
            const uid = this._userProductoraId() != null ? String(this._userProductoraId()) : '';
            const uname = String(this._userProductoraName() || '').trim();
            if (uid) {
                productoraInicial = (this.productoras || []).find(p => String(p.id_productora ?? p.nit ?? p.id ?? '') === uid);
            }
            if (!productoraInicial && uname) {
                productoraInicial = (this.productoras || []).find(p => {
                    const prodName = String(p.productora || p.nombre_corto || p.nombre || '').toUpperCase().trim();
                    return prodName === uname.toUpperCase();
                });
            }
            if (!productoraInicial && this.productoras?.length) {
                productoraInicial = this.productoras[0];
            }
            this._productoraBloqueada = false; // ADMIN/MODERATOR puede cambiar
        }

        if (!productoraInicial) {
            this.container.innerHTML = `
                <div class="page-header">
                    <button class="icon-btn back-btn" id="btn-nube-back" aria-label="Volver">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="15 18 9 12 15 6"></polyline>
                        </svg>
                    </button>
                    <h1 class="page-title">Nube</h1>
                </div>
                <div style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:48px 0;color:var(--color-text-muted,#94a3b8);font-size:13px;">
                    <span>Sin productoras disponibles para tu usuario.</span>
                </div>
            `;
            this.container.querySelector('#btn-nube-back')?.addEventListener('click', () => {
                this.router.navigate('apps');
            });
            return;
        }

        // Reset del estado de carga
        this.rawHeaders = [];
        this.rawGrid = [];
        this.colMapping = {};
        this.jsonData = [];
        this.dataMode = '';
        this.sourceName = '';
        this.viewMode = 'lotes';
        this.confeccionData = [];
        this.procesosData = [];
        this._cargaConfirmada = false;

        this.idProductora = String(productoraInicial.id_productora ?? productoraInicial.nit ?? productoraInicial.id ?? '');
        this.productoraNombre = nombreProductoraLegible(productoraInicial.productora || productoraInicial.nombre_corto);
        this.productoraNombreCorto = this._nombreCortoDe(productoraInicial);

        // Render del módulo completo
        this._render();
        this._bindEvents();

        // Para ADMIN/MODERATOR: mostrar botón de switch en el header
        // Para USER-P: ocultar el botón (productora fija)
        const switchBtn = this.$('btn-switch-productora');
        if (switchBtn) {
            switchBtn.style.display = role === 'USER-P' ? 'none' : 'flex';
        }

        this._syncProductoraUI();

        this._showSkeleton(true);
        try {
            await Promise.all([
                this._cargarProductoras(this.idProductora, true), // keepState: true para no reiniciar
                this._cargarResumen({ force: true })
            ]);
            this._renderExcelGrid();
        } catch (e) {
            console.error('[NubeModule] Error al cargar productora:', e);
        } finally {
            this._showSkeleton(false);
        }
    }

    unmount() {
        if (this._docPaste) { document.removeEventListener('paste', this._docPaste); this._docPaste = null; }
        if (this.container) this.container.innerHTML = '';
        this.container = null;
    }

    _render() {
        this.container.innerHTML = `
            <!-- ════ PAGE-HEADER REAL (Siempre visible, nunca en skeleton) ════ -->
            <div class="page-header">
                <button class="icon-btn back-btn" id="btn-nube-back" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <h1 class="page-title" id="nube-page-title">${this._escapeHtml(this._tituloHeader())}</h1>
                <button class="icon-btn" id="btn-switch-productora" aria-label="Cambiar Productora" style="display:none;">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="4" y="2" width="16" height="20" rx="2" ry="2"/>
                        <path d="M9 22v-4h6v4"/>
                        <path d="M8 6h.01M8 10h.01M8 14h.01M16 6h.01M16 10h.01M16 14h.01"/>
                    </svg>
                </button>
            </div>

            <!-- ════ LOADER GLOBAL (SVG animado) ════ -->
            ${appLoaderHtml('Cargando...', 'nube-skeleton')}

            <!-- ════ CONTENIDO REAL (Cuerpo) ════ -->
            <div class="nube-real" id="nube-real" style="display:none; flex-direction:column; flex:1;">
                <!-- Selector de Productora (oculto por defecto) -->
                <div class="productora-selector-container" id="productora-selector-container" style="display:none;">
                    <div class="productora-selector-inner">
                        <select id="nubeProveedor" class="productora-select" aria-label="Seleccione Productora">
                            <option value="">Seleccione...</option>
                        </select>
                        <button class="icon-btn" id="btn-close-productora-selector" aria-label="Cerrar">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="18" y1="6" x2="6" y2="18"></line>
                                <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                        </button>
                    </div>
                </div>

                <div class="nube-body">
                    <!-- Resumen: tarjeta única con secciones colapsables -->
                    <div class="nube-resumen-card">

                        <!-- 1. Extensiones (colapsado por defecto) -->
                        <div class="nube-sec-item" id="nube-acc-extensiones">
                            <button type="button" class="nube-sec-header" data-target="nube-acc-extensiones-body" aria-expanded="false">
                                <div class="nube-acc-title-box">
                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                                    </svg>
                                    <span class="nube-acc-title">Extensiones</span>
                                    <span class="nube-acc-badge" id="badge-count-extensiones">0</span>
                                </div>
                                <svg class="nube-acc-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2">
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </button>
                            <div class="nube-sec-body" id="nube-acc-extensiones-body" style="display:none;">
                                <table class="nube-resumen-table">
                                    <tbody id="nubeResumenTbodyExtensiones"></tbody>
                                </table>
                                <div id="nubeResumenEmptyExtensiones" class="nube-resumen-empty">Sin registros guardados todavía.</div>
                            </div>
                        </div>

                        <!-- Divider -->
                        <div class="nube-sec-divider"></div>

                        <!-- 2. Confección -->
                        <div class="nube-sec-item" id="nube-acc-confeccion">
                            <button type="button" class="nube-sec-header" data-target="nube-acc-confeccion-body" aria-expanded="false">
                                <div class="nube-acc-title-box">
                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                                        <line x1="3" y1="6" x2="21" y2="6"/>
                                        <path d="M16 10a4 4 0 0 1-8 0"/>
                                    </svg>
                                    <span class="nube-acc-title">Confección</span>
                                    <span class="nube-acc-badge" id="badge-count-confeccion">0</span>
                                </div>
                                <svg class="nube-acc-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2">
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </button>
                            <div class="nube-sec-body" id="nube-acc-confeccion-body" style="display:none;">
                                <table class="nube-resumen-table">
                                    <tbody id="nubeResumenTbodyConfeccion"></tbody>
                                </table>
                                <div id="nubeResumenEmptyConfeccion" class="nube-resumen-empty">Sin registros guardados todavía.</div>
                            </div>
                        </div>

                        <!-- Divider -->
                        <div class="nube-sec-divider"></div>

                        <!-- 3. Procesos -->
                        <div class="nube-sec-item" id="nube-acc-procesos">
                            <button type="button" class="nube-sec-header" data-target="nube-acc-procesos-body" aria-expanded="false">
                                <div class="nube-acc-title-box">
                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <circle cx="12" cy="12" r="3"/>
                                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                                    </svg>
                                    <span class="nube-acc-title">Procesos</span>
                                    <span class="nube-acc-badge" id="badge-count-procesos">0</span>
                                </div>
                                <svg class="nube-acc-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2">
                                    <polyline points="6 9 12 15 18 9"/>
                                </svg>
                            </button>
                            <div class="nube-sec-body" id="nube-acc-procesos-body" style="display:none;">
                                <table class="nube-resumen-table">
                                    <tbody id="nubeResumenTbodyProcesos"></tbody>
                                </table>
                                <div id="nubeResumenEmptyProcesos" class="nube-resumen-empty">Sin registros guardados todavía.</div>
                            </div>
                        </div>

                    </div>

                    <div id="nubeExcelZone" class="nube-excel-zone" tabindex="0" role="grid" aria-label="Área de pegado de tabla. Haz clic y pega con Ctrl+V"></div>

                    <div class="lotes-top-bar hidden" id="nubeLotesBar">
                        <div class="lotes-filter">
                            <input type="text" id="nubeFilterOp" placeholder="Filtrar por OP…" inputmode="numeric">
                            <button id="btnNubeClearFilter" class="nube-btn nube-btn-icon" title="Limpiar filtro">✕</button>
                        </div>
                        <div class="lotes-stats">
                            <span class="lotes-stat" id="nubeLotesSource">Sin datos</span>
                            <span class="lotes-stat"><strong id="nubeStatOps">0</strong>&nbsp;OPs</span>
                            <span class="lotes-stat"><strong id="nubeStatExt">0</strong>&nbsp;extensiones</span>
                        </div>
                    </div>
                    <div id="nubeLotesContainer" class="lotes-container hidden">
                        <div class="lotes-empty">Pega la tabla o sube el Excel de colección para ver los lotes</div>
                    </div>

                    <div id="nubeJSONSection" class="nube-json-section hidden">
                        <div class="nube-json-bar">
                            <span class="nube-json-title">JSON de programación</span>
                            <button id="btnNubeCopyJsonView" class="nube-btn">Copiar</button>
                        </div>
                        <pre id="nubeJSONContent" class="nube-json-pre">[]</pre>
                    </div>

                    <input type="file" id="nubeFileInput" accept=".xlsx,.xls,.csv" style="display:none;">
                </div>
            </div>
        `;
    }

    _bindEvents() {
        // Volver: siempre navega a Apps
        this.container.querySelector('#btn-nube-back')?.addEventListener('click', () => {
            this.router.navigate('apps');
        });

        // Botón de switch de productora (solo ADMIN/MODERATOR)
        this.container.querySelector('#btn-switch-productora')?.addEventListener('click', () => {
            const selector = this.$('productora-selector-container');
            if (selector) selector.style.display = 'block';
        });

        // Cerrar selector de productora
        this.container.querySelector('#btn-close-productora-selector')?.addEventListener('click', () => {
            const selector = this.$('productora-selector-container');
            if (selector) selector.style.display = 'none';
        });

        // Cambio de productora en el select
        this.container.querySelector('#nubeProveedor')?.addEventListener('change', (e) => {
            const found = this.productoras.find(p => String(p.id_productora ?? p.nit ?? p.id ?? '') === String(e.target.value));
            this.idProductora = found ? String(found.id_productora ?? found.nit ?? found.id ?? '') : '';
            this.productoraNombre = found ? nombreProductoraLegible(found.productora || found.nombre_corto) : '';
            this.productoraNombreCorto = found ? this._nombreCortoDe(found) : '';
            this._syncProductoraUI();

            // Cerrar el selector
            const selector = this.$('productora-selector-container');
            if (selector) selector.style.display = 'none';

            this._renderExcelGrid();
            this._updateUIState(this.rawGrid.length);
            // Cambio de productora: REFRESCO FORZADO de ESA productora
            this._cargarResumen({ force: true });
        });

        // Secciones colapsables dentro de la tarjeta unificada

        // Secciones colapsables dentro de la tarjeta unificada
        this.container.querySelectorAll('.nube-sec-header').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.target;
                const body = this.container.querySelector('#' + targetId);
                const item = btn.closest('.nube-sec-item');
                if (!body || !item) return;

                const isCurrentlyOpen = body.style.display !== 'none';
                body.style.display = isCurrentlyOpen ? 'none' : 'block';
                item.classList.toggle('is-open', !isCurrentlyOpen);
                btn.setAttribute('aria-expanded', String(!isCurrentlyOpen));
            });
        });

        // Evitar listener de paste duplicado al re-entrar al módulo desde el HUB
        if (this._docPaste) { document.removeEventListener('paste', this._docPaste); this._docPaste = null; }
        this._docPaste = (e) => {
            if (!this.idProductora) { e.preventDefault(); Toast.warning('Primero seleccione la productora.'); return; }
            if (e.target.classList && e.target.classList.contains('xls-cell')) return;
            e.preventDefault();
            this._handleIncomingPaste(e.clipboardData);
        };
        document.addEventListener('paste', this._docPaste);

        // Filtro de OP en la vista de lotes
        this.$('nubeFilterOp')?.addEventListener('input', () => this._refreshDerivedViews());
        this.$('btnNubeClearFilter')?.addEventListener('click', () => {
            const inp = this.$('nubeFilterOp');
            if (inp) { inp.value = ''; this._refreshDerivedViews(); inp.focus(); }
        });

        // Archivo (Excel/CSV)
        this.$('nubeFileInput')?.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) this._handleExcelFile(e.target.files[0]);
            e.target.value = '';
        });
    }

    /**
     * Nombre CORTO de una productora (columna nombre_corto del catálogo).
     * SOLO se usa para el header visual (nube-page-title): los datos guardados
     * y los labels siguen usando el nombre completo (this.productoraNombre).
     */
    _nombreCortoDe(p) {
        if (p && typeof p === 'object') {
            return nombreProductoraLegible(p.nombre_corto || p.productora || p.nombre || '');
        }
        return nombreProductoraLegible(p);
    }

    /**
     * Nombre CORTO de la productora del catálogo (por id).
     * @param {string|number} idProductora
     * @returns {string}
     */
    _nombreCortoDeCatalogo(idProductora) {
        const pid = String(idProductora ?? '').trim();
        if (!pid) return '';
        const found = (this.productoras || []).find(
            p => String(p.id_productora ?? p.nit ?? p.id ?? '') === pid
        );
        return found ? this._nombreCortoDe(found) : '';
    }

    _tituloHeader() {
        // Header: al entrar por una productora se muestra SU nombre corto;
        // en el HUB se muestra el nombre del módulo ("Nube").
        // El nombre completo se conserva en this.productoraNombre (datos/label).
        if (this._view !== 'PRODUCTORA') return 'Nube';
        return this.productoraNombreCorto || this.productoraNombre || 'Nube';
    }

    _syncProductoraTitulo() {
        const h1 = this.$('nube-page-title');
        if (h1) h1.textContent = this._tituloHeader();
    }

    _syncProductoraUI() {
        // El header sigue a la productora vigente
        this._syncProductoraTitulo();
    }

    async _cargarProductoras(preselectId = null, keepState = false) {
        this.productoras = await this.getProductorasNubeUseCase.execute();
        const sel = this.$('nubeProveedor');
        if (!sel) return;

        // Solo reiniciar estado si no se pide mantenerlo (para carga desde perfil)
        if (!keepState) {
            this.idProductora = '';
            this.productoraNombre = '';
            this.productoraNombreCorto = '';
        }

        sel.innerHTML = ['<option value="">Seleccione...</option>']
            .concat(this.productoras.map(p => {
                const num = String(p.id_productora ?? p.nit ?? p.id ?? '');
                const name = nombreProductoraLegible(p.productora || p.nombre_corto || p.nombre || num);
                return `<option value="${this._escapeHtml(num)}">${this._escapeHtml(name)}</option>`;
            }))
            .join('');

        // Preselección explícita (entrada desde perfil):
        if (preselectId) {
            sel.value = String(preselectId);
        }
    }

    _updateUIState(count) {
        // INTERFAZ LIMPIA: ya no hay botones físicos (Asentar/Limpiar).
        // El guardado se realiza desde el modal de confirmación (_confirmarCarga).
        // Se conserva por compatibilidad con todas las llamadas existentes.
        return;
    }

    _applyViewMode() {
        const zone = this.$('nubeExcelZone');
        const lotesBar = this.$('nubeLotesBar');
        const lotesContainer = this.$('nubeLotesContainer');
        const jsonSection = this.$('nubeJSONSection');

        // INTERFAZ LIMPIA: nunca se muestran tablas, JSON, CSV ni inputs de
        // búsqueda con lo que se carga. La zona solo conserva el CTA de importar.
        if (zone) zone.classList.remove('hidden');
        if (lotesBar) lotesBar.classList.add('hidden');
        if (lotesContainer) lotesContainer.classList.add('hidden');
        if (jsonSection) jsonSection.classList.add('hidden');
    }
// ── 3. RENDER DE LA HOJA EXCEL (grid editable) ─────────────────────────
    _colLetter(i) {
        let s = '', n = i + 1;
        while (n > 0) { s = String.fromCharCode(64 + (n % 26 || 26)) + s; n = Math.floor((n - 1) / 26); }
        return s;
    }

    _renderExcelGrid() {
        const zone = this.$('nubeExcelZone');
        if (!zone) return;

        // INTERFAZ LIMPIA: jamás se pinta la hoja con los datos cargados.
        // Solo se mantiene el estado interno (rawGrid → jsonData) y el CTA de importar.
        this._applyData();
        zone.innerHTML = this._buildEmptyStateHtml();
        this._setupGridEvents(zone);
        this._updateUIState(this.rawGrid.length);
        return;

        /* El grid editable quedó obsoleto por la interfaz limpia (bloque inaccesible). */
        if (!this.rawGrid.length) {
            zone.innerHTML = this._buildEmptyStateHtml();
            this._setupGridEvents(zone);
            this._updateUIState(0);
            this._applyData();
            return;
        }

        const maxCols = Math.max(this.rawHeaders.length, ...this.rawGrid.map(r => r.length));

        let theadCells = `<th class="xls-corner-cell" title="Eliminar / Fila"></th>`;
        for (let c = 0; c < maxCols; c++) {
            const letter = this._colLetter(c);
            const headerName = this.rawHeaders[c] || `Columna ${c + 1}`;
            const mappedKey = this.colMapping[c] || '';
            const optionsHtml = [
                `<option value="">(Sin mapear)</option>`,
                ...MAPPED_COLUMNS.map(m =>
                    `<option value="${m.key}" ${m.key === mappedKey ? 'selected' : ''}>[${m.letter}] ${m.label}${m.required ? ' *' : ''}</option>`
                )
            ].join('');
            theadCells += `
                <th class="xls-col-header ${mappedKey ? 'is-mapped' : ''}" data-col="${c}">
                    <div class="xls-hdr-top">
                        <span class="xls-hdr-letter">${letter}</span>
                        <span class="xls-hdr-name" title="${this._escapeHtml(headerName)}">${this._escapeHtml(headerName)}</span>
                    </div>
                    <div class="xls-hdr-mapping">
                        <select class="xls-map-select" data-col="${c}" title="Asignar campo de destino">${optionsHtml}</select>
                    </div>
                </th>`;
        }

        let tbodyRows = '';
        this.rawGrid.forEach((row, rIdx) => {
            let rowCells = `
                <td class="xls-row-num" title="Fila ${rIdx + 1}">
                    <span class="xls-rn-text">${rIdx + 1}</span>
                    <button class="btn-del-row" data-row="${rIdx}" title="Eliminar fila ${rIdx + 1}" aria-label="Eliminar fila">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </td>`;
            for (let c = 0; c < maxCols; c++) {
                const val = row[c] !== undefined ? String(row[c]) : '';
                const mappedKey = this.colMapping[c];
                rowCells += `
                    <td class="xls-cell ${mappedKey ? 'is-mapped-cell' : ''}" contenteditable="true" data-row="${rIdx}" data-col="${c}" spellcheck="false">${this._escapeHtml(val)}</td>`;
            }
            tbodyRows += `<tr data-row="${rIdx}">${rowCells}</tr>`;
        });

        zone.innerHTML = `
            <div class="xls-sheet-container">
                <div class="xls-toolbar">
                    <span class="xls-stat-badge">${this.rawGrid.length} filas</span>
                    <span class="xls-stat-badge">${maxCols} columnas</span>
                    <span class="xls-stat-mapped">${Object.keys(this.colMapping).length} de ${MAPPED_COLUMNS.length} mapeadas</span>
                    <button id="btnNubeAddRow" class="btn-ghost xls-tool-btn" title="Agregar fila al final">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        + Fila
                    </button>
                </div>
                <div class="xls-grid-scroll">
                    <table class="xls-table">
                        <thead><tr>${theadCells}</tr></thead>
                        <tbody>${tbodyRows}</tbody>
                    </table>
                </div>
            </div>`;

        this._setupGridEvents(zone);
        this._applyData();
        this._updateUIState(this.rawGrid.length);
    }

    _buildEmptyStateHtml() {
        if (!this.idProductora) {
            return `
            <div class="prog-paste-hint" id="nubePasteZonePrompt">
                <div class="prog-hub-card is-locked">
                    <h3 class="prog-hub-title">Seleccione una productora</h3>
                    <p class="prog-hub-subtitle">Para pegar la tabla o cargar un archivo, primero elija la productora en la barra superior.</p>
                </div>
            </div>`;
        }
        return `
            <div class="prog-paste-hint" id="nubePasteZonePrompt">
                <div class="prog-hub-card">
                    <h3 class="prog-hub-title">Importar Programación de Taller</h3>
                    <p class="prog-hub-subtitle">Copia la tabla desde tu correo o archivo y pégala aquí</p>
                    <div class="prog-hub-actions">
                        <button id="btnNubeTriggerPaste" class="btn-modal-primary prog-hub-paste-btn">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>
                            Pegar del portapapeles
                        </button>
                        <button id="btnNubeUploadEmpty" class="btn-ghost prog-hub-upload-btn" title="Cargar archivo (.xlsx, .xls o .csv)">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Cargar archivo
                        </button>
                    </div>
                </div>
            </div>`;
    }
    _setupGridEvents(zone) {
        if (!zone) return;

        // Selector de mapeo de columnas
        zone.querySelectorAll('.xls-map-select').forEach(select => {
            select.addEventListener('change', (e) => {
                const colIdx = parseInt(e.target.dataset.col, 10);
                const val = e.target.value;
                if (val) {
                    for (const [k, v] of Object.entries(this.colMapping)) {
                        if (v === val && parseInt(k, 10) !== colIdx) delete this.colMapping[k];
                    }
                    this.colMapping[colIdx] = val;
                } else {
                    delete this.colMapping[colIdx];
                }
                this._renderExcelGrid();
            });
        });

        // Edición en vivo de celdas
        zone.querySelectorAll('.xls-cell').forEach(cell => {
            cell.addEventListener('input', (e) => {
                const r = parseInt(e.target.dataset.row, 10);
                const c = parseInt(e.target.dataset.col, 10);
                if (this.rawGrid[r]) this.rawGrid[r][c] = e.target.innerText.trim();
            });
        });

        // Eliminar fila
        zone.querySelectorAll('.btn-del-row').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const r = parseInt(btn.dataset.row, 10);
                if (this.rawGrid[r]) { this.rawGrid.splice(r, 1); this._renderExcelGrid(); }
            });
        });

        // Agregar fila
        const btnAddRow = zone.querySelector('#btnNubeAddRow');
        if (btnAddRow) {
            btnAddRow.addEventListener('click', () => {
                const numCols = Math.max(this.rawHeaders.length, 1);
                this.rawGrid.push(new Array(numCols).fill(''));
                this._renderExcelGrid();
            });
        }

        zone.addEventListener('paste', (e) => {
            if (!this.idProductora) { e.preventDefault(); Toast.warning('Primero seleccione la productora.'); return; }
            if (e.target.classList && e.target.classList.contains('xls-cell')) return;
            e.preventDefault();
            this._handleIncomingPaste(e.clipboardData);
        });

        // Drag & drop de Excel
        zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
        zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
        zone.addEventListener('drop', (e) => {
            e.preventDefault();
            zone.classList.remove('drag-over');
            if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
                if (/\.(xlsx|xls)$/i.test(files[0].name)) this._handleExcelFile(files[0]);
                else Toast.error('Solo archivos .xlsx o .xls');
            } else if (e.dataTransfer.getData('text/html') || e.dataTransfer.getData('text/plain')) {
                this._handleIncomingPaste(e.dataTransfer);
            }
        });

        // Botones del estado vacío
        const btnTrigger = zone.querySelector('#btnNubeTriggerPaste');
        if (btnTrigger) {
            btnTrigger.addEventListener('click', async () => {
                if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
                try {
                    const items = await navigator.clipboard.read();
                    let parsed = null;
                    let sourceType = null;

                    for (const item of items) {
                        if (item.types.includes('text/html')) {
                            const html = await item.getType('text/html').then(b => b.text()).catch(() => '');
                            parsed = parseHTMLTable(html);
                            sourceType = 'html';
                            break;
                        } else if (item.types.includes('text/plain')) {
                            const text = await item.getType('text/plain').then(b => b.text()).catch(() => '');
                            const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                            parsed = parseTabularLines(lines);
                            sourceType = 'text';
                            break;
                        }
                    }

                    if (!parsed || !parsed.headers || !parsed.grid.length) {
                        const msg = 'No se detectaron datos válidos en el portapapeles.';
                        console.error('[NubeModule][PasteButton] ' + msg, { headers: parsed?.headers, grid: parsed?.grid });
                        Toast.error(msg);
                        return;
                    }

                    // ── TRAZA DE CONSOLA (solo portapapeles): 1. Datos crudos capturados ──
                    console.log('%c════ [NUBE · PORTAPAPELES · BOTÓN] 1. DATOS CAPTURADOS (crudos, antes de procesar) ════', 'font-weight:bold');
                    console.log('[NUBE] Filas capturadas:', parsed.grid.length);
                    console.log('[NUBE] Encabezados:', parsed.headers);
                    console.log('[NUBE] Mapeo automático de columnas:', parsed.mapping);
                    try { console.table(parsed.grid); } catch (_) { console.log(parsed.grid); }

                    const uploadType = detectUploadType(parsed.headers);
                    console.debug('[NubeModule][PasteButton] Tipo detectado:', uploadType, 'headers:', parsed.headers, 'filas:', parsed.grid.length);

                    if (uploadType === 'CONFECCION') {
                        const val = validateMasterHeaders(parsed.headers, 'CONFECCION');
                        if (!val.valid) {
                            console.error('[NubeModule][PasteButton] Headers inválidos Confección:', parsed.headers, val.error);
                            Toast.error(val.error, 4500);
                            return;
                        }
                        const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'CONFECCION', parseInt(this.idProductora));
                        if (!mapped.length) {
                            console.error('[NubeModule][PasteButton] Sin registros válidos de Confección.', { headers: parsed.headers, rows: parsed.grid.length, sampleRow: parsed.grid[0] });
                            Toast.error('No se encontraron registros válidos de Confección. Verifica que las columnas Numlote, Ref y Total tengan datos.');
                            return;
                        }
                        this._autoDetectAndSetProductora(mapped, 'CONFECCION');
                        this.confeccionData = this._reStampProductora(mapped);
                        this.dataMode = 'confeccion';
                        this.sourceName = 'Portapapeles';
                        this._renderMasterGrid(this.confeccionData, 'CONFECCION');
                        this._updateUIState(this.confeccionData.length);
                        Toast.success('Confección pegada: ' + this.confeccionData.length + ' registro(s).');
                        this._confirmarCarga();
                        return;
                    }

                    if (uploadType === 'PROCESOS') {
                        const val = validateMasterHeaders(parsed.headers, 'PROCESOS');
                        if (!val.valid) {
                            console.error('[NubeModule][PasteButton] Headers inválidos Procesos:', parsed.headers, val.error);
                            Toast.error(val.error, 4500);
                            return;
                        }
                        const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'PROCESOS', parseInt(this.idProductora));
                        if (!mapped.length) {
                            console.error('[NubeModule][PasteButton] Sin registros válidos de Procesos.', { headers: parsed.headers, rows: parsed.grid.length, sampleRow: parsed.grid[0] });
                            Toast.error('No se encontraron registros válidos de Procesos. Verifica que las columnas NumLote, Ref y Total tengan datos.');
                            return;
                        }
                        this._autoDetectAndSetProductora(mapped, 'PROCESOS');
                        this.procesosData = this._reStampProductora(mapped);
                        this.dataMode = 'procesos';
                        this.sourceName = 'Portapapeles';
                        this._renderMasterGrid(this.procesosData, 'PROCESOS');
                        this._updateUIState(this.procesosData.length);
                        Toast.success('Procesos pegados: ' + this.procesosData.length + ' registro(s).');
                        this._confirmarCarga();
                        return;
                    }

                    if (uploadType === 'EXTENSIONES') {
                        // bk2-pegado-extensiones: pegado DIRECTO y tolerante — sin
                        // bloqueo por posiciones A..L; el mapeo automático por nombre
                        // de encabezado y los selectores de la hoja hacen el resto.
                        const val = validateClipboardPositions(parsed.headers, parsed.grid);
                        if (!val.valid) {
                            console.warn('[NubeModule][PasteButton] Posiciones no estándar; se aplica mapeo automático:', val.error);
                        }
                        // ── OBLIGATORIOS (regla del negocio): G(6) NUMLOTE · H(7) REF ·
                        //    J(9) COLORES · K(10) TALLA · L(11) TOTAL UND. Todo lo demás
                        //    (incluido COLOR I(8)) se ignora.
                        const faltantes = ['numlote', 'ref', 'colores', 'talla', 'totalUnd']
                            .filter(k => !Object.values(parsed.mapping || {}).includes(k));
                        if (faltantes.length) {
                            const nombres = { numlote: 'Numlote (G)', ref: 'Ref (H)', colores: 'Colores (J)', talla: 'Talla (K)', totalUnd: 'Total Und (L)' };
                            console.error('[NubeModule][PasteButton] Faltan columnas obligatorias:', faltantes, { headers: parsed.headers, mapping: parsed.mapping });
                            Toast.error('Faltan columnas obligatorias: ' + faltantes.map(k => nombres[k]).join(', '), 5000);
                            return;
                        }
                        this.rawHeaders = parsed.headers; this.rawGrid = parsed.grid; this.colMapping = parsed.mapping;
                        this.dataMode = 'pegar'; this.sourceName = '';
                        this._renderExcelGrid();
                        this._updateUIState(this.rawGrid.length);
                        this._confirmarCarga();
                        // ── TRAZA DE CONSOLA (solo portapapeles): 2. JSON procesado ──
                        console.log('%c════ [NUBE · PORTAPAPELES · BOTÓN] 2. JSON PROCESADO (lo que se enviará a la tabla `extensiones` de Supabase) ════', 'font-weight:bold');
                        console.log('[NUBE] OPs agrupados:', this.jsonData.length, '· Total extensiones:', this.jsonData.reduce((a, r) => a + (r.extensiones ? r.extensiones.length : 0), 0));
                        console.log('[NUBE] jsonData (rows para Supabase):', this.jsonData);
                        try { console.table(this.jsonData.flatMap(r => (r.extensiones || []).map(e => ({ op: r.op, referencia: r.referencia, color: e.color, talla: e.talla, cantidad: e.cantidad })))); } catch (_) { }
                        Toast.success('Extensiones pegadas: ' + parsed.grid.length + ' fila(s).');
                        return;
                    }

                    console.error('[NubeModule][PasteButton] Formato no reconocido.', { headers: parsed.headers, type: uploadType, sourceType });
                    Toast.error('Formato de encabezados no reconocido. Debe ser: Extensiones, Confección o Procesos.');
                } catch (err) {
                    console.error('[NubeModule][PasteButton] Error al leer portapapeles:', err);
                    Toast.info('Presiona Ctrl + V directamente en el recuadro para pegar.');
                }
            });
        }
        const btnUpload = zone.querySelector('#btnNubeUploadEmpty');
        if (btnUpload) btnUpload.addEventListener('click', () => {
            if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
            this.$('nubeFileInput')?.click();
        });
    }

    _handleIncomingPaste(clipboardData) {
        try {
            if (!clipboardData) return;
            if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
            this.dataMode = 'pegar';
            this.sourceName = '';

            let parsed = null;
            const html = clipboardData.getData('text/html');
            if (html) {
                parsed = parseHTMLTable(html);
            }

            if (!parsed) {
                const text = clipboardData.getData('text/plain') || '';
                if (!text.trim()) return;
                const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                if (!lines.length) return;
                parsed = parseTabularLines(lines);
            }

            if (!parsed || !parsed.headers || !parsed.grid.length) {
                const msg = 'No se detectaron datos válidos en el portapapeles.';
                console.error('[NubeModule][Paste] ' + msg, { headers: parsed?.headers, grid: parsed?.grid });
                Toast.error(msg);
                return;
            }

            // ── TRAZA DE CONSOLA (solo portapapeles): 1. Datos crudos capturados ──
            console.log('%c════ [NUBE · PORTAPAPELES] 1. DATOS CAPTURADOS (crudos, antes de procesar) ════', 'font-weight:bold');
            console.log('[NUBE] Filas capturadas:', parsed.grid.length);
            console.log('[NUBE] Encabezados:', parsed.headers);
            console.log('[NUBE] Mapeo automático de columnas:', parsed.mapping);
            try { console.table(parsed.grid); } catch (_) { console.log(parsed.grid); }

            // Detectar tipo de datos pegados
            const uploadType = detectUploadType(parsed.headers);
            console.debug('[NubeModule][Paste] Tipo detectado:', uploadType, 'headers:', parsed.headers, 'filas:', parsed.grid.length);

            if (uploadType === 'CONFECCION') {
                const val = validateMasterHeaders(parsed.headers, 'CONFECCION');
                if (!val.valid) {
                    console.error('[NubeModule][Paste] Headers inválidos Confección:', parsed.headers, val.error);
                    Toast.error(val.error, 4500);
                    return;
                }
                const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'CONFECCION', parseInt(this.idProductora));
                if (!mapped.length) {
                    console.error('[NubeModule][Paste] Sin registros válidos de Confección.', { headers: parsed.headers, rows: parsed.grid.length, sampleRow: parsed.grid[0] });
                    Toast.error('No se encontraron registros válidos de Confección. Verifica que las columnas Numlote, Ref y Total tengan datos.');
                    return;
                }
                this._autoDetectAndSetProductora(mapped, 'CONFECCION');
                this.confeccionData = this._reStampProductora(mapped);
                this.dataMode = 'confeccion';
                this.sourceName = 'Portapapeles';
                this._renderMasterGrid(this.confeccionData, 'CONFECCION');
                this._updateUIState(this.confeccionData.length);
                Toast.success('Confección pegada: ' + this.confeccionData.length + ' registro(s).');
                this._confirmarCarga();
            } else if (uploadType === 'PROCESOS') {
                const val = validateMasterHeaders(parsed.headers, 'PROCESOS');
                if (!val.valid) {
                    console.error('[NubeModule][Paste] Headers inválidos Procesos:', parsed.headers, val.error);
                    Toast.error(val.error, 4500);
                    return;
                }
                const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'PROCESOS', parseInt(this.idProductora));
                if (!mapped.length) {
                    console.error('[NubeModule][Paste] Sin registros válidos de Procesos.', { headers: parsed.headers, rows: parsed.grid.length, sampleRow: parsed.grid[0] });
                    Toast.error('No se encontraron registros válidos de Procesos. Verifica que las columnas NumLote, Ref y Total tengan datos.');
                    return;
                }
                this._autoDetectAndSetProductora(mapped, 'PROCESOS');
                this.procesosData = this._reStampProductora(mapped);
                this.dataMode = 'procesos';
                this.sourceName = 'Portapapeles';
                this._renderMasterGrid(this.procesosData, 'PROCESOS');
                this._updateUIState(this.procesosData.length);
                Toast.success('Procesos pegados: ' + this.procesosData.length + ' registro(s).');
                this._confirmarCarga();
            } else if (uploadType === 'EXTENSIONES') {
                // bk2-pegado-extensiones: pegado DIRECTO y tolerante de extensiones.
                // No se bloquea por posiciones estrictas A..L: el mapeo inteligente
                // (autoDetectMapping por nombre de encabezado) y los selectores de la
                // hoja editable permiten corregir el mapeo manualmente.
                const val = validateClipboardPositions(parsed.headers, parsed.grid);
                if (!val.valid) {
                    console.warn('[NubeModule][Paste] Posiciones no estándar; se aplica mapeo automático:', val.error);
                }
                // ── OBLIGATORIOS (regla del negocio): G(6) NUMLOTE · H(7) REF ·
                //    J(9) COLORES · K(10) TALLA · L(11) TOTAL UND. Todo lo demás
                //    (incluido COLOR I(8)) se ignora.
                const faltantes = ['numlote', 'ref', 'colores', 'talla', 'totalUnd']
                    .filter(k => !Object.values(parsed.mapping || {}).includes(k));
                if (faltantes.length) {
                    const nombres = { numlote: 'Numlote (G)', ref: 'Ref (H)', colores: 'Colores (J)', talla: 'Talla (K)', totalUnd: 'Total Und (L)' };
                    console.error('[NubeModule][Paste] Faltan columnas obligatorias:', faltantes, { headers: parsed.headers, mapping: parsed.mapping });
                    Toast.error('Faltan columnas obligatorias: ' + faltantes.map(k => nombres[k]).join(', '), 5000);
                    return;
                }
                this.rawHeaders = parsed.headers;
                this.rawGrid = parsed.grid;
                this.colMapping = parsed.mapping;
                this.dataMode = 'pegar';
                this.sourceName = 'Portapapeles';
                this._renderExcelGrid();
                this._updateUIState(this.rawGrid.length);
                this._confirmarCarga();
                // ── TRAZA DE CONSOLA (solo portapapeles): 2. JSON procesado ──
                console.log('%c════ [NUBE · PORTAPAPELES] 2. JSON PROCESADO (lo que se enviará a la tabla `extensiones` de Supabase) ════', 'font-weight:bold');
                console.log('[NUBE] OPs agrupados:', this.jsonData.length, '· Total extensiones:', this.jsonData.reduce((a, r) => a + (r.extensiones ? r.extensiones.length : 0), 0));
                console.log('[NUBE] jsonData (rows para Supabase):', this.jsonData);
                try { console.table(this.jsonData.flatMap(r => (r.extensiones || []).map(e => ({ op: r.op, referencia: r.referencia, color: e.color, talla: e.talla, cantidad: e.cantidad })))); } catch (_) { }
                Toast.success('Extensiones pegadas: ' + parsed.grid.length + ' fila(s).');
                return;
            } else {
                console.error('[NubeModule][Paste] Formato no reconocido.', { headers: parsed.headers, type: uploadType });
                Toast.error('Formato de encabezados no reconocido. Debe ser: Extensiones, Confección o Procesos.');
            }
        } catch (err) {
            console.error('[NubeModule][Paste] Error inesperado:', err);
            Toast.error('Error al procesar el pegado: ' + (err && err.message ? err.message : 'desconocido'));
        }
    }
// ── 4. VISTAS DERIVADAS (LOTES + JSON) ─────────────────────────────────
    _applyData() {
        if (this.dataMode === 'excel') { this._refreshDerivedViews(); return; }
        this.jsonData = buildProgramacionJSON(this.rawHeaders, this.rawGrid, this.colMapping);
        if (this.jsonData.length) { this.dataMode = 'pegar'; this.sourceName = ''; }
        this._refreshDerivedViews();
    }

    _refreshDerivedViews() {
        // INTERFAZ LIMPIA: las vistas derivadas (lotes/JSON/búsqueda) están desactivadas.
        this._applyViewMode();
    }

    _renderLotes(groups) {
        // INTERFAZ LIMPIA: las tablas de lotes ya no se muestran en pantalla.
        return;
    }

    _highlightJSON(jsonText) {
        return jsonText.replace(
            /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?)/g,
            (match) => {
                let cls = 'json-num';
                let out = match;
                if (match.charAt(0) === '"') {
                    cls = /:$/.test(match) ? 'json-key' : 'json-str';
                    out = this._escapeHtml(match);
                } else if (match === 'true' || match === 'false') cls = 'json-bool';
                else if (match === 'null') cls = 'json-null';
                return '<span class="' + cls + '">' + out + '</span>';
            }
        );
    }

    _renderJSONView(filtered) {
        // INTERFAZ LIMPIA: la vista JSON ya no se muestra en pantalla.
        return;
    }

    _updateLotesStats(filtered) {
        // INTERFAZ LIMPIA: las estadísticas de lotes ya no se muestran en pantalla.
        return;
    }

// ── 4b. VENTANA DE CONFIRMACIÓN DE CARGA (cuántos registros va a subir) ──
    _confirmarCarga() {
        let total = 0;
        let tipo = 'registros';
        if (this.dataMode === 'confeccion') {
            total = this.confeccionData.length;
            tipo = 'registro(s) de Confección';
        } else if (this.dataMode === 'procesos') {
            total = this.procesosData.length;
            tipo = 'registro(s) de Procesos';
        } else {
            total = this.jsonData.reduce((a, r) => a + (r.extensiones ? r.extensiones.length : 0), 0);
            tipo = 'extensión(es)';
        }
        if (total <= 0) {
            Toast.warning('No se detectaron registros para subir.');
            return;
        }

        const prod = this.productoraNombre || this.idProductora || '—';
        let confirmado = false;

        Modal.open({
            title: 'Confirmar guardado',
            contentHtml: `
                <div class="nube-confirm-body" style="margin-top:4px;">
                    <p style="margin:0 0 10px;font-size:0.9rem;color:#334155;line-height:1.5;">
                        Se guardarán <strong style="font-size:1.05rem;">${total}</strong> ${tipo}
                        en la productora <strong>${this._escapeHtml(prod)}</strong>.
                    </p>
                    <p style="margin:0 0 16px;font-size:0.85rem;color:#64748b;">
                        Esta acción registrará los datos y no se podrá deshacer.
                    </p>
                    <div class="p-sheet-actions" style="display:flex;gap:10px;justify-content:flex-end;padding:10px 4px 12px;background:transparent;border:none;">
                        <button type="button" class="nube-btn" id="nube-confirm-cancel">Cancelar</button>
                        <button type="button" class="nube-btn nube-btn-primary" id="nube-confirm-ok">Guardar</button>
                    </div>
                </div>`,
            onOpen: (body) => {
                body.querySelector('#nube-confirm-cancel')?.addEventListener('click', () => {
                    confirmado = false;
                    Modal.close(); // onClose descarta los datos
                });
                body.querySelector('#nube-confirm-ok')?.addEventListener('click', () => {
                    confirmado = true;
                    Modal.close();
                    // Esperar la animación de cierre antes de ejecutar el guardado real.
                    setTimeout(async () => {
                        const ok = await this._submitAsentarModal();
                        // Si el guardado falló, los datos siguen en memoria:
                        // se reabre la confirmación para reintentar.
                        if (!ok) setTimeout(() => this._confirmarCarga(), 500);
                    }, 260);
                });
            },
            onClose: () => {
                // Si se cierra sin pulsar Guardar (X / fondo / Cancelar): descartar la carga.
                if (!confirmado) this._clearData();
            }
        });
    }
// ── 5. INGESTA DE ARCHIVOS (Excel / CSV) ───────────────────────────────
    _loadSheetJS() {
        return new Promise((resolve, reject) => {
            if (typeof window !== 'undefined' && window.XLSX) return resolve(window.XLSX);
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
            s.onload = () => (window.XLSX ? resolve(window.XLSX) : reject(new Error('XLSX no disponible')));
            s.onerror = () => reject(new Error('No se pudo cargar el lector de Excel (CDN).'));
            document.head.appendChild(s);
        });
    }

    async _handleExcelFile(file) {
        if (!file) return;
        if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
        if (/\.csv$/i.test(file.name)) { this._handleCsvFile(file); return; }
        if (!/\.(xlsx|xls)$/i.test(file.name)) { Toast.error('Solo archivos .xlsx, .xls o .csv'); return; }
        try {
            const XLSX = await this._loadSheetJS();
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(new Uint8Array(data), { type: 'array' });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const matrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });

            if (!matrix || matrix.length < 2) {
                Toast.error('El archivo Excel no contiene datos válidos.');
                return;
            }

            const headers = matrix[0] || [];

            // ── PRIORIDAD: Excel de Colección (extensiones) — comportamiento bk1 ──
            // El libro de colección trae encabezados en la fila 2 (matrix[1]):
            //   B Referencia · D OP · M Color · O→AS tallas. Se valida directo
            //   ANTES de la detección maestra para no desviar el archivo a
            //   CONFECCION/PROCESOS por una fila de título en matrix[0].
            const coleccionVal = validateExcelColeccionHeaders(matrix);
            if (coleccionVal.valid) {
                await this._processExtensionesMatrix(matrix, file.name);
                return;
            }

            const uploadType = detectUploadType(headers);

            if (uploadType === 'CONFECCION') {
                await this._processConfeccionMatrix(matrix, file.name);
            } else if (uploadType === 'PROCESOS') {
                await this._processProcesosMatrix(matrix, file.name);
            } else if (uploadType === 'EXTENSIONES') {
                await this._processExtensionesMatrix(matrix, file.name);
            } else {
                // Sin formato master reconocido: si el archivo parecía colección,
                // mostrar el error específico de colección (bk1) en vez del genérico.
                const looksColeccion = /coleccion|colección|programaci/i.test(String(matrix[0] && matrix[0].join(' ') || '') + ' ' + String(matrix[1] && matrix[1].join(' ') || ''));
                if (looksColeccion) Toast.error(coleccionVal.error, 5000);
                else Toast.error('Formato de encabezados no reconocido. Debe ser: Extensiones, Confección o Procesos.');
            }
        } catch (err) {
            console.error('Error al procesar el Excel:', err);
            Toast.error('Error al procesar el Excel: ' + err.message);
        }
    }

    async _processExtensionesMatrix(matrix, fileName) {
        const val = validateExcelColeccionHeaders(matrix);
        if (!val.valid) {
            Toast.error(val.error, 5000);
            return;
        }

        const parsed = buildColeccionJSON(matrix);
        if (!parsed.length) {
            Toast.error('El Excel no contiene lotes con curva válida (Ref B · OP D · Color M · Tallas O→AS).');
            return;
        }
        this.jsonData = parsed;
        this.dataMode = 'excel';
        this.sourceName = fileName;
        this.rawHeaders = []; this.rawGrid = []; this.colMapping = {};
        this._renderExcelGrid();
        this._refreshDerivedViews();
        Toast.success('Excel procesado: ' + this.jsonData.length + ' OP(s).');
        this._confirmarCarga();
    }

    async _processConfeccionMatrix(matrix, fileName) {
        const headers = matrix[0] || [];
        const grid = matrix.slice(1).filter(row => row.some(c => c !== ''));

        const val = validateMasterHeaders(headers, 'CONFECCION');
        if (!val.valid) {
            Toast.error(val.error, 5000);
            return;
        }

        const mapped = buildMasterJSON(headers, grid, 'CONFECCION', parseInt(this.idProductora));
        if (!mapped.length) {
            Toast.error('No se encontraron registros válidos de Confección.');
            return;
        }

        this._autoDetectAndSetProductora(mapped, 'CONFECCION');
        this.confeccionData = this._reStampProductora(mapped);
        this.dataMode = 'confeccion';
        this.sourceName = fileName;
        this._renderMasterGrid(this.confeccionData, 'CONFECCION');
        this._updateUIState(this.confeccionData.length);
        Toast.success('Confección cargada: ' + this.confeccionData.length + ' registro(s).');
        this._confirmarCarga();
    }

    async _processProcesosMatrix(matrix, fileName) {
        const headers = matrix[0] || [];
        const grid = matrix.slice(1).filter(row => row.some(c => c !== ''));

        const val = validateMasterHeaders(headers, 'PROCESOS');
        if (!val.valid) {
            Toast.error(val.error, 5000);
            return;
        }

        const mapped = buildMasterJSON(headers, grid, 'PROCESOS', parseInt(this.idProductora));
        if (!mapped.length) {
            Toast.error('No se encontraron registros válidos de Procesos.');
            return;
        }

        this._autoDetectAndSetProductora(mapped, 'PROCESOS');
        this.procesosData = this._reStampProductora(mapped);
        this.dataMode = 'procesos';
        this.sourceName = fileName;
        this._renderMasterGrid(this.procesosData, 'PROCESOS');
        this._updateUIState(this.procesosData.length);
        Toast.success('Procesos cargados: ' + this.procesosData.length + ' registro(s).');
        this._confirmarCarga();
    }

    _handleCsvFile(file) {
        if (!this.idProductora) { Toast.warning('Primero seleccione la productora.'); return; }
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const text = String(e.target.result || '');
                const lines = text.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim() !== '');
                if (!lines.length) { Toast.error('El archivo CSV está vacío.'); return; }

                const parsed = parseTabularLines(lines);
                if (!parsed || !parsed.grid.length) {
                    Toast.error('El CSV no contiene datos válidos.');
                    return;
                }

                // ── GENERAL_TDM: CSV legacy de Confección (migracion upload.js) ──
                // Headers: OP;InvPlanta;NombrePlanta;FSalidaConf;FEntregaConf;Proceso;
                //          Descripcion;Cuento;Genero;OS;TS;Costo;Ref;Tipo Tejido;pvp
                if (isGeneralTdmHeaders(parsed.headers)) {
                    const mapped = buildGeneralTdmJSON(parsed.headers, parsed.grid, parseInt(this.idProductora));
                    if (!mapped.length) {
                        Toast.error('El CSV GENERAL_TDM no contiene filas válidas (se requiere OP numérica).');
                        return;
                    }
                    // Misma regla que el pegado: si el CUENTO mayoritario de los datos
                    // pertenece a una productora (UNIVERSO / ÁNGELES / HACEMOS MODA),
                    // ésta se auto-detecta y se re-stampa en las filas.
                    this._autoDetectAndSetProductora(mapped, 'CONFECCION');
                    this.confeccionData = this._reStampProductora(mapped);
                    this.dataMode = 'confeccion';
                    this.sourceName = file.name;
                    this._renderMasterGrid(this.confeccionData, 'CONFECCION');
                    this._updateUIState(this.confeccionData.length);
                    Toast.success('CSV Confección (GENERAL_TDM) procesado: ' + this.confeccionData.length + ' registro(s).');
                    this._confirmarCarga();
                    return;
                }

                const uploadType = detectUploadType(parsed.headers);

                if (uploadType === 'CONFECCION') {
                    const val = validateMasterHeaders(parsed.headers, 'CONFECCION');
                    if (!val.valid) {
                        Toast.error(val.error, 4500);
                        return;
                    }
                    const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'CONFECCION', parseInt(this.idProductora));
                    if (!mapped.length) {
                        Toast.error('No se encontraron registros válidos de Confección.');
                        return;
                    }
                    this._autoDetectAndSetProductora(mapped, 'CONFECCION');
                    this.confeccionData = this._reStampProductora(mapped);
                    this.dataMode = 'confeccion';
                    this.sourceName = file.name;
                    this._renderMasterGrid(this.confeccionData, 'CONFECCION');
                    this._updateUIState(this.confeccionData.length);
                    Toast.success('CSV Confección procesado: ' + this.confeccionData.length + ' registro(s).');
                    this._confirmarCarga();
                } else if (uploadType === 'PROCESOS') {
                    const val = validateMasterHeaders(parsed.headers, 'PROCESOS');
                    if (!val.valid) {
                        Toast.error(val.error, 4500);
                        return;
                    }
                    const mapped = buildMasterJSON(parsed.headers, parsed.grid, 'PROCESOS', parseInt(this.idProductora));
                    if (!mapped.length) {
                        Toast.error('No se encontraron registros válidos de Procesos.');
                        return;
                    }
                    this._autoDetectAndSetProductora(mapped, 'PROCESOS');
                    this.procesosData = this._reStampProductora(mapped);
                    this.dataMode = 'procesos';
                    this.sourceName = file.name;
                    this._renderMasterGrid(this.procesosData, 'PROCESOS');
                    this._updateUIState(this.procesosData.length);
                    Toast.success('CSV Procesos procesado: ' + this.procesosData.length + ' registro(s).');
                    this._confirmarCarga();
                } else if (uploadType === 'EXTENSIONES') {
                    const val = validateClipboardPositions(parsed.headers, parsed.grid);
                    if (!val.valid) {
                        Toast.error(val.error, 5000);
                        return;
                    }
                    this.rawHeaders = parsed.headers; this.rawGrid = parsed.grid; this.colMapping = parsed.mapping;
                    this.dataMode = 'csv';
                    this.sourceName = file.name;
                    this._renderExcelGrid();
                    this._updateUIState(this.rawGrid.length);
                    this._refreshDerivedViews();
                    Toast.success('CSV Extensiones procesado.');
                    this._confirmarCarga();
                } else {
                    Toast.error('Formato de encabezados no reconocido. Debe ser: Extensiones, Confección o Procesos.');
                }
            } catch (err) {
                console.error('Error al procesar el CSV:', err);
                Toast.error('Error al procesar el CSV: ' + err.message);
            }
        };
        reader.onerror = () => Toast.error('Error al leer el archivo.');
        reader.readAsText(file);
    }

    _renderMasterGrid(data, type) {
        const zone = this.$('nubeExcelZone');
        if (!zone) return;

        // INTERFAZ LIMPIA: jamás se pinta la tabla de datos cargados (Confección/Procesos).
        zone.innerHTML = this._buildEmptyStateHtml();
        this._setupGridEvents(zone);
        this._applyViewMode();
    }

    async _submitAsentarModal() {
        if (!this.idProductora) {
            Toast.warning('Primero seleccione la productora.');
            return false;
        }

        let payload;
        let syncUseCase;

        if (this.dataMode === 'confeccion' && this.confeccionData.length) {
            // ── Doble guardia: re-validar productora por CUENTO antes de asentar ──
            this._autoDetectAndSetProductora(this.confeccionData, 'CONFECCION');
            this.confeccionData = this._reStampProductora(this.confeccionData);
            payload = {
                rows: this._deduplicateMasterRows(this.confeccionData),
                idProductora: this.idProductora,
                productoraNombre: this.productoraNombre,
                usuarioNombre: this._userNombre()
            };
            syncUseCase = this.syncConfeccionUseCase;
        } else if (this.dataMode === 'procesos' && this.procesosData.length) {
            // ── Doble guardia: re-validar productora por CUENTO antes de asentar ──
            this._autoDetectAndSetProductora(this.procesosData, 'PROCESOS');
            this.procesosData = this._reStampProductora(this.procesosData);
            payload = {
                rows: this._deduplicateMasterRows(this.procesosData),
                idProductora: this.idProductora,
                productoraNombre: this.productoraNombre,
                usuarioNombre: this._userNombre()
            };
            syncUseCase = this.syncProcesosUseCase;
        } else if (this.jsonData.length) {
            // ── TRAZA DE CONSOLA (solo portapapeles): 3. PAYLOAD ANTES DE ENVIAR A SUPABASE ──
            if (this.dataMode === 'pegar') {
                const _tracePayload = {
                    rows: this.jsonData,
                    idProductora: this.idProductora,
                    productora: this.productoraNombre,
                    usuarioEmail: this._userEmail()
                };
                console.log('%c════ [NUBE · PORTAPAPELES] 3. PAYLOAD A SUPABASE (se envía justo después de esta traza) ════', 'font-weight:bold');
                console.log('[NUBE] Destino: Edge Function /nube → tabla `extensiones` (guardarProgramacion)');
                console.log('[NUBE] Productora:', this.idProductora, '—', this.productoraNombre);
                console.log('[NUBE] OPs:', this.jsonData.length, '· Total extensiones:', this.jsonData.reduce((a, r) => a + (r.extensiones ? r.extensiones.length : 0), 0));
                console.log('[NUBE] Payload completo:', _tracePayload);
                try { console.log('[NUBE] Payload JSON:\n' + JSON.stringify(_tracePayload, null, 2)); } catch (_) { }
                try { console.table(this.jsonData.flatMap(r => (r.extensiones || []).map(e => ({ op: r.op, referencia: r.referencia, color: e.color, talla: e.talla, cantidad: e.cantidad })))); } catch (_) { }
            }
            payload = {
                rows: this.jsonData,
                idProductora: this.idProductora,
                productora: this.productoraNombre,
                usuarioEmail: this._userEmail(),
                // Los uploads se registran con el NOMBRE real del usuario (no el correo).
                usuarioNombre: this._userNombre()
            };
            syncUseCase = this.guardarProgramacionUseCase;
        } else {
            Toast.warning('No hay datos para guardar.');
            return false;
        }

        try {
            const result = await syncUseCase.execute(payload);
            if (this.dataMode === 'pegar') {
                // ── TRAZA DE CONSOLA (solo portapapeles): 4. Respuesta de Supabase ──
                console.log('%c════ [NUBE · PORTAPAPELES] 4. RESPUESTA DE SUPABASE ════', 'font-weight:bold');
                console.log('[NUBE] Resultado:', result);
            }
            if (result.success) {
                Toast.success(result.message || 'Datos guardados correctamente.');
                await this._cargarResumen();
                this._clearData();
                return true;
            } else {
                Toast.error(result.message || 'Error al guardar datos.');
                return false;
            }
        } catch (err) {
            console.error('Error al guardar:', err);
            Toast.error('Error al guardar: ' + err.message);
            return false;
        }
    }

    /**
     * Detecta la productora correcta desde la columna CUENTO de los registros
     * y actualiza this.idProductora / this.productoraNombre si corresponde.
     * Solo cambia automáticamente para ADMIN/MODERATOR. Para otros roles,
     * solo emite una advertencia si hay discrepancia.
     *
     * @param {Array}  rows - Filas mapeadas con campo cuento
     * @param {string} tipo - 'CONFECCION' o 'PROCESOS'
     * @returns {boolean} true si se realizó un cambio de productora
     */
    _autoDetectAndSetProductora(rows, tipo) {
        const detected = detectProductoraDesdeCuento(rows, this.productoras);
        if (!detected) return false;

        const yaCoincide = detected.idProductora === String(this.idProductora);
        if (yaCoincide) return false;

        const role = String(this._userRole()).toUpperCase();
        const isAdmin = role === 'ADMIN' || role === 'MODERATOR' || role === 'SUPERADMIN';
        const tipo_label = tipo === 'CONFECCION' ? 'Confección' : 'Procesos';

        if (isAdmin) {
            // Cambiar productora automáticamente
            const anterior = this.productoraNombre || this.idProductora || '(sin seleccionar)';
            this.idProductora = detected.idProductora;
            this.productoraNombre = detected.productoraNombre;
            // Header: nombre CORTO del catálogo para la productora detectada.
            this.productoraNombreCorto = this._nombreCortoDeCatalogo(detected.idProductora)
                || nombreProductoraLegible(detected.productoraNombre);

            // Actualizar el <select> de productoras
            const sel = this.$('nubeProveedor');
            if (sel) sel.value = this.idProductora;
            this._syncProductoraUI();

            console.info(
                `[NubeModule][AutoDetect][${tipo_label}] Productora cambiada: "${anterior}" → "${detected.productoraNombre}" (CUENTO mayoritario en datos)`
            );
            Toast.info(
                `Productora detectada automáticamente por CUENTO: ${detected.productoraNombre}`,
                4000
            );
            return true;
        } else {
            // Solo advertir — no cambiar productora fija del usuario
            console.warn(
                `[NubeModule][AutoDetect][${tipo_label}] Discrepancia: productora seleccionada "${this.productoraNombre}" vs detectada por CUENTO "${detected.productoraNombre}"`
            );
            Toast.warning(
                `⚠️ Los datos de ${tipo_label} parecen pertenecer a "${detected.productoraNombre}" (detectado por CUENTO), pero está seleccionada "${this.productoraNombre || 'otra'}". Verifique antes de asentar.`,
                6000
            );
            return false;
        }
    }

    /**
     * Re-stampa id_productora y productora en cada fila usando los valores
     * actuales de this.idProductora / this.productoraNombre.
     * Se usa tras _autoDetectAndSetProductora() para que los rows queden
     * consistentes con la productora que realmente se va a guardar.
     *
     * @param {Array} rows
     * @returns {Array} copia de rows con id_productora y productora actualizados
     */
    _reStampProductora(rows) {
        if (!rows || !rows.length) return rows;
        const idProd = this.idProductora;
        const nombreProd = this.productoraNombre;
        return rows.map(r => ({
            ...r,
            id_productora: idProd,
            productora: nombreProd
        }));
    }

    _deduplicateMasterRows(rows) {
        const seen = new Set();
        const result = [];
        for (const r of rows) {
            const key = `${r.id_master}|${r.productora}|${r.proceso}`;
            if (!seen.has(key)) {
                seen.add(key);
                result.push(r);
            }
        }
        return result;
    }

    _clearData() {
        this.jsonData = [];
        this.confeccionData = [];
        this.procesosData = [];
        this.rawHeaders = [];
        this.rawGrid = [];
        this.colMapping = {};
        this.dataMode = '';
        this.sourceName = '';
        this.viewMode = 'lotes';
        this._cargaConfirmada = false;
        const filterInput = this.$('nubeFilterOp');
        if (filterInput) filterInput.value = '';
        this._renderExcelGrid();
        this._refreshDerivedViews();
        Toast.success('Todos los datos fueron limpiados.');
    }
    _downloadCSV() {
        if (!this.jsonData.length) return;
        const lines = ['REFERENCIA;OP;COLOR;TALLA;CANTIDAD'];
        this.jsonData.forEach(g => {
            g.extensiones.forEach(e => {
                lines.push(`"${String(g.referencia).replace(/"/g, '""')}";${g.op};"${String(e.color).replace(/"/g, '""')}";"${String(e.talla).replace(/"/g, '""')}";${e.cantidad}`);
            });
        });
        const csvContent = '\uFEFF' + lines.join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `programacion_taller_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    _copyJSON() {
        if (!this.jsonData.length) return;
        navigator.clipboard.writeText(JSON.stringify(this.jsonData, null, '\t')).then(() => {
            const btn = this.$('btnNubeCopyJSON');
            if (btn) {
                const prev = btn.innerHTML;
                btn.innerHTML = 'Copiado';
                setTimeout(() => { btn.innerHTML = prev; }, 2000);
            }
        });
    }

    _isToday(iso) {
        if (!iso) return false;
        try {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return false;
            const now = new Date();
            return d.getFullYear() === now.getFullYear() &&
                   d.getMonth() === now.getMonth() &&
                   d.getDate() === now.getDate();
        } catch (_) {
            return false;
        }
    }

    _fmtFecha(iso) {
        if (!iso) return '—';
        try {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return String(iso);
            const fecha = d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const hora = d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
            return `${fecha} ${hora}`;
        } catch (_) {
            return String(iso);
        }
    }

    _normProcesoClave(p) {
        // Normaliza el valor de proceso para clasificar Confección/Procesos
        // (mayúsculas, espacios y tildes → 'CONFECCION').
        return String(p || '').toUpperCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    async _cargarResumen({ force = false } = {}) {
        // Resumen con FILTRO POR PRODUCTORA (regla del HUB):
        //  · Entrada desde el HUB → SOLO los datos de ESA productora.
        //  · Sin productora en la vista y USER-P → su productora asignada.
        //  · Sin productora y rol superior → todas (montaje directo del módulo).
        const pid = String(this.idProductora || '').trim();
        const filtroProductora = pid
            || (this._isUserP() ? String(this._userProductoraId() ?? '').trim() : '');

        try {
            const data = await this.resumenProgramacionUseCase.execute({
                idProductora: filtroProductora || null,
                limitRows: 5000,
                // force → la Edge Function responde FRESCA (sin caché HTTP/CDN).
                // Se usa al ENTRAR por una productora y al cambiar de productora.
                force
            });

            // Nombre canónico que devuelve la Edge Function para la productora
            // consultada: mantiene header y label al día aunque el catálogo en
            // memoria del cliente venga desactualizado.
            const canonica = (data && typeof data.productora === 'object') ? data.productora : null;
            if (canonica && (canonica.productora || canonica.nombre_corto) && this._view === 'PRODUCTORA') {
                this.productoraNombre = nombreProductoraLegible(canonica.productora || canonica.nombre_corto);
                this.productoraNombreCorto = this._nombreCortoDe(canonica);
                this._syncProductoraUI();
            }

            if (data && Array.isArray(data.extensiones)) {
                let ext = data.extensiones;
                let conf = Array.isArray(data.confeccion) ? data.confeccion : [];
                let proc = Array.isArray(data.procesos) ? data.procesos : [];

                // Si un RPC de resumen específico no trajo datos, reconstruir
                // desde las filas AQUÍ MISMO (se mantiene una sola llamada),
                // clasificando Confección/Procesos con proceso normalizado.
                const rows = (data && data.rows && typeof data.rows === 'object') ? data.rows : {};
                const confRows = Array.isArray(rows.confeccion) ? rows.confeccion : [];
                const procRows = Array.isArray(rows.procesos) ? rows.procesos : [];
                if (!conf.length && confRows.length) {
                    conf = this._buildResumenFromMasterRows(
                        confRows.filter(r => this._normProcesoClave(r.proceso) === 'CONFECCION')
                    );
                }
                if (!proc.length && procRows.length) {
                    proc = this._buildResumenFromMasterRows(
                        procRows.filter(r => this._normProcesoClave(r.proceso) !== 'CONFECCION')
                    );
                }

                this._renderResumenSection('Extensiones', ext, 'nubeResumenTbodyExtensiones', 'nubeResumenEmptyExtensiones', 'badge-count-extensiones');
                this._renderResumenSection('Confección', conf, 'nubeResumenTbodyConfeccion', 'nubeResumenEmptyConfeccion', 'badge-count-confeccion');
                this._renderResumenSection('Procesos', proc, 'nubeResumenTbodyProcesos', 'nubeResumenEmptyProcesos', 'badge-count-procesos');
                return;
            }

            // Formato antiguo { resumen, ultima } (Edge Function sin RESUMEN_COMPLETO)
            this._renderResumen(data);
        } catch (err) {
            console.error('[NubeModule][Resumen] Error al cargar el resumen:', err?.message || err);
            Toast.error('Error al cargar el resumen: ' + (err?.message || err));
        }
    }

    _buildResumenFromMasterRows(rows) {
        if (!rows || !rows.length) return [];
        const grupos = new Map();
        for (const r of rows) {
            // Agrupar por id_productora (el nombre se usa solo como etiqueta):
            // así el filtro por productora de la vista (`filtrarResumenPorProductora`)
            // sigue funcionando y dos grafías del mismo nombre no se separan.
            const key = String(r.id_productora || r.productora || '—');
            if (!grupos.has(key)) {
                grupos.set(key, {
                    productora: r.productora || r.id_productora || '—',
                    id_productora: String(r.id_productora ?? ''),
                    registros: 0,
                    ultima_modificacion: r.updated_at || r.ultima_modificacion || '',
                    usuario: r.usuario || '—'
                });
            }
            const g = grupos.get(key);
            g.registros++;
            const current = r.updated_at || r.ultima_modificacion || '';
            if (current > g.ultima_modificacion) {
                g.ultima_modificacion = current;
                g.usuario = r.usuario || '—';
            }
        }
        return Array.from(grupos.values()).sort((a, b) => String(b.ultima_modificacion || '').localeCompare(String(a.ultima_modificacion || '')));
    }

    _renderResumen(data) {
        // 1. Extensiones
        const resumenExt = (data && Array.isArray(data.resumen)) ? data.resumen : ((data && Array.isArray(data.extensiones)) ? data.extensiones : []);
        this._renderResumenSection('Extensiones', resumenExt, 'nubeResumenTbodyExtensiones', 'nubeResumenEmptyExtensiones', 'badge-count-extensiones');

        // 2. Confección y 3. Procesos se cargan por separado en _cargarResumen
    }

    _rowsDeMiProductora(rows) {
        // Filas del editor (confección/procesos) limitadas a la productora
        // seleccionada. Necesario ahora que el resumen trae TODAS las productoras.
        if (!Array.isArray(rows)) return [];
        if (!this.idProductora) return rows;
        return rows.filter(r => String(r.id_productora ?? r.id_prod ?? '') === String(this.idProductora));
    }

    _resumenVisiblePorRol(list) {
        // Agrupación de tarjetas por productora según la ENTRADA y el ROL:
        //  · Entrada desde el HUB (idProductora fijo): SOLO la productora elegida,
        //    nunca las demás (esas quedan fuera del alcance de la vista).
        //  · USER-P: SOLO la tarjeta de su productora (en ceros si aún no tiene
        //    registros), nunca las demás.
        //  · Usuarios superiores y sin productora en vista: TODAS las productoras,
        //    agrupadas y ordenadas por la modificación más reciente.
        const rows = Array.isArray(list) ? list : [];
        const porReciente = (arr) => arr.slice().sort((a, b) =>
            String(b.ultima_modificacion || '').localeCompare(String(a.ultima_modificacion || '')));

        if (!this._isUserP()) {
            // Filtro duro por la productora por la que se entró.
            if (String(this.idProductora || '').trim()) {
                return porReciente(filtrarResumenPorProductora(rows, this.idProductora));
            }
            return porReciente(rows);
        }

        const uid = String(this._userProductoraId() ?? '').trim();
        const uname = String(this._userProductoraName() || '').toUpperCase().trim();
        const mine = rows.filter(r => {
            const rid = String(r.id_productora ?? '').trim();
            const rname = String(r.productora || '').toUpperCase().trim();
            return (uid && rid === uid) || (!!uname && rname === uname);
        });
        if (mine.length) return porReciente(mine);

        // Su productora aún sin registros → tarjeta propia en ceros.
        if (uid || uname) {
            return [{
                id_productora: uid || uname,
                productora: uname || uid,
                registros: 0,
                ultima_modificacion: '',
                usuario: '—'
            }];
        }
        return [];
    }

    _renderResumenSection(type, list, tbodyId, emptyId, badgeId) {
        const tbody = this.$(tbodyId);
        const empty = this.$(emptyId);
        const badge = this.$(badgeId);

        // Tarjetas por productora según rol (_resumenVisiblePorRol filtra para USER-P).
        list = this._resumenVisiblePorRol(list);

        if (badge) badge.textContent = list ? list.length : 0;

        if (!list || !list.length) {
            if (tbody) tbody.innerHTML = '';
            if (empty) empty.classList.remove('hidden');
            return;
        }
        if (empty) empty.classList.add('hidden');
        if (tbody) {
            tbody.innerHTML = list.map(r => {
                const name = nombreProductoraLegible(r.productora || r.id_productora || '—');
                const esHoy = this._isToday(r.ultima_modificacion);
                const checkHtml = esHoy
                    ? `<span class="nube-resumen-check-today" title="Actualizado hoy (${this._fmtFecha(r.ultima_modificacion)})" aria-label="Actualizado hoy">
                        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                       </span>`
                    : '';
                return '<tr>' +
                    '<td>' +
                        '<div class="nube-resumen-prod">' +
                            '<span>' + this._escapeHtml(name) + '</span>' +
                            checkHtml +
                        '</div>' +
                        '<div class="nube-resumen-user">' + this._escapeHtml(r.usuario || '—') + '</div>' +
                        '<div class="nube-resumen-fecha">' + this._fmtFecha(r.ultima_modificacion) + '</div>' +
                        '<div class="nube-resumen-regs"><strong>' + (Number(r.registros) || 0) + '</strong> registros</div>' +
                    '</td>' +
                    '</tr>';
            }).join('');
        }
    }

}
