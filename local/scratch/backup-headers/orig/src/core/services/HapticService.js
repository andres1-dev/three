/* ==========================================================================
   HapticService.js — Servicio de respuesta háptica unificado y optimizado
   
   Capa: CORE / SERVICES (Arquitectura Hexagonal)
   
   Reglas de activación:
   - Exclusivamente para: Botones de navegación inferior (.nav-btn) y tarjetas de apps (.app-card).
   - EXCLUSIÓN TOTAL: Headers, barras de títulos, botones volver (#btn-header-back, .back-btn),
     chevrons y avatares quedan 100% libres de háptica y switches flotantes para garantizar
     fluidez nativa y navegación sin interrupciones.
   
   Estrategia:
   1. Android / Chrome / Estándar: Vibration API (navigator.vibrate) con comprobación
      de userActivation y desacoplamiento para 60fps.
   2. iOS (Safari / PWA / WebKit):
      Uso de <input type="checkbox" switch> interactuable (.haptic-switch) embebido
      estrictamente en elementos permitidos, sin interferir con eventos de clic ni scroll.
   ========================================================================== */

const HAPTIC_PREFS_KEY = 'busint_haptic_prefs';

/**
 * Patrones de vibración en milisegundos calibrados para motores táctiles Android.
 */
const VIBRATION_PATTERNS = Object.freeze({
    tap:          [24],
    selection:    [18],
    doubleTap:    [24, 40, 24],
    success:      [25, 35, 30, 35, 35],
    warning:      [35, 45, 35],
    error:        [45, 40, 45, 40, 50],
    heavy:        [50],
    light:        [15],
    notification: [28, 45, 35],
});

/**
 * Selector estricto: ÚNICAMENTE botones de navegación inferior y tarjetas de apps.
 * No contiene bajo ninguna circunstancia elementos de headers, chevrons ni botones de retorno.
 */
export const HAPTIC_ALLOWED_SELECTOR = '.bottom-nav .nav-btn, .nav-btn, .nav-item, #view-apps .app-card, .apps-grid .app-card, .app-card';

/**
 * Selector de elementos protegidos / prohibidos para respuesta háptica (cabeceras, volver, etc.)
 */
const FORBIDDEN_SELECTOR = 'header, .page-header, .mod-header, .res-header, .view-header, .panel-header, #btn-header-back, .back-btn, .btn-back, #nav-avatar, .header-icon-btn, .chevron-icon, .chevron-btn, [class*="chevron"], .apps-sep-toggle';

export class HapticService {
    constructor() {
        /** @type {boolean} */
        this._enabled = true;
        /** @type {boolean} */
        this._supportsVibration = false;
        /** @type {boolean} */
        this._isIOS = false;
        /** @type {number} */
        this._lastTrigger = 0;
        /** @type {boolean} */
        this._observerScheduled = false;

        this._init();
    }

    _init() {
        // Cargar preferencias
        try {
            const prefs = localStorage.getItem(HAPTIC_PREFS_KEY);
            if (prefs) {
                const parsed = JSON.parse(prefs);
                this._enabled = parsed.enabled !== false;
            }
        } catch (_) { /* noop */ }

        // Detección de plataforma
        this._supportsVibration = typeof navigator !== 'undefined' && 'vibrate' in navigator;
        this._isIOS = typeof navigator !== 'undefined' && (
            /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
        );

        // Limpieza proactiva de cualquier artefacto residual previo que dañe navegación
        this.cleanForbiddenElements();

        // Inyectar estilos CSS para el switch háptico nativo de iOS
        this._injectStyles();

        // En iOS, preparar observador de DOM optimizado sin bloquear render
        if (this._isIOS) {
            this._startDOMObserver();
        }
    }

    /* ══════════════════════════════════════════════════════════════════════
       Estilos CSS para switch háptico iOS (RESPUESTA HAPTICA)
       ══════════════════════════════════════════════════════════════════════ */
    _injectStyles() {
        if (typeof document === 'undefined' || document.getElementById('haptic-service-css')) return;
        const style = document.createElement('style');
        style.id = 'haptic-service-css';
        style.textContent = `
            .haptic-switch {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                margin: 0;
                padding: 0;
                opacity: 0.0001 !important;
                z-index: 1;
                cursor: pointer;
                -webkit-appearance: auto;
                appearance: auto;
                pointer-events: auto;
                touch-action: manipulation;
                border: none;
                background: transparent;
            }
            .has-haptic-switch {
                position: relative !important;
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * Purga de inmediato switches hápticos o contenedores flotantes en headers
     * y elementos de navegación superior para asegurar 0 interferencias con clics/toques.
     */
    cleanForbiddenElements() {
        if (typeof document === 'undefined') return;

        // Eliminar contenedor flotante residual si existía
        const oldFloating = document.getElementById('haptic-floating-container');
        if (oldFloating) {
            oldFloating.remove();
        }

        // Eliminar switches inyectados en áreas protegidas de encabezado o controles de retorno
        const forbiddenSwitches = document.querySelectorAll(`
            header .haptic-switch,
            .page-header .haptic-switch,
            .mod-header .haptic-switch,
            .res-header .haptic-switch,
            .view-header .haptic-switch,
            .panel-header .haptic-switch,
            #btn-header-back .haptic-switch,
            .back-btn .haptic-switch,
            .btn-back .haptic-switch,
            #nav-avatar .haptic-switch,
            .header-icon-btn .haptic-switch,
            .chevron-icon .haptic-switch,
            .chevron-btn .haptic-switch,
            [class*="chevron"] .haptic-switch,
            .apps-sep-toggle .haptic-switch
        `);

        forbiddenSwitches.forEach(sw => {
            const parent = sw.parentElement;
            sw.remove();
            if (parent && !parent.querySelector('.haptic-switch')) {
                parent.classList.remove('has-haptic-switch');
            }
        });
    }

    /**
     * Mejora un elemento inyectando un switch háptico nativo en iOS.
     * Solo se aplica a .nav-btn y .app-card.
     * @param {HTMLElement} el
     */
    enhanceElement(el) {
        if (!el || !this._isIOS) return;

        // Salvaguarda absoluta: Jamás en headers ni controles de retorno
        if (el.closest(FORBIDDEN_SELECTOR)) {
            return;
        }

        // Solo elementos estrictamente autorizados
        if (!el.matches(HAPTIC_ALLOWED_SELECTOR)) {
            return;
        }

        if (el.querySelector('.haptic-switch')) return;

        const sw = document.createElement('input');
        sw.className = 'haptic-switch';
        sw.type = 'checkbox';
        sw.setAttribute('switch', '');
        sw.setAttribute('aria-label', 'Háptica');
        sw.tabIndex = -1;

        sw.addEventListener('focus', () => { sw.blur(); });

        sw.addEventListener('change', () => {
            setTimeout(() => { sw.checked = false; }, 60);
        });

        el.classList.add('has-haptic-switch');
        el.appendChild(sw);
    }

    /**
     * Mejora exclusivamente las apps y botones de nav autorizados.
     * @param {HTMLElement|Document} root
     */
    enhanceAll(root = document) {
        if (!this._isIOS || !root) return;
        this.cleanForbiddenElements();
        root.querySelectorAll(HAPTIC_ALLOWED_SELECTOR).forEach(el => this.enhanceElement(el));
    }

    _startDOMObserver() {
        if (typeof MutationObserver === 'undefined') return;

        const observer = new MutationObserver((mutations) => {
            // Prevenir loops infinitos: ignorar si todas las mutaciones son de .haptic-switch
            let hasExternalMutations = false;
            for (let i = 0; i < mutations.length; i++) {
                const added = mutations[i].addedNodes;
                for (let j = 0; j < added.length; j++) {
                    const node = added[j];
                    if (node.nodeType === 1 && !node.classList?.contains('haptic-switch')) {
                        hasExternalMutations = true;
                        break;
                    }
                }
                if (hasExternalMutations) break;
            }

            if (!hasExternalMutations) return;

            // Debounce sincronizado con requestAnimationFrame para mantener 60fps
            if (!this._observerScheduled) {
                this._observerScheduled = true;
                requestAnimationFrame(() => {
                    this._observerScheduled = false;
                    this.enhanceAll(document);
                });
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
        // Primera pasada
        this.enhanceAll(document);
    }

    /* ══════════════════════════════════════════════════════════════════════
       API Pública
       ══════════════════════════════════════════════════════════════════════ */

    /**
     * Disparar respuesta háptica por tipo con protección antirrepartición (debounce).
     * @param {'tap'|'doubleTap'|'success'|'warning'|'error'|'heavy'|'light'|'notification'|'selection'} type
     */
    trigger(type = 'tap') {
        if (!this._enabled) return;

        // Debounce de 60ms para evitar micro-congelamientos o disparos dobles accidentales
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (this._lastTrigger && (now - this._lastTrigger < 60)) {
            return;
        }
        this._lastTrigger = now;

        // Android / Chrome / PWA estándar: Vibration API con comprobación de userActivation
        if (this._supportsVibration) {
            if (typeof navigator.userActivation !== 'undefined' && !navigator.userActivation.hasBeenActive) {
                return;
            }
            const pattern = VIBRATION_PATTERNS[type] || VIBRATION_PATTERNS.tap;
            try {
                navigator.vibrate(pattern);
            } catch (_) { /* noop */ }
            return;
        }
    }

    /** Atajos semánticos */
    tap()          { this.trigger('tap'); }
    doubleTap()    { this.trigger('doubleTap'); }
    success()      { this.trigger('success'); }
    warning()      { this.trigger('warning'); }
    error()        { this.trigger('error'); }
    heavy()        { this.trigger('heavy'); }
    light()        { this.trigger('light'); }
    notification() { this.trigger('notification'); }
    selection()    { this.trigger('selection'); }

    /* ══════════════════════════════════════════════════════════════════════
       Preferencias
       ══════════════════════════════════════════════════════════════════════ */
    toggle(enabled) {
        this._enabled = enabled !== false;
        localStorage.setItem(
            HAPTIC_PREFS_KEY,
            JSON.stringify({ enabled: this._enabled })
        );
    }

    get enabled() {
        return this._enabled;
    }

    get supported() {
        return this._supportsVibration || this._isIOS;
    }
}
