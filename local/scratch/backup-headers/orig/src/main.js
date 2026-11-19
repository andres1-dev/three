/**
 * ============================================================
 * MAIN.JS — Composition Root (Raíz de Composición)
 * Aquí se crean todos los adaptadores, casos de uso y el router,
 * y se inyectan las dependencias hacia la presentación.
 * NINGÚN módulo de presentación importa directamente de infrastructure/.
 * ============================================================
 */

// ── Infraestructura ──────────────────────────────────────────
import { SupabaseAuthAdapter }      from './infrastructure/supabase/SupabaseAuthAdapter.js';
import { SupabaseDataRepository }   from './infrastructure/supabase/SupabaseDataRepository.js';
import { SupabaseStorageAdapter }   from './infrastructure/supabase/SupabaseStorageAdapter.js';
import { BrowserCacheAdapter }      from './infrastructure/cache/BrowserCacheAdapter.js';
import { ENV }                      from './infrastructure/config/env.js';


// ── Casos de Uso ─────────────────────────────────────────────
import { LoginUseCase }             from './core/usecases/auth/LoginUseCase.js';
import { LogoutUseCase }            from './core/usecases/auth/LogoutUseCase.js';
import { GetCurrentUserUseCase }    from './core/usecases/auth/GetCurrentUserUseCase.js';
import { GetDirectoryUseCase }      from './core/usecases/personas/GetDirectoryUseCase.js';
import { GetProfileUseCase, UpdateProfileUseCase } from './core/usecases/perfil/GetProfileUseCase.js';
import { GetLotesUseCase }          from './core/usecases/formularios/GetLotesUseCase.js';
import { SubmitNovedadUseCase }     from './core/usecases/formularios/SubmitNovedadUseCase.js';
import { SubmitCalidadUseCase }     from './core/usecases/formularios/SubmitCalidadUseCase.js';
import { SubmitCitaUseCase }        from './core/usecases/citas/SubmitCitaUseCase.js';
import { GetCitasUseCase }          from './core/usecases/citas/GetCitasUseCase.js';
import { CitasModule }              from './presentation/modules/citas/CitasModule.js';
import { SubmitAprobacionUseCase }  from './core/usecases/formularios/SubmitAprobacionUseCase.js';
import { SubmitRuteroUseCase }      from './core/usecases/formularios/SubmitRuteroUseCase.js';
import { SupabaseRuteroAdapter }    from './infrastructure/supabase/SupabaseRuteroAdapter.js';
import { GetAgendaRuteroUseCase }   from './core/usecases/rutero/GetAgendaRuteroUseCase.js';
import { InsertVisitaRuteroUseCase } from './core/usecases/rutero/InsertVisitaRuteroUseCase.js';
import { RuteroModule }             from './presentation/modules/rutero/RuteroModule.js';
import { SupabaseNubeAdapter }      from './infrastructure/supabase/SupabaseNubeAdapter.js';

// ── Casos de Uso: Módulo Inicio (Muro / Feed) ──────────────────
import { GetPublicacionesUseCase }     from './core/usecases/inicio/GetPublicacionesUseCase.js';
import { CrearPublicacionUseCase }     from './core/usecases/inicio/CrearPublicacionUseCase.js';
import { ReaccionarPublicacionUseCase } from './core/usecases/inicio/ReaccionarPublicacionUseCase.js';
import { ComentarPublicacionUseCase }  from './core/usecases/inicio/ComentarPublicacionUseCase.js';
import { EliminarPublicacionUseCase }  from './core/usecases/inicio/EliminarPublicacionUseCase.js';
import { EliminarComentarioUseCase }   from './core/usecases/inicio/EliminarComentarioUseCase.js';
import { GetComentariosUseCase }       from './core/usecases/inicio/GetComentariosUseCase.js';
import { EditarPublicacionUseCase }    from './core/usecases/inicio/EditarPublicacionUseCase.js';
import { MarcarNoticiaLeidaUseCase }   from './core/usecases/inicio/MarcarNoticiaLeidaUseCase.js';
import { GuardarProgramacionUseCase } from './core/usecases/nube/GuardarProgramacionUseCase.js';
import { ListarProgramacionUseCase }  from './core/usecases/nube/ListarProgramacionUseCase.js';
import { GetProductorasNubeUseCase }  from './core/usecases/nube/GetProductorasNubeUseCase.js';
import { ResumenProgramacionUseCase } from './core/usecases/nube/ResumenProgramacionUseCase.js';
import { SyncConfeccionUseCase }   from './core/usecases/nube/SyncConfeccionUseCase.js';
import { SyncProcesosUseCase }     from './core/usecases/nube/SyncProcesosUseCase.js';
import { ListarMasterUseCase }     from './core/usecases/nube/ListarMasterUseCase.js';
import { NubeModule } from './presentation/modules/nube/NubeModule.js';
import { ArchivoModule }             from './presentation/modules/archivo/ArchivoModule.js';
import { AccesosModule }             from './presentation/modules/accesos/AccesosModule.js';
import { ResolucionModule }          from './presentation/modules/resolucion/ResolucionModule.js';
import { ChatsModule }               from './presentation/modules/chats/ChatsModule.js';
import { DesempenoModule }           from './presentation/modules/desempeno/DesempenoModule.js';
import { GetResolucionNovedadesUseCase } from './core/usecases/resolucion/GetResolucionNovedadesUseCase.js';
import { UpdateNovedadEstadoUseCase }    from './core/usecases/resolucion/UpdateNovedadEstadoUseCase.js';
import { SyncNovedadMasterUseCase }      from './core/usecases/resolucion/SyncNovedadMasterUseCase.js';
import { GetChatMessagesUseCase }        from './core/usecases/resolucion/GetChatMessagesUseCase.js';
import { SendChatMessageUseCase }        from './core/usecases/resolucion/SendChatMessageUseCase.js';
import { MarkChatReadUseCase }           from './core/usecases/resolucion/MarkChatReadUseCase.js';
import { DeleteDMChatUseCase }           from './core/usecases/resolucion/DeleteDMChatUseCase.js';
import { AccessConfig }              from './core/domain/constants/AccessConfig.js';
import { SoundService }              from './core/services/SoundService.js';
import { HapticService }             from './core/services/HapticService.js';
import { NotificationService }       from './core/services/NotificationService.js';
import { PushService }               from './core/services/PushService.js';


// ── Router y Estado ──────────────────────────────────────────
import { Router }   from './presentation/router/Router.js';
import { Store }    from './presentation/state/Store.js';
import { Toast }    from './presentation/components/Toast.js';

// ── Módulos de Presentación ──────────────────────────────────
import { AppsModule }        from './presentation/modules/apps/AppsModule.js';
import { InicioModule }      from './presentation/modules/inicio/InicioModule.js';
import { PersonasModule }    from './presentation/modules/personas/PersonasModule.js';
import { PerfilModule }      from './presentation/modules/perfil/PerfilModule.js';
import { FormulariosModule } from './presentation/modules/formularios/FormulariosModule.js';
import { NotificacionesModule } from './presentation/modules/notificaciones/NotificacionesModule.js';

async function bootstrap() {
    // ── 0. LIMPIAR SERVICE WORKERS LEGACY (sw.js viejo de migración) ───
    // Solo desregistrar SWs que NO sean el nuevo /sw.js de push
    if ('serviceWorker' in navigator) {
        try {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => {
                // Conservar el nuevo SW de push (mismo origen, script /sw.js)
                if (r.active?.scriptURL?.endsWith('/sw.js')) return Promise.resolve();
                return r.unregister();
            }));
        } catch (_) { /* noop */ }
    }

    // ── 1. GUARD CON VALIDACIÓN REAL DE SESIÓN ───────────────
    // Primero: comprobación rápida en localStorage para evitar instanciar
    // Supabase si ni siquiera hay token guardado.
    let hasToken = false;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.includes('-auth-token')) continue;
            const s = JSON.parse(localStorage.getItem(k) || 'null');
            if (s && s.access_token) { hasToken = true; break; }
        }
    } catch (_) {}

    if (!hasToken) {
        window.location.replace('login.html');
        return;
    }
    if (!localStorage.getItem('calidad_login_timestamp')) {
        localStorage.setItem('calidad_login_timestamp', String(Date.now()));
    }

    // Segundo: validar que la sesión sea real y activa con Supabase.
    // Sin respuesta de red se deja pasar (el SDK puede tener la sesión en caché),
    // pero si Supabase responde explícitamente con sesión nula → limpiar y redirigir.
    const authServicePre = new SupabaseAuthAdapter();
    try {
        const sessionPre = await authServicePre.getSession();
        if (!sessionPre || !sessionPre.user?.id) {
            // Supabase respondió y confirmó que no hay sesión válida → limpiar
            try { await authServicePre.logout(); } catch (_) {}
            window.location.replace('login.html');
            return;
        }
        // sessionPre === undefined o tiene user.id → sesión válida o sin red → continuar
    } catch (err) {
        // Error de red o SDK: no expulsar al usuario (puede ser offline momentáneo).
        // Las capas inferiores (GetCurrentUserUseCase, Router guard) harán su propia validación.
        console.warn('[Main] No se pudo verificar sesión con Supabase:', err?.message);
    }

    // ── 2. INSTANCIAR ADAPTADORES DE INFRAESTRUCTURA ─────────
    const cache          = new BrowserCacheAdapter('CALIDAD2_');
    const authService    = authServicePre;   // reusar la instancia ya validada
    const dataService   = new SupabaseDataRepository();
    const storageService = new SupabaseStorageAdapter('archivos');
    const soundService        = new SoundService();
    const hapticService       = new HapticService();

    // ── 3. INSTANCIAR CASOS DE USO ───────────────────────────
    const loginUseCase          = new LoginUseCase(authService);
    const logoutUseCase         = new LogoutUseCase(authService, cache);
    const getCurrentUserUseCase = new GetCurrentUserUseCase(authService, dataService);
    const getDirectoryUseCase   = new GetDirectoryUseCase(dataService, cache);
    const getProfileUseCase     = new GetProfileUseCase(dataService, authService);
    const updateProfileUseCase  = new UpdateProfileUseCase(dataService, storageService);
    const getLotesUseCase       = new GetLotesUseCase(dataService, cache);
    const submitNovedadUseCase  = new SubmitNovedadUseCase(dataService);
    const submitCalidadUseCase  = new SubmitCalidadUseCase(dataService);
    const submitAprobacionUseCase = new SubmitAprobacionUseCase(dataService);
    const submitRuteroUseCase   = new SubmitRuteroUseCase(dataService);

    // ── Módulo RUTERO (Agenda de visitas — EF independiente /rutero) ──────
    const ruteroService          = new SupabaseRuteroAdapter();
    const getAgendaRuteroUseCase = new GetAgendaRuteroUseCase(ruteroService);
    const insertVisitaRuteroUseCase = new InsertVisitaRuteroUseCase(ruteroService);
    const submitCitaUseCase     = new SubmitCitaUseCase(dataService);
    const getCitasUseCase       = new GetCitasUseCase(dataService);

    // ── Módulo INICIO (Muro / Feed) ────────────────────────────────
    const getPublicacionesUseCase    = new GetPublicacionesUseCase(dataService);
    const crearPublicacionUseCase     = new CrearPublicacionUseCase(dataService, storageService);
    const reaccionarPublicacionUseCase = new ReaccionarPublicacionUseCase(dataService);
    const comentarPublicacionUseCase  = new ComentarPublicacionUseCase(dataService);
    const eliminarPublicacionUseCase  = new EliminarPublicacionUseCase(dataService);
    const eliminarComentarioUseCase   = new EliminarComentarioUseCase(dataService);
    const getComentariosUseCase       = new GetComentariosUseCase(dataService);
    const editarPublicacionUseCase    = new EditarPublicacionUseCase(dataService);
    const marcarNoticiaLeidaUseCase   = new MarcarNoticiaLeidaUseCase(dataService);

    // ── Módulo NUBE (Programación de Taller) ─────────────────────
    const nubeService           = new SupabaseNubeAdapter();
    const guardarProgramacionUseCase = new GuardarProgramacionUseCase(nubeService);
    const listarProgramacionUseCase  = new ListarProgramacionUseCase(nubeService);
    const getProductorasNubeUseCase  = new GetProductorasNubeUseCase(nubeService);
    const resumenProgramacionUseCase = new ResumenProgramacionUseCase(nubeService);
    const syncConfeccionUseCase   = new SyncConfeccionUseCase(nubeService);
    const syncProcesosUseCase     = new SyncProcesosUseCase(nubeService);
    const listarMasterUseCase     = new ListarMasterUseCase(nubeService);

    // ── Módulo RESOLUCIÓN & CHAT ────────────────────────────────
    const getResolucionNovedadesUseCase = new GetResolucionNovedadesUseCase(dataService);
    const updateNovedadEstadoUseCase    = new UpdateNovedadEstadoUseCase(dataService);
    const syncNovedadMasterUseCase      = new SyncNovedadMasterUseCase(dataService);
    const getChatMessagesUseCase        = new GetChatMessagesUseCase(dataService);
    const sendChatMessageUseCase        = new SendChatMessageUseCase(dataService);
    const markChatReadUseCase           = new MarkChatReadUseCase(dataService);
    const deleteDMChatUseCase           = new DeleteDMChatUseCase(dataService);

    // ── Precarga en segundo plano (NO bloquea la UI) ─────────────
    // La app siempre abre en Apps: mientras el usuario está allí se
    // descargan las productoras de NUBE. Al entrar a NUBE ya tienen
    // los datos en memoria.
    getProductorasNubeUseCase.prefetch()
        .catch(() => { /* silencioso: NUBE reintenta al entrar */ });

    // ── 4. CARGAR USUARIO ACTUAL + CONFIG DE ACCESOS EN EL STORE ────────
    try {
        const user = await getCurrentUserUseCase.execute();
        if (!user || !user.id) {
            try { await logoutUseCase.execute(); } catch (_) {}
            window.location.replace('login.html');
            return;
        }
        Store.setState({ currentUser: user });
    } catch (err) {
        console.error('[Main] Error al obtener usuario:', err);
        try { await logoutUseCase.execute(); } catch (_) {}
        window.location.replace('login.html');
        return;
    }

    // ── 4.1 PRECARGAR CONFIG DE ACCESOS EN PARALELO ──────────
    AccessConfig.fetch(dataService).catch(() => {});

    // ── 5. CONSTRUIR Y REGISTRAR EL ROUTER ───────────────────
    const viewport = document.getElementById('module-viewport') || document.getElementById('app-viewport');
    if (!viewport) {
        console.error('[Main] No se encontró #module-viewport ni #app-viewport en el DOM.');
        return;
    }

    const router = new Router(viewport, { authService, dataService });

    // Fábricas de módulos (inyección de dependencias via constructor)
    router.register('apps', class extends AppsModule {
        constructor({ router, params }) {
            super({ router, dataService });
        }
        // DOM-preserving: viewport proxy + lifecycle hooks
        get viewport() { return this.container?.parentElement || null; }
        set viewport(vp) { /* AppsModule uses this.container, not viewport */ }
        onReattach() { /* Apps es estático, no necesita refresh */ }
        onDetach()   { /* noop */ }
    });

    router.register('inicio', class {
        constructor({ router, params }) {
            this._mod = new InicioModule({
                router,
                currentUser: Store.getState().currentUser,
                dataService,
                getPublicacionesUseCase,
                crearPublicacionUseCase,
                reaccionarPublicacionUseCase,
                comentarPublicacionUseCase,
                eliminarPublicacionUseCase,
                editarPublicacionUseCase,
                eliminarComentarioUseCase,
                getComentariosUseCase,
                marcarNoticiaLeidaUseCase,
                params
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
        // DOM-preserving lifecycle hooks
        get viewport() { return this._mod?.container?.parentElement || null; }
        set viewport(vp) { /* InicioModule usa this.container, el Router mueve los nodos */ }
        onReattach() { this._mod?.onReattach?.(); }
        onDetach()   { /* noop */ }
    });

    router.register('personas', class {
        constructor({ router, params }) {
            this._mod = new PersonasModule({ router, getDirectoryUseCase, dataService });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('perfil', class {
        constructor({ router, params }) {
            this._mod = new PerfilModule({
                router,
                getProfileUseCase,
                updateProfileUseCase,
                logoutUseCase
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
        // DOM-preserving lifecycle hooks
        get viewport() { return this._mod?.container?.parentElement || null; }
        set viewport(vp) { /* PerfilModule usa this.container, el Router mueve los nodos */ }
        onReattach() { /* Perfil no necesita refresh silencioso, es sticky */ }
        onDetach()   { /* noop */ }
    });

    router.register('formularios', class {
        constructor({ router, params }) {
            this._mod = new FormulariosModule({
                router,
                getLotesUseCase,
                submitNovedadUseCase,
                submitCalidadUseCase,
                submitAprobacionUseCase,
                dataService
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('nube', class {
        constructor({ router, params }) {
            this._mod = new NubeModule({
                router,
                guardarProgramacionUseCase,
                listarProgramacionUseCase,
                getProductorasNubeUseCase,
                resumenProgramacionUseCase,
                syncConfeccionUseCase,
                syncProcesosUseCase,
                listarMasterUseCase
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('archivo', class {
        constructor({ router, params }) {
            this._mod = new ArchivoModule({ router, params, dataService, listarMasterUseCase, submitAprobacionUseCase, submitCalidadUseCase });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('resolucion', class {
        constructor({ router, params }) {
            this._router = router;
            this._params = params || {};
            this._mod = null;
        }
        async mount(vp) {
            const currentUser = Store.get('currentUser');
            this._mod = new ResolucionModule({
                container: vp,
                router: this._router,
                currentUser,
                dataService,
                getResolucionNovedadesUseCase,
                updateNovedadEstadoUseCase,
                syncNovedadMasterUseCase,
                getChatMessagesUseCase,
                sendChatMessageUseCase,
                markChatReadUseCase,
                listarMasterUseCase,
                submitNovedadUseCase,
                getLotesUseCase,
                soundService,
                hapticService,
                initialNovedadId: this._params?.novedadId,
                initialOpenChat: this._params?.openChat,
                onBack: () => this._router.navigate('apps')
            });
            await this._mod.mount();
        }
        unmount() {
            if (this._mod?.unmount) {
                this._mod.unmount();
            }
        }
    });

    router.register('chats', class {
        constructor({ router, params }) {
            this._mod = new ChatsModule({
                router,
                params,
                currentUser: Store.getState().currentUser,
                dataService,
                getChatMessagesUseCase,
                sendChatMessageUseCase,
                markChatReadUseCase,
                deleteDMChatUseCase,
                getResolucionNovedadesUseCase,
                soundService,
                hapticService
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        async updateParams(params) { await this._mod.updateParams(params); }
        isInSubView() { return this._mod?.isInSubView?.() ?? false; }
        unmount() { this._mod.unmount(); }
        // DOM-preserving lifecycle hooks
        get viewport() { return this._mod?.viewport; }
        set viewport(vp) { if (this._mod) this._mod.viewport = vp; }
        onReattach() { this._mod?.onReattach?.(); }
        onDetach()   { this._mod?.onDetach?.(); }
    });

    router.register('notificaciones', class {
        constructor({ router, params }) {
            this._mod = new NotificacionesModule({ router });
        }
        async mount(vp) {
            await this._mod.mount(vp);
        }
        unmount() {
            if (this._mod?.unmount) {
                this._mod.unmount();
            }
        }
        // DOM-preserving lifecycle hooks
        get viewport() { return this._mod?.viewport; }
        set viewport(vp) { if (this._mod) this._mod.viewport = vp; }
        onReattach() { this._mod?.onReattach?.(); }
        onDetach()   { this._mod?.onDetach?.(); }
    });

    router.register('accesos', class {
        constructor({ router }) {
            this._mod = new AccesosModule({ router, dataService });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('desempeno', class {
        constructor({ router }) {
            this._mod = new DesempenoModule({ router, dataService });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('citas', class {
        constructor({ router, params }) {
            this._mod = new CitasModule({
                router,
                params,
                submitCitaUseCase,
                getCitasUseCase,
                getLotesUseCase,
                dataService
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    router.register('rutero', class {
        constructor({ router }) {
            this._mod = new RuteroModule({
                router,
                getAgendaUseCase:    getAgendaRuteroUseCase,
                insertVisitaUseCase: insertVisitaRuteroUseCase,
                getLotesUseCase,
                dataService
            });
        }
        async mount(vp) { await this._mod.mount(vp); }
        unmount() { this._mod.unmount(); }
    });

    // ── 6. EXPONER ROUTER Y CONTROL DE CACHÉ GLOBALMENTE ────

    window.AppRouter = {
        navigate: (id, opts) => router.navigate(id, opts),
        current: () => router.getCurrentRoute()
    };

    window.setCacheEnabled = (enabled) => {
        window.__CALIDAD_ENABLE_CACHE__ = Boolean(enabled);
        if (!enabled) cache.clear();
        console.log(`%c[CALIDAD2] Caché ${enabled ? 'HABILITADO' : 'DESHABILITADO'}`, 'color: #0284c7; font-weight: bold;');
    };
    window.isCacheEnabled = () => cache.isEnabled();

    // Exponer servicios de feedback sonoro y háptico globalmente
    window.AppServices = {
        sound: soundService,
        haptic: hapticService
    };

    // ── FEEDBACK TÁCTIL EXCLUSIVO (Solo Botones de Nav y Tarjetas de Apps) ────
    const handleTactileInteraction = (e) => {
        // Desbloqueo pasivo de AudioContext para chats, bienvenida y notificaciones
        soundService._unlockAudio();

        // 1. Botones de navegación inferior (.nav-btn / .nav-item)
        const navBtn = e.target.closest('.bottom-nav .nav-btn, .nav-btn, .nav-item');
        if (navBtn) {
            hapticService.tap();
            return;
        }

        // 2. Apps dentro del módulo apps (.app-card)
        const appCard = e.target.closest('#view-apps .app-card, .apps-grid .app-card, .app-card');
        if (appCard) {
            hapticService.selection();
            return;
        }

        // Ningún otro elemento (headers, botones volver, chevrons, modales) produce háptica
    };

    document.addEventListener('click', handleTactileInteraction, { passive: true });

    // ── 7. INICIAR SERVICIO GLOBAL DE NOTIFICACIONES ────────
    const notifService = NotificationService.getInstance();
    await notifService.init({
        currentUser: Store.getState().currentUser,
        dataService,
        soundService,
        hapticService,
        router
    });

    // ── 7.5 INICIAR WEB PUSH SERVICE ─────────────────────────
    const pushService = PushService.getInstance();
    const currentUser = Store.getState().currentUser;
    if (pushService.isSupported() && currentUser?.cedula) {
        pushService.init(currentUser.cedula).catch(() => {});
    }

    // Escuchar mensajes del SW para navegar cuando se click en una notificación
    navigator.serviceWorker?.addEventListener('message', (e) => {
        if (e.data?.type === 'PUSH_NAVIGATE' && e.data?.url) {
            // Parsear: "/index.html#chats?novedadId=XXX&returnTo=chats"
            const hash = e.data.url.split('#')[1];
            if (hash) {
                const [route, queryStr] = hash.split('?');
                const params = {};
                if (queryStr) {
                    new URLSearchParams(queryStr).forEach((v, k) => params[k] = v);
                }
                router.navigate(route || 'apps', { params });
            } else {
                router.navigate('apps');
            }
        }
    });

    // ── 8. INICIAR EN LA RUTA INICIAL ────────────────────────

    const hash = window.location.hash.replace('#', '') || 'apps';
    await router.navigate(hash, { pushState: false });

    // ── 9. ACTUALIZAR UI DE AUTH (BARRA NAV) ─────────────────
    _updateNavAuthUI(Store.getState().currentUser);

    // Reaccionar a cambios de usuario en el Store
    Store.subscribe('currentUser', (user) => {
        _updateNavAuthUI(user);
        notifService.init({ currentUser: user, dataService, soundService, hapticService, router }).catch(() => {});
    });


    // ── 10. LISTENER GLOBAL DE SESIÓN REVOCADA (REALTIME + HEARTBEAT) ─────────
    let isTerminatingSession = false;
    const forceLogout = async (reason = 'Tu sesión ha sido revocada.') => {
        if (isTerminatingSession) return;
        isTerminatingSession = true;
        try {
            Toast.warning(reason);
            await logoutUseCase.execute();
        } catch (_) {}
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k.includes('-auth-token') || k.startsWith('sb-') || k.startsWith('CALIDAD') || k.includes('calidad_login_timestamp'))) {
                localStorage.removeItem(k);
            }
        }
        sessionStorage.clear();
        Store.setState({ currentUser: null, session: null });
        window.location.replace('login.html');
    };

    // 10.1 Escuchar eventos auth del SDK
    const handleAuthChange = (event, session) => {
        if (event === 'SIGNED_OUT' || (event === 'TOKEN_REFRESHED' && !session)) {
            forceLogout('Sesión cerrada.');
        }
    };

    if (typeof authService.onAuthStateChange === 'function') {
        authService.onAuthStateChange(handleAuthChange);
    } else if (typeof authService.onAuthStateChanged === 'function') {
        authService.onAuthStateChanged(handleAuthChange);
    }

    // 10.2 Canal Realtime Broadcast: Desconexión instantánea (<100ms)
    try {
        const client = authService._getClient?.();
        if (client) {
            const secChannel = client.channel('security-revocations');
            secChannel.on('broadcast', { event: 'SIGNOUT' }, (evt) => {
                const targetId = evt?.payload?.userId;
                const currentId = Store.getState().currentUser?.id;
                if (targetId === 'ALL' || (currentId && targetId === currentId)) {
                    forceLogout('Tu sesión ha sido cerrada por un administrador.');
                }
            }).subscribe();
        }
    } catch (_) {}

    // 10.3 Heartbeat periódico y al regresar el foco a la ventana
    const verifySessionIntegrity = async () => {
        if (isTerminatingSession) return;
        const currentId = Store.getState().currentUser?.id;
        if (!currentId) return;

        const loginTimestamp = localStorage.getItem('calidad_login_timestamp') || '0';
        try {
            const check = await dataService.validarSesion(loginTimestamp);
            if (check && check.valid === false) {
                forceLogout('Tu sesión ha sido revocada por un administrador.');
            }
        } catch (_) {}
    };

    verifySessionIntegrity();
    window.addEventListener('focus', verifySessionIntegrity);
    setInterval(verifySessionIntegrity, 10000);
}

function _updateNavAuthUI(user) {
    const avatarEl = document.getElementById('nav-avatar');
    if (!avatarEl || !user) return;

    if (user.fotoUrl) {
        avatarEl.innerHTML = `<img src="${user.fotoUrl}" style="width: 22px; height: 22px; border-radius: 50%; object-fit: cover;" />`;
    } else {
        avatarEl.style.background = user.roleMetadata?.gradient || '#64748b';
        avatarEl.textContent = user.initials;
        avatarEl.style.cssText += `
            width: 22px;
            height: 22px;
            border-radius: 50%;
            color: #fff;
            font-size: 9px;
            font-weight: 800;
            display: flex;
            align-items: center;
            justify-content: center;
        `;
    }
}

// ── Iniciar cuando el DOM esté listo ─────────────────────────
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
