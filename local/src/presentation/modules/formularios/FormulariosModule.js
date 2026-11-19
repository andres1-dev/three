import { Store } from '../../state/Store.js';
import { Toast } from '../../components/Toast.js';
import { AccessConfig } from '../../../core/domain/constants/AccessConfig.js';
import { NovedadesSubForm } from './forms/NovedadesSubForm.js';
import { GetCalidadHistorialUseCase } from '../../../core/usecases/formularios/GetCalidadHistorialUseCase.js';
import { CalidadSubForm } from './forms/CalidadSubForm.js';
import { AprobacionesSubForm } from './forms/AprobacionesSubForm.js';
import { PageHeader } from '../../components/PageHeader.js';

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
 * Definición de Formularios con los mismos íconos Streamline y estilo de Apps.
 */
const FORMULARIOS_DEFINITIONS = [
    { id: 'novedades', label: 'Novedades', icon: 'task-list-edit-flat',    palette: 'Naranja' },
    { id: 'calidad',   label: 'Calidad',   icon: 'heart-rate-pulse-graph-flat', palette: 'Azul' },
    { id: 'aprobaciones', label: 'Aprobaciones', icon: 'like-1-flat',       palette: 'Rojo' }
];

const API = 'https://api.iconify.design';
const svgCache = new Map();

async function fetchSVG(prefix, iconName) {
    const key = `${prefix}:${iconName}`;
    if (svgCache.has(key)) return svgCache.get(key);
    const url = `${API}/${prefix}/${encodeURIComponent(iconName)}.svg`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('SVG no encontrado');
    const svg = await res.text();
    svgCache.set(key, svg);
    return svg;
}

function extractColors(svg) {
    const found = new Set();
    (svg.match(/#[0-9a-fA-F]{3,8}/g) || []).forEach(c => {
        if (c.length === 4 || c.length === 7) found.add(c.toUpperCase());
    });
    return [...found];
}

function lum(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    return parseInt(hex.slice(0, 2), 16) * 0.299
         + parseInt(hex.slice(2, 4), 16) * 0.587
         + parseInt(hex.slice(4, 6), 16) * 0.114;
}

function recolor(svg, palette) {
    const colors = extractColors(svg);
    if (!colors.length) return svg;
    if (colors.length === 1) return svg.replaceAll(colors[0], palette.light);
    const sorted  = [...colors].sort((a, b) => lum(a) - lum(b));
    const darkRef = sorted[0];
    let result    = svg;
    colors.forEach(color => {
        const rep = color === darkRef ? palette.dark : palette.light;
        result = result.replace(new RegExp(color, 'gi'), rep);
    });
    return result;
}

function monoColor(svg, palette) {
    return svg
        .replace(/stroke="(?!none)[^"]*"/g, `stroke="${palette.dark}"`)
        .replace(/fill="(?!none)[^"]*"/g,   `fill="${palette.light}"`);
}

function toElement(svgText, size = '100%') {
    const parser = new DOMParser();
    const el = parser.parseFromString(svgText, 'image/svg+xml').documentElement;
    el.setAttribute('width',  size);
    el.setAttribute('height', size);
    el.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    el.style.display = 'block';
    return el;
}

export class FormulariosModule {
    /**
     * @param {Object} deps
     * @param {Object} deps.router
     * @param {Object} deps.getLotesUseCase
     * @param {Object} deps.submitNovedadUseCase
     * @param {Object} deps.submitCalidadUseCase
     * @param {Object} deps.submitAprobacionUseCase
     * @param {Object} deps.dataService
     */
    constructor({
        router,
        getLotesUseCase,
        submitNovedadUseCase,
        submitCalidadUseCase,
        submitAprobacionUseCase = null,
        dataService
    }) {
        this.router = router;
        this.getLotesUseCase = getLotesUseCase;
        this.submitNovedadUseCase = submitNovedadUseCase;
        this.submitCalidadUseCase = submitCalidadUseCase;
        this.submitAprobacionUseCase = submitAprobacionUseCase;
        this.dataService = dataService;
        this.getCalidadHistorialUseCase = new GetCalidadHistorialUseCase(dataService);

        this.container = null;
        this.currentView = 'HUB';
        this.activeLote = null;
        this.productoras = this._obtenerProductorasCache();
        this.selectedProductora = '';
        this.lotes = [];
        this.currentSubFormInstance = null;
    }

    _obtenerProductorasCache() {
        try {
            const c1 = localStorage.getItem('cache_productoras_catalogo');
            if (c1) {
                const parsed = JSON.parse(c1);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
            const c2 = localStorage.getItem('busint_productoras_cache');
            if (c2) {
                const parsed = JSON.parse(c2);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (_) {}
        return [];
    }

    async mount(viewport) {
        this.container = document.createElement('div');
        this.container.className = 'mod-formularios';

        viewport.innerHTML = '';
        viewport.appendChild(this.container);

        if (!this.productoras || !this.productoras.length) {
            this.productoras = this._obtenerProductorasCache();
        }

        // Cargar Productoras y Lotes en segundo plano
        this._cargarProductorasYLotes();

        // Mostrar pantalla de menú con iconos idénticos a Apps
        this._renderHubView();
    }

    async _cargarProductorasYLotes() {
        try {
            const { currentUser } = Store.getState();
            const [productoras, lotes] = await Promise.all([
                this.getLotesUseCase.getProductoras().catch(() => []),
                this.getLotesUseCase.execute({
                    planta: currentUser?.planta || '',
                    productora: this.selectedProductora,
                    rol: currentUser?.rol || ''
                }).catch(() => [])
            ]);

            if (Array.isArray(productoras) && productoras.length > 0) {
                this.productoras = productoras;
                try {
                    localStorage.setItem('cache_productoras_catalogo', JSON.stringify(productoras));
                } catch (_) {}
            }
            this.lotes = lotes || [];

            if (this.currentSubFormInstance) {
                if (this.currentSubFormInstance.setProductoras) {
                    this.currentSubFormInstance.setProductoras(this.productoras);
                }
                if (this.currentSubFormInstance.setLotes) {
                    this.currentSubFormInstance.setLotes(this.lotes);
                }
            }
        } catch (err) {
            console.warn('[FormulariosModule] Error precargando productoras y lotes:', err);
        }
    }

    _renderHubView() {
        this.currentView = 'HUB';
        this.currentSubFormInstance = null;

        // Resetear scroll al regresar al Hub
        if (this.container?.parentElement) this.container.parentElement.scrollTop = 0;

        const cardsHtml = FORMULARIOS_DEFINITIONS.map(app => `
            <div class="app-card" data-module="${app.id}" data-icon="${app.icon}" data-palette="${app.palette}">
                <div class="icon-card-box"></div>
                <span class="app-label">${app.label}</span>
            </div>
        `).join('');

        this.container.innerHTML = `
            ${PageHeader.html({ title: 'Formularios', back: { id: 'btn-back-apps', label: 'Volver a Apps' } })}

            <div id="view-formularios-hub" class="view active">
                <div class="apps-grid">
                    ${cardsHtml}
                </div>
            </div>
        `;

        // Renderizar y recolorizar íconos vectoriales
        this._renderAllIcons();

        this.container.querySelector('#btn-back-apps')?.addEventListener('click', () => {
            this.router.navigate('apps');
        });

        this.container.querySelectorAll('.app-card').forEach(card => {
            card.addEventListener('click', () => {
                const formId = card.dataset.module;
                this._openForm(formId);
            });
        });
    }

    async _renderAllIcons() {
        if (!this.container) return;
        const cards = this.container.querySelectorAll('.app-card[data-module]');
        await Promise.all([...cards].map(card => this._renderCardIcon(card)));
    }

    async _renderCardIcon(card) {
        const box = card.querySelector('.icon-card-box');
        if (!box) return;

        const iconName    = card.dataset.icon;
        const paletteName = card.dataset.palette || 'Azul';
        const prefix      = 'streamline-plump-color';

        if (!iconName) return;
        const palette = PALETTES[paletteName] || PALETTES['Azul'];

        try {
            const raw = await fetchSVG(prefix, iconName);
            const colored = prefix === 'streamline'
                ? monoColor(raw, palette)
                : recolor(raw, palette);
            const el = toElement(colored, '100%');
            box.innerHTML = '';
            box.appendChild(el);
        } catch (_) {
            box.innerHTML = `
                <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5">
                    <rect x="3" y="3" width="18" height="18" rx="3"/>
                </svg>
            `;
        }
    }

    _openForm(formId) {
        // Limpiar cualquier modal huérfano de una instancia anterior (mismo ID duplicado en DOM)
        document.querySelectorAll('#cal-modal-novedad-dialog, #cal-modal-config-dialog').forEach(el => el.remove());
        if (this.currentSubFormInstance?.unmount) {
            try { this.currentSubFormInstance.unmount(); } catch (_) { /* noop */ }
        }
        this.currentSubFormInstance = null;
        this.currentView = formId;
        this.container.innerHTML = `<div id="subform-viewport" class="f-subform-viewport"></div>`;
        const subViewport = this.container.querySelector('#subform-viewport');
        const { currentUser } = Store.getState();

        const onBackToHub = () => this._renderHubView();

        /**
         * Tras guardar un formulario que genera tarjeta en Mis Reportes:
         * navega a Archivo → Mis Reportes y resalta la tarjeta creada.
         * Si el rol no tiene acceso a Archivo, se queda en el hub.
         */
        const onGuardadoIrAMisReportes = async (res) => {
            const idReporte = res?.id_reporte || res?.idReporte
                || res?.id_aprobacion || res?.idAprobacion
                || res?.data?.id_reporte || res?.data?.id_aprobacion
                || '';

            let puedeArchivo = false;
            try {
                const rol = Store.getState().currentUser?.rol || 'GUEST';
                const config = this.dataService
                    ? await AccessConfig.get(this.dataService)
                    : AccessConfig.fromDefaults();
                puedeArchivo = config.canAccess(rol, 'archivo');
            } catch (_) {
                puedeArchivo = false;
            }

            if (!puedeArchivo) {
                this._renderHubView();
                return;
            }

            this.router.navigate('archivo', {
                params: { view: 'mis-reportes', highlightId: idReporte }
            });
        };

        const onSearchLotes = async ({ query, productora, searchConfig }) => {
            try {
                const results = await this.getLotesUseCase.execute({
                    query,
                    productora: productora || this.selectedProductora,
                    planta: currentUser?.planta || '',
                    limit: 30,
                    searchConfig
                });
                return results || [];
            } catch (err) {
                console.warn('[FormulariosModule] Error consultando lotes on-demand:', err);
                return [];
            }
        };

        const onProductoraChange = (productoraId) => {
            this.selectedProductora = productoraId;
        };

        // CURVA de la OP (talla · color · cantidad) consultada desde FORMULARIOS
        // con SU PROPIA Edge Function (/formularios, acción LISTAR_CURVA),
        // respetando la clave id_productora + op que el usuario acepta.
        const onFetchExtensiones = async ({ op, idProductora }) => {
            try {
                const pid = String(idProductora || this.selectedProductora || currentUser?.idProductora || '').trim();
                const opNum = Number(op) || 0;
                if (!opNum || !pid) return [];
                return await this.dataService.getCurvaOP({ op: opNum, idProductora: pid });
            } catch (err) {
                console.warn('[FormulariosModule] Error consultando curva de la OP:', err);
                return [];
            }
        };

        const commonParams = {
            container: subViewport,
            activeLote: this.activeLote,
            productoras: this.productoras,
            selectedProductora: this.selectedProductora,
            onSearchLotes,
            onProductoraChange,
            onFetchExtensiones,
            currentUser,
            onBack: onBackToHub,
            onSuccess: onBackToHub
        };

        switch (formId) {
            case 'calidad':
                this.currentSubFormInstance = new CalidadSubForm({
                    ...commonParams,
                    submitUseCase: this.submitCalidadUseCase,
                    dataService: this.dataService,
                    getCalidadHistorialUseCase: this.getCalidadHistorialUseCase,
                    onSuccess: onGuardadoIrAMisReportes
                });
                break;

            case 'novedades':
                this.currentSubFormInstance = new NovedadesSubForm({
                    ...commonParams,
                    submitUseCase: this.submitNovedadUseCase
                });
                break;

            case 'aprobaciones':
                this.currentSubFormInstance = new AprobacionesSubForm({
                    ...commonParams,
                    submitUseCase: this.submitAprobacionUseCase,
                    dataService: this.dataService,
                    onSuccess: onGuardadoIrAMisReportes
                });
                break;

            default:
                this._renderHubView();
                break;
        }
    }

    unmount() {
        document.querySelectorAll('.f-modal-backdrop').forEach(el => el.remove());
        this.container = null;
        this.currentSubFormInstance = null;
    }
}
