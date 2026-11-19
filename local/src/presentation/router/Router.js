import { Store } from '../state/Store.js';
import { AccessConfig } from '../../core/domain/constants/AccessConfig.js';
import { appLoaderHtml } from '../components/AppLoader.js';

/**
 * Enrutador SPA con ciclo de vida (mount, unmount), guardias de acceso,
 * navegación cancelable y caché DOM-preserving para módulos principales.
 *
 * NAVEGACIÓN CANCELABLE:
 * Cada llamada a navigate() genera un token único. Si el usuario navega a
 * otro módulo antes de que el actual termine de montar, el token cambia y
 * el mount en curso se abandona sin tocar el viewport ni el nav — el nuevo
 * módulo se monta con total prioridad.
 *
 * DOM-PRESERVING CACHE (Sticky):
 * Los 5 módulos del bottom-nav son sticky: cuando el usuario navega fuera,
 * su DOM se "transplanta" a un contenedor oculto (ghost). Al volver, el DOM
 * se mueve de vuelta al viewport sin reconstruirlo ni re-fetchear datos.
 * Resultado: navegación entre tabs principales es instantánea (~0ms).
 *
 * Los módulos que implementan `onReattach()` reciben una llamada después de
 * ser re-mostrados para hacer refreshes silenciosos en background.
 */
export class Router {
    constructor(viewportElement, { authService, dataService } = {}) {
        this.viewport       = viewportElement;
        this.authService    = authService;
        this._dataService   = dataService;
        this.routes         = new Map();
        this.activeRoute    = null;
        this.activeInstance = null;

        /** Token que se incrementa en cada navigate(). Permite cancelar mounts en vuelo. */
        this._navToken = 0;

        /**
         * Cache de instancias DOM-preserving (sticky).
         * Clave: routeId — Valor: { instance, ghostEl }
         *   - instance: la instancia del módulo ya montada
         *   - ghostEl:  contenedor oculto que guarda su DOM mientras no está activo
         */
        this._stickyCache = new Map();

        /** Rutas que se precargan y preservan DOM (bottom-nav principal). */
        this._PRELOAD_ROUTES = new Set(['inicio', 'apps', 'chats', 'notificaciones', 'perfil']);

        window.addEventListener('popstate', (e) => {
            const routeId = e.state?.route || 'apps';
            this.navigate(routeId, { pushState: false });
        });
    }

    register(routeId, moduleFactory) {
        this.routes.set(routeId, moduleFactory);
        return this;
    }

    /* ══════════════════════════════════════════════════════════════════════
       NAVIGATE — punto de entrada principal
       ══════════════════════════════════════════════════════════════════════ */
    async navigate(routeId, { pushState = true, params = {} } = {}) {
        if (!this.routes.has(routeId)) {
            console.warn(`[Router] Ruta no registrada: ${routeId}, redirigiendo a apps.`);
            routeId = 'apps';
        }

        // ── Guard de acceso por rol ───────────────────────────────────────────
        const SYSTEM_ROUTES = new Set(['apps', 'inicio', 'perfil', 'chats', 'notificaciones']);
        if (!SYSTEM_ROUTES.has(routeId)) {
            const { currentUser } = Store.getState();
            const rol = currentUser?.rol || 'GUEST';
            const config = this._dataService
                ? await AccessConfig.get(this._dataService)
                : AccessConfig.fromDefaults();
            if (!config.canAccess(rol, routeId)) {
                console.warn(`[Router] Acceso denegado a "${routeId}" para rol "${rol}".`);
                this.viewport.innerHTML = `
                    <div style="padding:48px 24px;text-align:center;">
                        <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#94a3b8" stroke-width="1.5" style="margin-bottom:16px;display:block;margin-inline:auto;">
                            <rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                        </svg>
                        <p style="font-weight:600;color:#1e293b;margin:0 0 8px;">Sin acceso</p>
                        <p style="font-size:.875rem;color:#64748b;margin:0 0 20px;">Tu rol no tiene permiso para ver este módulo.</p>
                        <button onclick="history.back()" style="padding:8px 20px;border-radius:8px;border:1.5px solid #e2e8f0;background:#fff;font-size:.875rem;cursor:pointer;">Volver</button>
                    </div>`;
                return;
            }
        }

        // ── Misma ruta con params → updateParams ──────────────────────────────
        if (this.activeRoute === routeId && this.activeInstance) {
            const hasParams = params && Object.keys(params).length > 0;
            if (hasParams && typeof this.activeInstance.updateParams === 'function') {
                await this.activeInstance.updateParams(params);
                return;
            }
            if (!hasParams) {
                // Si el módulo tiene updateParams y está mostrando una sub-vista
                // (ej: chats en conversación), navegar sin params debe volver al root
                if (typeof this.activeInstance.updateParams === 'function' &&
                    typeof this.activeInstance.isInSubView === 'function' &&
                    this.activeInstance.isInSubView()) {
                    await this.activeInstance.updateParams({});
                }
                return;
            }
        }

        // ── Incrementar token ANTES de cualquier await ────────────────────────
        const myToken = ++this._navToken;

        // ── Cancelar countdown de error previo ────────────────────────────────
        if (this._failCountdownTimer) {
            try { clearInterval(this._failCountdownTimer); } catch (_) {}
            this._failCountdownTimer = null;
        }

        // ── Desmontar / Detach módulo anterior ────────────────────────────────
        if (this.activeInstance) {
            if (this._PRELOAD_ROUTES.has(this.activeRoute)) {
                // Ruta de nav principal → detach (preservar DOM en ghost)
                this._detachToGhost(this.activeRoute, this.activeInstance);
            } else {
                // Ruta secundaria → unmount destructivo
                if (typeof this.activeInstance.unmount === 'function') {
                    try { this.activeInstance.unmount(); } catch (_) {}
                }
            }
        }
        this.activeInstance = null;
        this.activeRoute    = null;

        // ── Helper: ¿sigo siendo la navegación activa? ────────────────────────
        const isCurrent = () => myToken === this._navToken;

        // ── Intentar REATTACH desde sticky cache (instantáneo, ~0ms) ──────────
        const hasCustomParams = params && (params.novedadId || Object.keys(params).length > 0);
        const stickyEntry = this._stickyCache.get(routeId);

        if (stickyEntry && !hasCustomParams) {
            if (!isCurrent()) return;

            // Mover DOM del ghost al viewport — sin rebuild ni fetch
            this._reattachFromGhost(routeId, stickyEntry);
            this._finalizeMount(routeId, stickyEntry.instance, pushState);

            // Notificar al módulo para refreshes silenciosos en background
            if (typeof stickyEntry.instance.onReattach === 'function') {
                try { stickyEntry.instance.onReattach(); } catch (_) {}
            }

            // Precargar los módulos que aún no estén en cache
            this._schedulePreload(routeId);
            return;
        }

        // ── Loader de transición inmediato (SVG animado global) ───────────────
        this.viewport.scrollTop = 0;
        this._beginFreezeAnimations();
        this.viewport.innerHTML = appLoaderHtml();
        this._endFreezeAnimations();

        // ── Mount normal ─────────────────────────────────────────────────────
        const isNavRoute = this._PRELOAD_ROUTES.has(routeId);
        const RETRY_BUDGET_MS    = isNavRoute ? 0     : 20000;
        const RETRY_BASE_DELAY   = 600;
        const RETRY_MAX_DELAY    = 3000;
        const startTs            = Date.now();
        let   lastErr            = null;
        let   mountedInstance    = null;
        let   attempt            = 0;

        for (;;) {
            attempt++;

            if (!isCurrent()) return;

            const tryInstance = new (this.routes.get(routeId))({ router: this, params });
            try {
                await tryInstance.mount(this.viewport);

                if (!isCurrent()) {
                    try { tryInstance.unmount?.(); } catch (_) {}
                    return;
                }

                mountedInstance = tryInstance;
                break;
            } catch (mErr) {
                lastErr = mErr;
                try { tryInstance?.unmount?.(); } catch (_) {}

                if (isNavRoute) break;

                const elapsed = Date.now() - startTs;
                if (elapsed >= RETRY_BUDGET_MS || !isCurrent()) break;

                const delay     = Math.min(RETRY_BASE_DELAY * attempt, RETRY_MAX_DELAY);
                const remaining = RETRY_BUDGET_MS - elapsed;
                console.warn(`[Router] Reintento ${attempt} para "${routeId}" en ${Math.min(delay, remaining)}ms`);
                await new Promise(r => setTimeout(r, Math.min(delay, remaining)));
            }
        }

        if (!isCurrent()) return;

        if (!mountedInstance) {
            this._showErrorScreen(routeId, lastErr);
            return;
        }

        this._finalizeMount(routeId, mountedInstance, pushState);

        // ── Precargar el resto de módulos del nav en background ───────────────
        this._schedulePreload(routeId);
    }

    /* ══════════════════════════════════════════════════════════════════════
       DOM-PRESERVING STICKY CACHE
       En vez de destruir el DOM de los módulos de nav, lo "transplantamos"
       a un ghost container invisible. Al volver, lo movemos de vuelta.
       ══════════════════════════════════════════════════════════════════════ */

    /**
     * Mueve todos los hijos del viewport a un ghost container oculto.
     * La instancia del módulo queda viva con sus listeners y estado.
     */
    _detachToGhost(routeId, instance) {
        // Si ya tiene un ghost en cache, reusar el contenedor
        let entry = this._stickyCache.get(routeId);
        if (!entry) {
            const ghostEl = document.createElement('div');
            ghostEl.className = `router-ghost router-ghost--${routeId}`;
            ghostEl.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
            ghostEl.setAttribute('aria-hidden', 'true');
            document.body.appendChild(ghostEl);
            entry = { instance, ghostEl };
            this._stickyCache.set(routeId, entry);
        } else {
            entry.instance = instance;
            // Limpiar ghost anterior por si tenía contenido viejo
            entry.ghostEl.innerHTML = '';
        }

        // Mover todos los nodos hijos del viewport al ghost
        while (this.viewport.firstChild) {
            entry.ghostEl.appendChild(this.viewport.firstChild);
        }

        // Notificar al módulo que fue ocultado (para pausar cosas como realtime)
        if (typeof instance.onDetach === 'function') {
            try { instance.onDetach(); } catch (_) {}
        }
    }

    /**
     * Mueve el DOM preservado del ghost de vuelta al viewport.
     * Esto es instantáneo: no hay mount, no hay fetch, no hay rebuild.
     */
    _reattachFromGhost(routeId, entry) {
        this._beginFreezeAnimations();
        this.viewport.innerHTML = '';
        this.viewport.scrollTop = 0;
        this._endFreezeAnimations();

        // Mover todos los nodos del ghost al viewport
        while (entry.ghostEl.firstChild) {
            this.viewport.appendChild(entry.ghostEl.firstChild);
        }

        // Actualizar la referencia del viewport en la instancia si la tiene
        if (entry.instance && 'viewport' in entry.instance) {
            entry.instance.viewport = this.viewport;
        }
        // También actualizar _mod.viewport si el wrapper tiene _mod
        if (entry.instance?._mod && 'viewport' in entry.instance._mod) {
            entry.instance._mod.viewport = this.viewport;
        }

        // El DOM movido entre contenedores se repinta solo: no se toca el
        // `transform` de los headers (eso generaba texturas GPU obsoletas en iOS).
    }

    /* ══════════════════════════════════════════════════════════════════════
       PRECARGA EN BACKGROUND
       Monta cada módulo del nav sobre un ghost oculto para que los datos
       queden en memoria. Se convierte en una entrada sticky automáticamente.
       ══════════════════════════════════════════════════════════════════════ */
    _schedulePreload(currentRouteId) {
        // Esperar 800ms para no competir con el render del módulo activo
        setTimeout(() => {
            for (const routeId of this._PRELOAD_ROUTES) {
                if (routeId === currentRouteId) continue;       // ya está activo
                if (this._stickyCache.has(routeId)) continue;   // ya precargado

                const ModuleClass = this.routes.get(routeId);
                if (!ModuleClass) continue;

                // Crear ghost container para precargar
                const ghostEl = document.createElement('div');
                ghostEl.className = `router-ghost router-ghost--${routeId}`;
                ghostEl.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
                ghostEl.setAttribute('aria-hidden', 'true');
                document.body.appendChild(ghostEl);

                // Contenedor de viewport temporal para que mount() rellene
                const tempViewport = document.createElement('div');
                ghostEl.appendChild(tempViewport);

                const instance = new ModuleClass({ router: this, params: {} });
                instance.mount(tempViewport)
                    .then(() => {
                        // Si el módulo es ahora el activo, descartar
                        if (this.activeRoute === routeId) {
                            try { instance.unmount?.(); } catch (_) {}
                            try { document.body.removeChild(ghostEl); } catch (_) {}
                            return;
                        }

                        // Aplanar: mover contenido de tempViewport directamente al ghost
                        while (tempViewport.firstChild) {
                            ghostEl.appendChild(tempViewport.firstChild);
                        }
                        tempViewport.remove();

                        this._stickyCache.set(routeId, { instance, ghostEl });
                    })
                    .catch(() => {
                        // Precarga silenciosa — no importa si falla
                        try { document.body.removeChild(ghostEl); } catch (_) {}
                    });
            }
        }, 800);
    }

    /* ══════════════════════════════════════════════════════════════════════
       HELPERS PRIVADOS
       ══════════════════════════════════════════════════════════════════════ */
    _finalizeMount(routeId, instance, pushState) {
        this.activeRoute    = routeId;
        this.activeInstance = instance;
        Store.setState({ currentRoute: routeId });
        if (pushState) history.pushState({ route: routeId }, '', `#${routeId}`);
        this._updateNavUI(routeId);
    }

    /**
     * iOS PWA fix: congela sincrónicamente todas las animaciones del contenido
     * vivo (shimmer de esqueletos, spinners) ANTES de descartarlo.
     *
     * Si un nodo con animación infinita se elimina del DOM todavía animándose,
     * WebKit conserva su layer en el compositor y sus tiles se siguen pintando
     * sobre el header sticky → el header aparece difuminado (a veces sólo una
     * banda superior). Se hace con una clase (una sola recalculada de estilo
     * para todo el subárbol), nunca alternando `transform`.
     */
    _beginFreezeAnimations() {
        const vp = this.viewport;
        if (!vp) return;
        vp.classList.add('is-freezing-anim');
        // Aplica/cancela las animaciones en este mismo frame, antes de vaciar el DOM
        void vp.offsetHeight;
    }

    _endFreezeAnimations() {
        this.viewport?.classList.remove('is-freezing-anim');
    }

    _showErrorScreen(routeId, err) {
        console.error(`[Router] Error al montar módulo "${routeId}":`, err);
        this.viewport.innerHTML = `
            <div class="chats-empty" id="router-load-error">
                <div class="chats-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M12 3a7 7 0 0 0-7 7v11l2.3-1.8 2.4 1.8L12 19.2l2.3 1.8 2.4-1.8L19 21V10a7 7 0 0 0-7-7z"></path>
                        <circle cx="9.5" cy="11" r="1" fill="currentColor" stroke="none"></circle>
                        <circle cx="14.5" cy="11" r="1" fill="currentColor" stroke="none"></circle>
                        <ellipse cx="12" cy="15" rx="1.2" ry="1.5"></ellipse>
                    </svg>
                </div>
                <p class="chats-empty-title">Algo ha salido mal</p>
                <p class="chats-empty-sub">Revisa tu conexión e inténtalo de nuevo.</p>
                <p class="chats-empty-sub" style="margin-top:10px;">Volviendo al inicio en <span id="router-fail-count">5</span>s…</p>
            </div>`;

        let remain = 5;
        this._failCountdownTimer = setInterval(() => {
            remain--;
            const el = this.viewport?.querySelector('#router-fail-count');
            if (el) el.textContent = String(Math.max(remain, 0));
            if (remain <= 0) {
                clearInterval(this._failCountdownTimer);
                this._failCountdownTimer = null;
                if (this.viewport?.querySelector('#router-load-error')) {
                    this.navigate('apps');
                }
            }
        }, 1000);
    }

    _updateNavUI(routeId) {
        const NAV_FIXED = new Set(['inicio', 'chats', 'apps', 'notificaciones', 'perfil']);
        document.querySelectorAll('.nav-btn, .nav-item').forEach(btn => {
            const target = btn.dataset.route || btn.dataset.nav || btn.dataset.module;
            if (NAV_FIXED.has(routeId)) {
                btn.classList.toggle('active', target === routeId);
            } else {
                btn.classList.toggle('active', target === 'apps');
            }
        });
    }

    getCurrentRoute() {
        return this.activeRoute;
    }

    /**
     * Invalida la instancia sticky de una ruta para forzar un re-mount limpio.
     * Llamar desde un módulo después de guardar cambios que deben reflejarse
     * en la próxima visita (ej: PerfilModule tras _saveProfile).
     * @param {string} routeId
     */
    invalidatePreload(routeId) {
        const entry = this._stickyCache.get(routeId);
        if (entry) {
            try { entry.instance?.unmount?.(); } catch (_) {}
            try { entry.ghostEl?.remove(); } catch (_) {}
            this._stickyCache.delete(routeId);
        }
    }
}
