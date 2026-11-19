import { Store } from '../../state/Store.js';
import { Toast } from '../../components/Toast.js';
import { appLoaderHtml } from '../../components/AppLoader.js';
import { Roles, RoleMetadata } from '../../../core/domain/constants/Roles.js';
import { Publicacion } from '../../../core/domain/Publicacion.js';
import { NotificationService } from '../../../core/services/NotificationService.js';

// Configuración de reacciones estilo Facebook
const REACCIONES_MAP = Object.freeze({
    like:  { emoji: '👍', label: 'Me gusta',    color: '#1877f2', class: 'is-like',  badgeClass: 'badge-like' },
    love:  { emoji: '❤️', label: 'Me encanta',  color: '#f33e5b', class: 'is-love',  badgeClass: 'badge-love' },
    haha:  { emoji: '😆', label: 'Me divierte', color: '#f7b125', class: 'is-haha', badgeClass: 'badge-haha' },
    wow:   { emoji: '😮', label: 'Me asombra',   color: '#f7b125', class: 'is-wow',  badgeClass: 'badge-wow' },
    sad:   { emoji: '😢', label: 'Me entristece',color: '#f7b125', class: 'is-sad', badgeClass: 'badge-sad' },
    angry: { emoji: '😡', label: 'Me enoja',     color: '#e41e3f', class: 'is-angry',badgeClass: 'badge-angry' }
});

const REACCION_EMOJI = Object.freeze({
    like: '👍', love: '❤️', haha: '😆', wow: '😮', sad: '😢', angry: '😡'
});

// Caché en memoria del feed (sobrevive a la navegación porque el módulo
// se recrea en cada montaje). Permite pintar el Muro al instante y
// refrescar en segundo plano (stale-while-revalidate).
const MURO_CACHE_TTL   = 5 * 60 * 1000;
const DIR_CACHE_TTL    = 10 * 60 * 1000;
let _muroCache         = { email: null, posts: null, ts: 0 };
let _directorioCache   = { email: null, map: null, ts: 0 };

function _emailCache(user) {
    return String(user?.email || '').toLowerCase().trim();
}

function _leerCacheMuro(email) {
    if (!email || !_muroCache.posts || _muroCache.email !== email) return null;
    if (Date.now() - _muroCache.ts > MURO_CACHE_TTL) return null;
    return _muroCache.posts;
}

function _guardarCacheMuro(email, posts) {
    if (!email) return;
    _muroCache = { email, posts: posts || [], ts: Date.now() };
}

/**
 * Módulo Inicio — Muro / Feed con interfaz fidedigna estilo Facebook.
 * - Publicar (texto + imagen): solo ADMIN / MODERATOR.
 * - Reaccionar (dock flotante animado): cualquier usuario autenticado.
 * - Comentar e interactuar: cualquier usuario autenticado.
 * - Visualizador de fotos (Lightbox), compartir y caja creadora superior.
 */
export class InicioModule {
    constructor({
        router,
        currentUser,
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
    }) {
        this.router = router;
        this.dataService = dataService;
        this._currentUserOverride = currentUser || null;
        this.getPublicacionesUseCase = getPublicacionesUseCase;
        this.crearPublicacionUseCase = crearPublicacionUseCase;
        this.reaccionarPublicacionUseCase = reaccionarPublicacionUseCase;
        this.comentarPublicacionUseCase = comentarPublicacionUseCase;
        this.eliminarPublicacionUseCase = eliminarPublicacionUseCase;
        this.editarPublicacionUseCase = editarPublicacionUseCase;
        this.eliminarComentarioUseCase = eliminarComentarioUseCase;
        this.getComentariosUseCase = getComentariosUseCase;
        this.marcarNoticiaLeidaUseCase = marcarNoticiaLeidaUseCase;
        this._params = params || {};

        this.container      = null;
        this._posts         = [];
        this._postsNoticias = [];
        this._noticiasLoaded = false;
        this._tabActiva     = 'muro';
        this._usersMap      = new Map(); // email → User (para avatares)
        this._loading       = false;
        this._loadingNoticias = false;
        this._mounted       = false;
        this._directorioLoaded = false;
        this._sheetElements = [];
        this._openPickers   = [];
        this._feedSig       = '';
    }

    get currentUser() {
        return this._currentUserOverride || Store.getState().currentUser;
    }

    get canPublish() {
        return Publicacion.puedePublicar(this.currentUser?.rol);
    }

    _esAutorLocal(autorEmail) {
        const me = this.currentUser;
        if (!me?.email || !autorEmail) return false;
        return me.email.toLowerCase() === String(autorEmail).toLowerCase();
    }

    _canDelete(autorId, autorEmail) {
        if (this.canPublish) return true;
        return this._esAutorLocal(autorEmail);
    }

    _canEdit(autorEmail) {
        return this._esAutorLocal(autorEmail);
    }

    async mount(viewport) {
        this._mounted = true;
        this._currentUserOverride = null;

        this.container = document.createElement('div');
        this.container.className = 'module-inicio';

        this.container.innerHTML = `
            <div class="page-header">
                <button class="icon-btn back-btn" aria-label="Volver">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="15 18 9 12 15 6"/>
                    </svg>
                </button>
                <h1 class="page-title">Inicio</h1>
                <button class="icon-btn" id="ini-refresh" aria-label="Actualizar">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="23 4 23 10 17 10"/>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
                    </svg>
                </button>
            </div>

            <div class="tabs-header">
                <button class="tab-btn active" data-tab="muro">Muro</button>
                <button class="tab-btn" data-tab="noticias">Noticias</button>
                <button class="tab-btn" data-tab="cumple">Calendario</button>
            </div>

            <div id="feed-content">
                ${this._skeletonHtml()}
            </div>
        `;

        viewport.innerHTML = '';
        viewport.appendChild(this.container);

        this._bindEvents();

        // Pintado instantáneo desde caché (si existe) para que el Muro
        // abra sin esperar red. Luego se refresca en segundo plano.
        const email = _emailCache(this.currentUser);
        this._hidratarDirectorioCache(email);

        const cache = _leerCacheMuro(email);
        if (cache) {
            this._posts = cache.map(p => ({ ...p, _expanded: false, _allComments: null }));
            this._feedSig = this._firmaPosts(this._posts);
            this._renderFeed();
        }

        // No bloqueamos el montaje con la red.
        this._cargarDirectorio();
        // Si hay caché pintado, la petición de red va en idle para no competir con el paint
        if (cache) {
            const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
            idle(() => this._cargarFeed({ silencioso: true }));
        } else {
            this._cargarFeed({ silencioso: false });
        }

        // Deep link desde Notificaciones → Noticias
        if (this._params?.tab === 'noticias') {
            await this._activarTab('noticias');
            if (this._params?.noticiaId) {
                this._resaltarNoticia(this._params.noticiaId);
            }
        }

        // El badge de no leídas lo cargamos tarde para no competir con el feed
        setTimeout(() => this._actualizarBadgeNoticias(), 1500);
    }

    async _actualizarBadgeNoticias() {
        if (!this.dataService?.getNoticiasNoLeidas) return;
        const btn = this.container?.querySelector('.tab-btn[data-tab="noticias"]');
        if (!btn) return;
        try {
            const noLeidas = await this.dataService.getNoticiasNoLeidas({ limit: 50 });
            let dot = btn.querySelector('.tab-dot');
            if ((noLeidas || []).length > 0) {
                if (!dot) {
                    dot = document.createElement('span');
                    dot.className = 'tab-dot';
                    btn.appendChild(dot);
                }
            } else {
                dot?.remove();
            }
        } catch (_) { /* silencioso */ }
    }

    _quitarBadgeNoticias() {
        this.container?.querySelector('.tab-btn[data-tab="noticias"] .tab-dot')?.remove();
    }

    _bindEvents() {
        this.container.querySelector('.back-btn')?.addEventListener('click', () => {
            this.router.navigate('apps');
        });

        this.container.querySelector('#ini-refresh')?.addEventListener('click', () => {
            this._refrescarTabActiva();
        });

        this.container.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._activarTab(btn.dataset.tab);
            });
        });

        const feed = this.container.querySelector('#feed-content');
        feed.addEventListener('click', (e) => this._onFeedClick(e));
    }

    async _activarTab(tab) {
        const btn = this.container?.querySelector(`.tab-btn[data-tab="${tab}"]`);
        if (!btn) return;
        this.container.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        this._tabActiva = tab;
        const feed = this.container.querySelector('#feed-content');

        if (tab === 'muro') {
            this._renderFeed();
        } else if (tab === 'noticias') {
            // Skeleton inmediato para evitar el "pegado"
            const feed = this.container.querySelector('#feed-content');
            if (feed) {
                feed.innerHTML = this._skeletonHtml();
            }
            await this._cargarNoticias({ force: true });
        } else if (tab === 'cumple') {
            this._renderCumpleanos(feed);
        }
    }

    _refrescarTabActiva() {
        if (this._tabActiva === 'noticias') {
            const feed = this.container?.querySelector('#feed-content');
            if (feed) feed.innerHTML = this._skeletonHtml();
            return this._cargarNoticias({ force: true });
        }
        return this._cargarFeed();
    }

    // ── DIRECTORIO DE USUARIOS (para avatares en tiempo real) ─────
    _hidratarDirectorioCache(email) {
        if (!email || !_directorioCache.map || _directorioCache.email !== email) return false;
        if (Date.now() - _directorioCache.ts > DIR_CACHE_TTL) return false;
        this._usersMap = _directorioCache.map;
        this._directorioLoaded = true;
        return true;
    }

    async _cargarDirectorio() {
        const yaCargado = this._directorioLoaded;
        try {
            if (!this.dataService?.getUsers) return;
            const users = await this.dataService.getUsers();
            const map = new Map();
            for (const u of (users || [])) {
                const email = (u.email || '').toLowerCase().trim();
                if (email) map.set(email, u);
            }
            const me = this.currentUser;
            if (me?.email) map.set(me.email.toLowerCase(), me);
            this._usersMap = map;
            _directorioCache = { email: _emailCache(me), map, ts: Date.now() };
        } catch (_) { /* fallback a iniciales */ }
        this._directorioLoaded = true;

        // Si el feed se pintó antes de tener fotos, actualizamos solo los avatares
        // en el DOM sin re-renderizar el feed completo (evita el "pegado" visual).
        if (!yaCargado && this._tabActiva === 'muro' && this._posts.length) {
            this._actualizarAvataresDom();
        }
    }

    /**
     * Foto del usuario actual — busca en todas las fuentes disponibles.
     * No espera red: usa lo que ya está en memoria.
     */
    _getMiFotoUrl() {
        const me = this.currentUser;
        if (!me) return '';
        // 1. Directorio ya cargado (fuente más actualizada)
        const desdeMapa = this._getFotoUrl(me.email);
        if (desdeMapa) return desdeMapa;
        // 2. currentUser del Store (viene del JWT / perfiles en login)
        return me.fotoUrl || me.foto_url || me.avatar_url || me.picture || '';
    }

    _getMiAvatarHtml(size = 40) {
        const me = this.currentUser;
        const fotoUrl = this._getMiFotoUrl();
        const initials = this._initials(me?.nombre || me?.displayName || 'Tú');
        const gradient = 'linear-gradient(135deg,#2563eb,#3b82f6)';
        return `
            <div class="ini-avatar-wrap" style="width:${size}px;height:${size}px">
                <img src="${this._esc(fotoUrl)}"
                     class="ini-avatar ini-avatar-img ${fotoUrl ? '' : 'ini-avatar-hidden'}"
                     style="width:${size}px;height:${size}px"
                     alt="Tú"
                     onerror="this.classList.add('ini-avatar-hidden');this.nextElementSibling.classList.remove('ini-avatar-hidden')">
                <div class="ini-avatar ${fotoUrl ? 'ini-avatar-hidden' : ''}"
                     style="width:${size}px;height:${size}px;background:${gradient};font-size:${Math.round(size*0.33)}px">${initials}</div>
            </div>`;
    }
    _actualizarAvataresDom() {
        if (!this.container) return;
        this.container.querySelectorAll('.ini-avatar-img[data-email]').forEach(img => {
            const email = img.dataset.email;
            if (!email) return;
            const fotoUrl = this._getFotoUrl(email);
            if (!fotoUrl || img.src === fotoUrl) return;
            // Actualizar src — si carga bien quita ini-avatar-hidden, si falla lo mantiene
            img.onload = () => {
                img.classList.remove('ini-avatar-hidden');
                img.nextElementSibling?.classList.add('ini-avatar-hidden');
            };
            img.onerror = () => {
                img.classList.add('ini-avatar-hidden');
                img.nextElementSibling?.classList.remove('ini-avatar-hidden');
            };
            img.src = fotoUrl;
        });
    }

    _getFotoUrl(autorEmail) {
        if (!autorEmail) return '';
        const u = this._usersMap.get(autorEmail.toLowerCase().trim());
        return u?.fotoUrl || u?.foto_url || '';
    }

    // ── CARGA DEL FEED ──────────────────────────────────────────
    _firmaPosts(posts = []) {
        return posts.map(p =>
            `${p.id}:${p.total_reacciones || 0}:${p.total_comentarios || 0}:${p.leida ? 1 : 0}:${p.mi_reaccion || ''}`
        ).join('|');
    }

    async _cargarFeed({ silencioso = false } = {}) {
        if (this._loading) return;
        this._loading = true;
        const feed = this.container?.querySelector('#feed-content');
        try {
            const posts = await this.getPublicacionesUseCase.execute({ limit: 30, canal: 'muro' });
            const normalizados = (posts || []).map(p => ({ ...p, _expanded: false, _allComments: null }));
            const firmaNueva = this._firmaPosts(normalizados);
            const cambio = !silencioso || firmaNueva !== this._feedSig;

            this._posts = normalizados;
            this._feedSig = firmaNueva;
            _guardarCacheMuro(_emailCache(this.currentUser), normalizados);

            if (this._tabActiva === 'muro' && cambio) this._renderFeed();
        } catch (err) {
            console.error('[Inicio] Error al cargar feed:', err);
            if (feed && this._tabActiva === 'muro') {
                feed.innerHTML = `<div class="ini-error">No se pudo cargar el muro.<br><button class="tab-btn active" style="margin-top:8px" id="ini-retry">Reintentar</button></div>`;
                feed.querySelector('#ini-retry')?.addEventListener('click', () => this._cargarFeed());
            }
        } finally {
            this._loading = false;
        }
    }

    async _cargarNoticias({ force = false } = {}) {
        if (this._loadingNoticias) return;
        if (this._noticiasLoaded && !force) {
            this._renderNoticias();
            return;
        }
        this._loadingNoticias = true;
        const feed = this.container?.querySelector('#feed-content');
        try {
            const posts = await this.getPublicacionesUseCase.execute({ limit: 50, canal: 'noticias' });
            this._postsNoticias = (posts || []).map(p => ({ ...p, _expanded: false, _allComments: null }));
            this._noticiasLoaded = true;
            if (this._tabActiva === 'noticias') {
                this._renderNoticias();
                this._marcarNoticiasVistas();
            }
        } catch (err) {
            console.error('[Inicio] Error al cargar noticias:', err);
            if (feed && this._tabActiva === 'noticias') {
                feed.innerHTML = `<div class="ini-error">No se pudieron cargar las noticias.<br><button class="tab-btn active" style="margin-top:8px" id="ini-retry-noticias">Reintentar</button></div>`;
                feed.querySelector('#ini-retry-noticias')?.addEventListener('click', () => this._cargarNoticias({ force: true }));
            }
        } finally {
            this._loadingNoticias = false;
        }
    }

    async _marcarNoticiasVistas() {
        if (!this.marcarNoticiaLeidaUseCase) return;
        const noLeidas = this._postsNoticias.filter(p => !p.leida && !this._esAutorLocal(p.autor_email));
        if (noLeidas.length === 0) return;
        const ids = noLeidas.map(p => p.id);
        try {
            await this.marcarNoticiaLeidaUseCase.executeLote(ids);
            noLeidas.forEach(p => { p.leida = true; });
            NotificationService.getInstance().markNoticiasAsRead?.(ids);
            this._quitarBadgeNoticias();
        } catch (err) {
            console.warn('[Inicio] No se pudo marcar las noticias como leídas:', err);
        }
    }

    _renderFeed() {
        const feed = this.container?.querySelector('#feed-content');
        if (!feed) return;
        feed.innerHTML = '';

        // Caja superior tipo Facebook "¿Qué estás pensando?" (si tiene permisos)
        if (this.canPublish) {
            feed.appendChild(this._renderCreatePostBox());
        }

        if (!this._posts.length) {
            const empty = document.createElement('div');
            empty.className = 'ini-empty';
            empty.innerHTML = `
                <div class="ini-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M19 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1m2 13a2 2 0 0 1-2-2V7m2 13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"></path>
                    </svg>
                </div>
                <p class="ini-empty-title">Sin publicaciones en el muro</p>
                <p class="ini-empty-sub">Las publicaciones y novedades del equipo aparecerán aquí.</p>
            `;
            feed.appendChild(empty);
            return;
        }

        this._posts.forEach(p => feed.appendChild(this._renderPost(p)));
    }

    _renderNoticias() {
        const feed = this.container?.querySelector('#feed-content');
        if (!feed) return;
        feed.innerHTML = '';

        if (!this._postsNoticias.length) {
            const empty = document.createElement('div');
            empty.className = 'ini-empty';
            empty.innerHTML = `
                <div class="ini-empty-icon">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/>
                        <path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>
                    </svg>
                </div>
                <p class="ini-empty-title">Sin noticias para ti</p>
                <p class="ini-empty-sub">Aquí aparecerán las noticias dirigidas a tu rol y tus publicaciones privadas.</p>
            `;
            feed.appendChild(empty);
            return;
        }

        this._postsNoticias.forEach(p => feed.appendChild(this._renderPost(p)));
    }

    _resaltarNoticia(id) {
        const el = this.container?.querySelector(`[data-post="${id}"]`);
        if (!el) return;
        el.classList.add('is-highlight');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.classList.remove('is-highlight'), 2600);
    }

    _findPost(id) {
        return this._posts.find(p => p.id === id) ||
               this._postsNoticias.find(p => p.id === id) ||
               null;
    }

    _replacePostInDom(post) {
        const old = this.container?.querySelector(`[data-post="${post.id}"]`);
        if (!old) return;
        const fresh = this._renderPost(post);
        old.replaceWith(fresh);
    }

    // ── CAJA CREAR PUBLICACIÓN ESTILO FACEBOOK (TOP) ─────────────
    _renderCreatePostBox() {
        const box = document.createElement('div');
        box.className = 'fb-create-card';

        const me = this.currentUser;
        const primerNombre = (me?.nombre || me?.displayName || 'equipo').split(' ')[0];

        box.innerHTML = `
            <div class="fb-create-top">
                ${this._getMiAvatarHtml(40)}
                <button class="fb-create-prompt-btn" type="button">
                    <span>¿Qué estás pensando, ${this._esc(primerNombre)}?</span>
                    <span class="fb-create-photo-btn" title="Agregar foto" aria-label="Agregar foto">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                            <circle cx="8.5" cy="8.5" r="1.5"/>
                            <polyline points="21 15 16 10 5 21"/>
                        </svg>
                    </span>
                </button>
            </div>
        `;

        box.querySelector('.fb-create-prompt-btn span:first-child').addEventListener('click', () => this._abrirComposer());
        box.querySelector('.fb-create-photo-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            this._abrirComposer({ autoFoto: true });
        });

        return box;
    }

    // ── AUDIENCIA / VISIBILIDAD ──────────────────────────────────
    _rolLabel(rol) {
        const r = String(rol || '').toUpperCase();
        return RoleMetadata[r]?.label || r || 'Colaborador';
    }

    _audienciaLabel(visibilidad, rolesDestino = []) {
        const vis = Publicacion.normalizarVisibilidad(visibilidad);
        if (vis === 'privado') return 'Solo tú';
        if (vis === 'dirigido') {
            const roles = Publicacion.normalizarRolesDestino(rolesDestino);
            if (!roles.length) return 'Dirigido';
            const labels = roles.map(r => this._rolLabel(r));
            return `Dirigido a ${labels.join(', ')}`;
        }
        return 'Público';
    }

    _audienciaIconSvg(visibilidad) {
        const vis = Publicacion.normalizarVisibilidad(visibilidad);
        if (vis === 'privado') {
            return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2"/>
                <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
            </svg>`;
        }
        if (vis === 'dirigido') {
            return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>`;
        }
        // Público: globo terráqueo stroke limpio
        return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="2" y1="12" x2="22" y2="12"/>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
        </svg>`;
    }

    _audienciaChipHtml(visibilidad, rolesDestino = [], extraClass = '') {
        const label = this._audienciaLabel(visibilidad, rolesDestino);
        return `<span class="fb-globe-icon ini-audience-chip ${extraClass}" title="${this._esc(label)}">
            ${this._audienciaIconSvg(visibilidad)}
            <span class="ini-audience-text">${this._esc(label)}</span>
        </span>`;
    }

    // ── RENDER DE UNA PUBLICACIÓN ESTILO FACEBOOK ────────────────
    _renderPost(post) {
        const article = document.createElement('article');
        article.className = 'ini-post';
        if (post.canal === 'noticias' && !post.leida) article.classList.add('is-unread');
        article.dataset.post = post.id;

        const rolNorm = (post.autor_rol || '').toUpperCase();
        const meta = RoleMetadata[rolNorm] || {
            label: rolNorm || 'Colaborador',
            badgeClass: 'badge-guest',
            gradient: 'linear-gradient(135deg, #1877f2, #3b82f6)'
        };
        const initials = this._initials(post.autor_nombre || 'Admin');
        const canDel   = this._canDelete(post.autor_id, post.autor_email);
        const canEdit  = this._canEdit(post.autor_email);
        const showOpts = canDel || canEdit;

        // Avatar — siempre img + div fallback para que onerror funcione correctamente
        const fotoUrl = this._getFotoUrl(post.autor_email);
        const avatarHtml = `
            <div class="ini-avatar-wrap">
                <img src="${this._esc(fotoUrl || '')}"
                     class="ini-avatar ini-avatar-img ${fotoUrl ? '' : 'ini-avatar-hidden'}"
                     alt="${this._esc(post.autor_nombre)}"
                     data-email="${this._esc(post.autor_email)}"
                     onerror="this.classList.add('ini-avatar-hidden');this.nextElementSibling.classList.remove('ini-avatar-hidden')">
                <div class="ini-avatar ${fotoUrl ? 'ini-avatar-hidden' : ''}" style="background:${meta.gradient}">${initials}</div>
            </div>`;

        // Métricas de reacciones
        const totalReacciones = post.total_reacciones || 0;
        const miReaccion = post.mi_reaccion || null;
        const totalComs = post.total_comentarios || 0;

        // Stack de badges FB: círculos de color, SVG para like/love, emoji para el resto
        const BADGE_SVG = Object.freeze({
            like: `<svg viewBox="0 0 20 20" width="12" height="12" fill="#fff" style="display:block;flex-shrink:0"><path d="M9 4.3A2.5 2.5 0 0 1 13.5 6v.5H17a1 1 0 0 1 1 1.1l-1 7A1 1 0 0 1 16 15.5H7V6.7L9 4.3zM5 7H3.5A.5.5 0 0 0 3 7.5v7.5a.5.5 0 0 0 .5.5H5V7z"/></svg>`,
            love: `<svg viewBox="0 0 20 20" width="12" height="12" fill="#fff" style="display:block;flex-shrink:0"><path d="M10 16s-7-4.35-7-8.5A4.5 4.5 0 0 1 10 4.93 4.5 4.5 0 0 1 17 7.5C17 11.65 10 16 10 16z"/></svg>`,
        });
        let badgesHtml = '';
        if (totalReacciones > 0 && Array.isArray(post.reacciones)) {
            const topTipos = post.reacciones.slice(0, 3);
            badgesHtml = topTipos.map(r => {
                const cfg = REACCIONES_MAP[r.tipo] || REACCIONES_MAP.like;
                const inner = BADGE_SVG[r.tipo]
                    ? BADGE_SVG[r.tipo]
                    : cfg.emoji;
                const badgeClass = BADGE_SVG[r.tipo] ? ` ${cfg.badgeClass}` : ' badge-emoji';
                return `<span class="fb-badge${badgeClass}">${inner}</span>`;
            }).join('');
        }

        // Texto largo vs texto grande (si es corto y sin foto, se agranda estilo FB)
        const esTextoCorto = post.contenido && post.contenido.length < 80 && !post.imagen_url;
        const textoClase = esTextoCorto ? 'ini-post-text is-large' : 'ini-post-text';

        // Botón de reacción activo
        const miReacCfg = miReaccion ? (REACCIONES_MAP[miReaccion] || REACCIONES_MAP.like) : null;
        const reacBtnClass = miReacCfg ? ` ${miReacCfg.class}` : '';
        const reacBtnLabel = miReacCfg ? miReacCfg.label : 'Me gusta';

        // SVGs rellenos coloreados para el estado activo (sin círculo, ícono directo)
        const ACTIVE_SVG = Object.freeze({
            like:  `<svg viewBox="0 0 24 24" width="21" height="21" fill="#1877f2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" fill="#1877f2"/></svg>`,
            love:  `<svg viewBox="0 0 24 24" width="21" height="21" fill="#f33e5b"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
            haha:  `<span class="ini-react-icon">😆</span>`,
            wow:   `<span class="ini-react-icon">😮</span>`,
            sad:   `<span class="ini-react-icon">😢</span>`,
            angry: `<span class="ini-react-icon">😡</span>`,
        });

        // Ícono inactivo: pulgar outline. Activo: ícono relleno directo con su color
        const reacBtnIcon = miReacCfg
            ? `<span class="ini-react-active-icon">${ACTIVE_SVG[miReaccion] || ACTIVE_SVG.like}</span>`
            : `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/>
                <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>
               </svg>`;

        article.innerHTML = `
            <div class="ini-post-head">
                <div class="ini-post-author">
                    ${avatarHtml}
                    <div class="ini-author-meta">
                        <span class="ini-author-name">${this._esc(post.autor_nombre || 'Colaborador')}</span>
                        <div class="ini-author-sub">
                            <span class="ini-author-time">${this._tiempo(post.created_at)}</span>
                            <span class="ini-author-dot">·</span>
                            ${this._audienciaChipHtml(post.visibilidad, post.roles_destino)}
                        </div>
                    </div>
                </div>
                ${showOpts ? `<button class="ini-post-options" aria-label="Opciones">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                        <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
                    </svg>
                </button>` : ''}
            </div>

            ${post.contenido ? `<div class="ini-post-body"><p class="${textoClase}">${this._formatearTexto(post.contenido)}</p></div>` : ''}

            ${post.imagen_url ? `
                <div class="ini-post-media" title="Toca para ampliar">
                    <img class="ini-post-img" src="${this._esc(post.imagen_url)}" alt="Multimedia" loading="lazy" onerror="this.parentElement.style.display='none'">
                </div>` : ''}

            <div class="ini-actions">
                <button class="ini-action-btn${reacBtnClass}" data-act="react" type="button" aria-label="${reacBtnLabel}">
                    ${reacBtnIcon}
                    ${totalReacciones > 0 ? `<span class="ini-act-count">${totalReacciones}</span>` : ''}
                </button>
                <button class="ini-action-btn" data-act="comments" type="button" aria-label="Comentarios">
                    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/>
                    </svg>
                    ${totalComs > 0 ? `<span class="ini-act-count">${totalComs}</span>` : ''}
                </button>
                <button class="ini-action-btn" data-act="share" type="button" aria-label="Compartir">
                    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="22" y1="2" x2="11" y2="13"/>
                        <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                    </svg>
                </button>
                <button class="ini-action-btn ini-action-reactions" data-act="reactions" type="button" ${totalReacciones === 0 ? 'style="visibility:hidden;pointer-events:none"' : ''} aria-label="Ver reacciones">
                    ${badgesHtml ? `<div class="fb-badge-stack">${badgesHtml}</div>` : ''}
                </button>
            </div>

            <div class="ini-comments" data-comments hidden>
                <div class="ini-comments-header">Comentarios</div>
                <div class="ini-comment-list"></div>
                <div class="ini-comment-input-wrap">
                    ${this._miAvatarComentarioHtml()}
                    <div class="ini-comment-capsule">
                        <input class="ini-comment-input" type="text" placeholder="Escribe un comentario público…" maxlength="1000">
                        <button class="ini-comment-send" disabled aria-label="Enviar comentario">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                            </svg>
                        </button>
                    </div>
                </div>
            </div>
        `;

        if (post._expanded) {
            this._abrirComentarios(article, post, false);
        }

        // Vincular dock en hover / touch sobre el botón de reaccionar
        this._bindReactionInteractions(article, post);

        return article;
    }

    _miAvatarComentarioHtml() {
        return this._getMiAvatarHtml(30);
    }

    // ── VINCULAR INTERACCIÓN DEL DOCK FLOTANTE (ESTILO FB) ────────
    _bindReactionInteractions(postEl, postData) {
        const reactBtn = postEl.querySelector('[data-act="react"]');
        if (!reactBtn) return;

        let pressTimer = null;
        let hoverTimer = null;

        // Long-press en pantallas táctiles
        reactBtn.addEventListener('touchstart', () => {
            pressTimer = setTimeout(() => {
                if (navigator.vibrate) navigator.vibrate(15);
                this._togglePicker(postEl, reactBtn);
            }, 380);
        }, { passive: true });

        reactBtn.addEventListener('touchend', () => {
            if (pressTimer) clearTimeout(pressTimer);
        });

        // Hover en escritorio
        reactBtn.addEventListener('mouseenter', () => {
            hoverTimer = setTimeout(() => {
                this._togglePicker(postEl, reactBtn);
            }, 350);
        });

        reactBtn.addEventListener('mouseleave', (e) => {
            if (hoverTimer) clearTimeout(hoverTimer);
            // Si el mouse sale sin entrar al dock, cerrar
            setTimeout(() => {
                const picker = postEl.querySelector('.ini-react-picker');
                if (picker && !picker.matches(':hover') && !reactBtn.matches(':hover')) {
                    picker.remove();
                }
            }, 250);
        });
    }

    // ── DELEGACIÓN DE CLICS DEL FEED ─────────────────────────────
    _onFeedClick(e) {
        this._cerrarPickersYCerrar(e);

        const post = e.target.closest('.ini-post');
        if (!post) return;
        const postId = post.dataset.post;
        const postData = this._findPost(postId);
        if (!postData) return;

        // Clic en la imagen -> Abrir Lightbox
        const imgMedia = e.target.closest('.ini-post-media img');
        if (imgMedia) {
            e.stopPropagation();
            this._abrirLightbox(postData.imagen_url, postData.autor_nombre);
            return;
        }

        // Opciones (menú 3 puntos)
        const optsBtn = e.target.closest('.ini-post-options');
        if (optsBtn) {
            e.stopPropagation();
            this._toggleOptionsMenu(post, optsBtn);
            return;
        }

        const optsMenu = e.target.closest('.ini-options-menu');
        if (optsMenu) {
            e.stopPropagation();
            const action = e.target.closest('button');
            if (action?.dataset.opt === 'delete') this._eliminarPublicacion(postData);
            if (action?.dataset.opt === 'edit')   this._abrirEditor(postData);
            if (action?.dataset.opt === 'privacy') this._abrirAudienciaPost(postData);
            optsMenu.remove();
            return;
        }

        // Clic simple en el botón Me Gusta -> Toggle Like
        const reactBtn = e.target.closest('[data-act="react"]');
        if (reactBtn) {
            e.stopPropagation();
            // Si no tiene reacción -> dar Like. Si ya tiene -> quitar reacción.
            const targetTipo = postData.mi_reaccion ? postData.mi_reaccion : 'like';
            this._reaccionar(postData, targetTipo);
            return;
        }

        // Elegir reacción del Dock flotante
        const dockBtn = e.target.closest('.fb-dock-btn');
        if (dockBtn) {
            e.stopPropagation();
            const tipo = dockBtn.dataset.tipo;
            this._reaccionar(postData, tipo);
            dockBtn.closest('.ini-react-picker')?.remove();
            return;
        }

        // Toggle Comentarios
        const comBtn = e.target.closest('[data-act="comments"]');
        if (comBtn) {
            this._toggleComentarios(post, postData);
            return;
        }

        // Ver detalle de reacciones (desde el summary o el botón de acciones)
        const reactionsBtn = e.target.closest('[data-act="reactions"]');
        if (reactionsBtn) {
            e.stopPropagation();
            this._abrirDetalleReacciones(postData);
            return;
        }

        // Compartir
        const shareBtn = e.target.closest('[data-act="share"]');
        if (shareBtn) {
            this._compartirPublicacion(postData);
            return;
        }

        // Enviar comentario
        const sendBtn = e.target.closest('.ini-comment-send');
        if (sendBtn) {
            this._enviarComentario(post, postData);
            return;
        }

        // Eliminar comentario
        const delCom = e.target.closest('.ini-comment-del');
        if (delCom) {
            this._eliminarComentario(post, postData, delCom.dataset.com);
            return;
        }
    }

    // ── PICKER DE REACCIONES (DOCK FLOTANTE TIPO FB) ──────────────
    _togglePicker(postEl, reactBtn) {
        this._cerrarTodosPickers();

        const postData = this._findPost(postEl.dataset.post);
        const miReaccion = postData?.mi_reaccion || null;

        const itemsHtml = Publicacion.TIPOS_REACCION.map(t => {
            const cfg = REACCIONES_MAP[t] || { emoji: '👍', label: 'Me gusta' };
            const isPicked = miReaccion === t ? ' picked' : '';
            return `
                <div class="fb-dock-item" data-tipo="${t}">
                    <span class="fb-dock-tooltip">${cfg.label}</span>
                    <button class="fb-dock-btn${isPicked}" data-tipo="${t}" type="button" aria-label="${cfg.label}">
                        ${cfg.emoji}
                    </button>
                </div>
            `;
        }).join('');

        const picker = document.createElement('div');
        picker.className = 'ini-react-picker';
        picker.innerHTML = itemsHtml;

        const actionsBar = reactBtn.closest('.ini-actions');
        if (actionsBar) {
            actionsBar.appendChild(picker);
        } else {
            postEl.appendChild(picker);
        }

        const close = () => picker.remove();
        this._openPickers.push({ close });

        // Permitir que el cursor se mueva dentro del dock sin cerrarse
        picker.addEventListener('mouseleave', () => {
            setTimeout(() => {
                if (!picker.matches(':hover') && !reactBtn.matches(':hover')) {
                    close();
                }
            }, 300);
        });

        setTimeout(() => {
            const handler = (ev) => {
                if (!picker.contains(ev.target)) {
                    close();
                    document.removeEventListener('click', handler, true);
                }
            };
            document.addEventListener('click', handler, true);
        }, 0);
    }

    async _reaccionar(postData, tipo) {
        const prev = postData.mi_reaccion;
        const esMismoTipo = prev === tipo;

        // Actualización optimista inmediata
        if (esMismoTipo) {
            postData.mi_reaccion = null;
            this._ajustarReacciones(postData, tipo, null);
        } else {
            postData.mi_reaccion = tipo;
            this._ajustarReacciones(postData, prev, tipo);
        }
        this._replacePostInDom(postData);

        try {
            const res = await this.reaccionarPublicacionUseCase.execute({
                publicacion_id: postData.id,
                tipo
            });
            postData.mi_reaccion = res?.mi_reaccion || null;
        } catch (err) {
            // Revertir
            postData.mi_reaccion = prev;
            if (esMismoTipo) {
                this._ajustarReacciones(postData, null, tipo);
            } else {
                this._ajustarReacciones(postData, tipo, prev);
            }
            Toast.error('No se pudo reaccionar: ' + err.message);
        }
        this._replacePostInDom(postData);
    }

    _ajustarReacciones(post, prev, nuevo) {
        let reacs = post.reacciones || [];
        const dec = (tipo) => {
            const i = reacs.findIndex(r => r.tipo === tipo);
            if (i >= 0) {
                reacs[i].count--;
                if (reacs[i].count <= 0) reacs.splice(i, 1);
            }
        };
        const inc = (tipo) => {
            const i = reacs.findIndex(r => r.tipo === tipo);
            if (i >= 0) reacs[i].count++;
            else reacs.push({ tipo, count: 1 });
        };
        if (prev) dec(prev);
        if (nuevo) inc(nuevo);
        post.reacciones = reacs;
        post.total_reacciones = reacs.reduce((s, r) => s + r.count, 0);
    }

    // ── DETALLE DE REACCIONES (sheet con tabs por tipo + usuarios) ──
    async _abrirDetalleReacciones(postData) {
        if (!postData.total_reacciones) return;

        const backdrop = document.createElement('div');
        backdrop.className = 'ini-backdrop';
        const sheet = document.createElement('div');
        sheet.className = 'ini-sheet ini-sheet-compact';

        sheet.innerHTML = `
            <div class="ini-sheet-handle"></div>
            <div class="ini-sheet-head">
                <span class="ini-sheet-title">Reacciones</span>
                <button class="ini-sheet-close" aria-label="Cerrar" type="button">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
            <div class="ini-react-detail-tabs" id="ini-rd-tabs"></div>
            <div class="ini-react-user-list" id="ini-rd-list">
                <div class="ini-empty" style="padding:24px 0;border:none;box-shadow:none">Cargando…</div>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(sheet);
        this._sheetElements.push(backdrop, sheet);

        requestAnimationFrame(() => {
            backdrop.classList.add('open');
            sheet.classList.add('open');
        });

        const cerrar = () => {
            backdrop.classList.remove('open');
            sheet.classList.remove('open');
            setTimeout(() => {
                backdrop.remove();
                sheet.remove();
                this._sheetElements = this._sheetElements.filter(e => e !== backdrop && e !== sheet);
            }, 220);
        };
        sheet.querySelector('.ini-sheet-close').onclick = cerrar;
        backdrop.onclick = cerrar;

        // Cargar detalle
        let todas = [];
        try {
            todas = await this.dataService.getReaccionesPublicacion(postData.id);
        } catch (err) {
            sheet.querySelector('#ini-rd-list').innerHTML =
                `<div class="ini-error" style="border:none;box-shadow:none">No se pudieron cargar las reacciones.</div>`;
            return;
        }

        // Agrupar por tipo
        const porTipo = {};
        for (const r of todas) {
            if (!porTipo[r.tipo]) porTipo[r.tipo] = [];
            porTipo[r.tipo].push(r);
        }

        const tipos = ['todos', ...Object.keys(porTipo)];
        let tabActiva = 'todos';

        const tabsEl = sheet.querySelector('#ini-rd-tabs');
        const listEl = sheet.querySelector('#ini-rd-list');

        const renderLista = (tipo) => {
            const items = tipo === 'todos' ? todas : (porTipo[tipo] || []);
            if (!items.length) {
                listEl.innerHTML = `<div class="ini-empty" style="padding:20px 0;border:none;box-shadow:none">Sin reacciones.</div>`;
                return;
            }
            listEl.innerHTML = items.map(r => {
                const cfg = REACCIONES_MAP[r.tipo] || REACCIONES_MAP.like;
                const initials = this._initials(r.usuario_nombre || 'U');
                const fotoUrl = this._getFotoUrl(r.usuario_email);
                const avatarHtml = fotoUrl
                    ? `<img src="${this._esc(fotoUrl)}" class="ini-react-user-avatar" alt="${this._esc(r.usuario_nombre)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                       <div class="ini-react-user-avatar" style="background:${cfg.color};display:none">${initials}</div>`
                    : `<div class="ini-react-user-avatar" style="background:${cfg.color}">${initials}</div>`;
                return `
                    <div class="ini-react-user-item">
                        <div style="position:relative;width:36px;height:36px;flex-shrink:0">
                            ${avatarHtml}
                        </div>
                        <span class="ini-react-user-name">${this._esc(r.usuario_nombre || 'Colaborador')}</span>
                        <span class="ini-react-user-emoji">${cfg.emoji}</span>
                    </div>
                `;
            }).join('');
        };

        const renderTabs = () => {
            tabsEl.innerHTML = tipos.map(t => {
                const cfg = REACCIONES_MAP[t];
                const label = t === 'todos'
                    ? `Todos (${todas.length})`
                    : `<span class="ini-react-tab-emoji">${cfg?.emoji || ''}</span>${(porTipo[t] || []).length}`;
                return `<button class="ini-react-tab${t === tabActiva ? ' active' : ''}" data-tipo="${t}">${label}</button>`;
            }).join('');

            tabsEl.querySelectorAll('.ini-react-tab').forEach(btn => {
                btn.onclick = () => {
                    tabActiva = btn.dataset.tipo;
                    tabsEl.querySelectorAll('.ini-react-tab').forEach(b => b.classList.toggle('active', b === btn));
                    renderLista(tabActiva);
                };
            });
        };

        renderTabs();
        renderLista(tabActiva);
    }

    // ── COMPARTIR PUBLICACIÓN ───────────────────────────────────
    _compartirPublicacion(postData) {
        const url = window.location.href;
        const texto = postData.contenido
            ? `CALIDAD: "${postData.contenido.slice(0, 100)}..."`
            : 'Publicación en CALIDAD';

        if (navigator.share) {
            navigator.share({
                title: 'CALIDAD - Muro',
                text: texto,
                url: url
            }).catch(() => {});
        } else {
            navigator.clipboard.writeText(url).then(() => {
                Toast.success('Enlace de la publicación copiado');
            }).catch(() => {
                Toast.info('Enlace: ' + url);
            });
        }
    }

    // ── LIGHTBOX (AMPLIAR FOTO FULLSCREEN) ────────────────────────
    _abrirLightbox(imageUrl, autorNombre) {
        if (!imageUrl) return;
        const backdrop = document.createElement('div');
        backdrop.className = 'fb-lightbox';
        backdrop.innerHTML = `
            <button class="fb-lightbox-close" aria-label="Cerrar vista previa">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
            </button>
            <img class="fb-lightbox-img" src="${this._esc(imageUrl)}" alt="Foto de ${this._esc(autorNombre || 'publicación')}">
        `;

        document.body.appendChild(backdrop);
        this._sheetElements.push(backdrop);

        requestAnimationFrame(() => backdrop.classList.add('open'));

        const cerrar = () => {
            backdrop.classList.remove('open');
            setTimeout(() => {
                backdrop.remove();
                this._sheetElements = this._sheetElements.filter(e => e !== backdrop);
            }, 180);
        };

        backdrop.querySelector('.fb-lightbox-close').onclick = cerrar;
        backdrop.onclick = (e) => {
            if (e.target === backdrop) cerrar();
        };
    }

    // ── COMENTARIOS ──────────────────────────────────────────────
    async _toggleComentarios(postEl, postData) {
        if (postData._expanded) {
            postData._expanded = false;
            const com = postEl.querySelector('[data-comments]');
            if (com) com.hidden = true;
        } else {
            postData._expanded = true;
            await this._abrirComentarios(postEl, postData, true);
        }
    }

    async _abrirComentarios(postEl, postData, withLoader) {
        const com = postEl.querySelector('[data-comments]');
        if (!com) return;
        com.hidden = false;
        const list = com.querySelector('.ini-comment-list');

        if (withLoader) list.innerHTML = `<div class="ini-empty" style="padding:14px;border:none;box-shadow:none">Cargando comentarios…</div>`;

        try {
            if (!postData._allComments) {
                postData._allComments = await this.getComentariosUseCase.execute(postData.id);
            }
            this._renderComentarios(list, postData);
        } catch (err) {
            list.innerHTML = `<div class="ini-error" style="border:none;box-shadow:none">No se pudieron cargar los comentarios.</div>`;
        }

        const input = com.querySelector('.ini-comment-input');
        const send = com.querySelector('.ini-comment-send');
        const toggleSend = () => { send.disabled = !input.value.trim(); };
        input.oninput = toggleSend;
        input.onkeydown = (e) => {
            if (e.key === 'Enter' && input.value.trim()) {
                this._enviarComentario(postEl, postData);
            }
        };
        toggleSend();
    }

    _renderComentarios(listEl, postData) {
        const comentarios = postData._allComments || postData.comentarios || [];
        if (!comentarios.length) {
            listEl.innerHTML = `<div style="padding:10px 4px;font-size:13px;color:var(--fb-text-sub)">Sé el primero en comentar esta publicación.</div>`;
            return;
        }
        listEl.innerHTML = comentarios.map(c => this._comentarioHtml(c, postData)).join('');
    }

    _comentarioHtml(c, postData) {
        const initials = this._initials(c.autor_nombre || 'Colaborador');
        const fotoUrl = this._getFotoUrl(c.autor_email);
        const canDel = this._canDelete(c.autor_id, c.autor_email);

        const avatarHtml = fotoUrl
            ? `<img src="${this._esc(fotoUrl)}" class="ini-comment-avatar" alt="${this._esc(c.autor_nombre)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div class="ini-comment-avatar" style="background:linear-gradient(135deg,#64748b,#94a3b8);display:none">${initials}</div>`
            : `<div class="ini-comment-avatar" style="background:linear-gradient(135deg,#64748b,#94a3b8)">${initials}</div>`;

        return `
            <div class="ini-comment" data-com="${c.id}">
                ${avatarHtml}
                <div class="ini-comment-content">
                    <div class="ini-comment-bubble">
                        <div class="ini-comment-head">
                            <span class="ini-comment-author">${this._esc(c.autor_nombre || 'Colaborador')}</span>
                        </div>
                        <div class="ini-comment-text">${this._esc(c.contenido)}</div>
                    </div>
                    <div class="ini-comment-subactions">
                        <span>${this._tiempo(c.created_at)}</span>
                        ${canDel ? `<button class="ini-comment-subaction ini-comment-del" data-com="${c.id}" type="button">Eliminar</button>` : ''}
                    </div>
                </div>
            </div>`;
    }

    async _enviarComentario(postEl, postData) {
        const com = postEl.querySelector('[data-comments]');
        const input = com?.querySelector('.ini-comment-input');
        const send = com?.querySelector('.ini-comment-send');
        if (!input) return;
        const texto = input.value.trim();
        if (!texto) return;

        const me = this.currentUser;
        send.disabled = true;
        try {
            const nuevo = await this.comentarPublicacionUseCase.execute({
                publicacion_id: postData.id,
                contenido: texto
            });
            const comentario = {
                id: nuevo.id,
                autor_id: me?.id || '',
                autor_email: me?.email || '',
                autor_nombre: nuevo.autor_nombre || me?.nombre || me?.displayName || 'Colaborador',
                contenido: nuevo.contenido || texto,
                created_at: nuevo.created_at || new Date().toISOString()
            };
            postData._allComments = [...(postData._allComments || []), comentario];
            postData.total_comentarios = (postData.total_comentarios || 0) + 1;
            input.value = '';
            this._renderComentarios(com.querySelector('.ini-comment-list'), postData);

            // Actualizar resumen en la tarjeta
            const rightSummary = postEl.querySelector('.ini-react-right');
            if (rightSummary) {
                rightSummary.textContent = `${postData.total_comentarios} comentario${postData.total_comentarios === 1 ? '' : 's'}`;
            }
        } catch (err) {
            Toast.error('No se pudo comentar: ' + err.message);
        } finally {
            send.disabled = !input.value.trim();
        }
    }

    async _eliminarComentario(postEl, postData, comentarioId) {
        if (!comentarioId) return;
        if (!confirm('¿Eliminar este comentario?')) return;
        try {
            await this.eliminarComentarioUseCase.execute(comentarioId);
            postData._allComments = (postData._allComments || []).filter(c => c.id !== comentarioId);
            postData.total_comentarios = Math.max((postData.total_comentarios || 1) - 1, 0);
            this._renderComentarios(postEl.querySelector('[data-comments] .ini-comment-list'), postData);

            const rightSummary = postEl.querySelector('.ini-react-right');
            if (rightSummary) {
                rightSummary.textContent = postData.total_comentarios > 0
                    ? `${postData.total_comentarios} comentario${postData.total_comentarios === 1 ? '' : 's'}`
                    : '';
            }
            Toast.success('Comentario eliminado.');
        } catch (err) {
            Toast.error('No se pudo eliminar: ' + err.message);
        }
    }

    // ── MENÚ DE OPCIONES DEL POST ─────────────────────────────────
    _toggleOptionsMenu(postEl, optsBtn) {
        this._cerrarTodosPickers();
        const existente = postEl.querySelector('.ini-options-menu');
        if (existente) { existente.remove(); return; }

        const postId = postEl.dataset.post;
        const postData = this._findPost(postId);
        if (!postData) return;

        const canDel  = this._canDelete(postData.autor_id, postData.autor_email);
        const canEdit = this._canEdit(postData.autor_email);

        const menu = document.createElement('div');
        menu.className = 'ini-options-menu';
        menu.innerHTML = `
            ${canEdit ? `<button type="button" data-opt="edit">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                </svg>Editar publicación
            </button>` : ''}
            ${canEdit ? `<button type="button" data-opt="privacy">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>Cambiar privacidad
            </button>` : ''}
            ${canDel ? `<button type="button" class="danger" data-opt="delete">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                </svg>Mover a la papelera
            </button>` : ''}
        `;

        const btnRect  = optsBtn.getBoundingClientRect();
        const postRect = postEl.getBoundingClientRect();
        menu.style.top   = `${btnRect.bottom - postRect.top + 4}px`;
        menu.style.right = `${postRect.right - btnRect.right}px`;
        menu.style.left  = 'auto';
        postEl.appendChild(menu);

        const close = () => menu.remove();
        this._openPickers.push({ close });
        setTimeout(() => {
            const handler = (ev) => {
                if (!menu.contains(ev.target) && ev.target !== optsBtn) {
                    close();
                    document.removeEventListener('click', handler, true);
                }
            };
            document.addEventListener('click', handler, true);
        }, 0);
    }

    async _eliminarPublicacion(postData) {
        if (!confirm('¿Eliminar esta publicación? Esta acción no se puede deshacer.')) return;
        try {
            await this.eliminarPublicacionUseCase.execute(postData.id);
            this._posts = this._posts.filter(p => p.id !== postData.id);
            this._postsNoticias = this._postsNoticias.filter(p => p.id !== postData.id);
            this.container?.querySelector(`[data-post="${postData.id}"]`)?.remove();
            if (this._tabActiva === 'noticias') {
                if (!this._postsNoticias.length) this._renderNoticias();
            } else if (!this._posts.length) {
                this._renderFeed();
            }
            Toast.success('Publicación eliminada.');
        } catch (err) {
            Toast.error('No se pudo eliminar: ' + err.message);
        }
    }

    // ── COMPOSER MODAL ESTILO FACEBOOK (CREAR PUBLICACIÓN) ───────
    _abrirComposer({ autoFoto = false } = {}) {
        const me = this.currentUser;
        const nombreCompleto = me?.nombre || me?.displayName || 'Usuario';
        const primerNombre = nombreCompleto.split(' ')[0];

        const backdrop = document.createElement('div');
        backdrop.className = 'ini-backdrop';

        const sheet = document.createElement('div');
        sheet.className = 'ini-sheet';
        sheet.style.backgroundColor = '#ffffff';
        sheet.style.color = '#050505';

        sheet.innerHTML = `
            <div class="ini-sheet-handle"></div>
            <div class="ini-sheet-head">
                <span class="ini-sheet-title">Crear publicación</span>
                <button class="ini-sheet-close" aria-label="Cerrar" type="button">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
            <div class="ini-sheet-body">
                <div class="fb-composer-user">
                    ${this._getMiAvatarHtml(40)}
                    <div class="fb-composer-user-meta">
                        <span class="fb-composer-name">${this._esc(nombreCompleto)}</span>
                        <button type="button" class="fb-composer-audience" aria-label="Elegir audiencia">
                            ${this._audienciaIconSvg('publico')}
                            <span>Público</span>
                        </button>
                    </div>
                </div>

                <textarea class="ini-composer-textarea" placeholder="¿Qué estás pensando, ${this._esc(primerNombre)}?" maxlength="2000"></textarea>
                <div class="ini-composer-counter"><span id="ini-counter">0</span>/2000</div>

                <div class="ini-composer-img-preview" id="ini-img-preview" hidden>
                    <img alt="Vista previa">
                    <button class="ini-composer-img-remove" aria-label="Quitar imagen" type="button">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>

                <div class="fb-composer-toolbar">
                    <span class="fb-toolbar-label">Agregar a tu publicación</span>
                    <div class="fb-toolbar-actions">
                        <label class="fb-toolbar-btn" for="ini-img-input" title="Foto o video">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="#10b981">
                                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V5h14v14zm-5-7l-3 3.72L9 13l-3 4h12l-4-5z"/>
                            </svg>
                            <span>Foto</span>
                        </label>
                        <button class="fb-toolbar-btn" type="button" title="Sentimiento" id="ini-add-feeling">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="#f59e0b">
                                <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/>
                            </svg>
                            <span>Sentimiento</span>
                        </button>
                    </div>
                </div>

                <input type="file" id="ini-img-input" accept="image/*" hidden>
            </div>
            <div class="ini-sheet-actions">
                <button class="ini-btn-primary" id="ini-publish" disabled type="button">Publicar</button>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(sheet);
        this._sheetElements.push(backdrop, sheet);

        // Apertura inmediata y fluida en el siguiente frame sin retraso
        requestAnimationFrame(() => {
            backdrop.classList.add('open');
            sheet.classList.add('open');
        });

        let imagenFile = null;
        let objectUrl = null;
        const textarea      = sheet.querySelector('.ini-composer-textarea');
        const counter       = sheet.querySelector('#ini-counter');
        const publishBtn    = sheet.querySelector('#ini-publish');
        const imgInput      = sheet.querySelector('#ini-img-input');
        const imgPreview    = sheet.querySelector('#ini-img-preview');
        const imgPreviewImg = imgPreview.querySelector('img');
        const audienceBtn   = sheet.querySelector('.fb-composer-audience');

        let visibilidad = 'publico';
        let rolesDestino = [];

        const actualizarAudiencia = () => {
            if (!audienceBtn) return;
            audienceBtn.innerHTML = `${this._audienciaIconSvg(visibilidad)}<span>${this._esc(this._audienciaLabel(visibilidad, rolesDestino))}</span>`;
            audienceBtn.classList.toggle('is-private', visibilidad === 'privado');
            audienceBtn.classList.toggle('is-directed', visibilidad === 'dirigido');
        };

        audienceBtn?.addEventListener('click', () => {
            this._abrirAudienciaSheet({
                visibilidad,
                rolesDestino,
                onApply: (vis, roles) => {
                    visibilidad = vis;
                    rolesDestino = roles;
                    actualizarAudiencia();
                }
            });
        });

        const evalPublicar = () => {
            publishBtn.disabled = !(textarea.value.trim() || imagenFile);
        };

        textarea.oninput = () => {
            counter.textContent = textarea.value.length;
            evalPublicar();
        };

        imgInput.onchange = () => {
            const f = imgInput.files?.[0];
            if (!f) return;
            if (!f.type.startsWith('image/')) { Toast.warning('Solo se permiten imágenes.'); return; }
            if (f.size > 10 * 1024 * 1024) { Toast.warning('La imagen no puede superar 10MB.'); return; }
            imagenFile = f;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            objectUrl = URL.createObjectURL(f);
            imgPreviewImg.src = objectUrl;
            imgPreview.hidden = false;
            evalPublicar();
        };

        imgPreview.querySelector('.ini-composer-img-remove').onclick = () => {
            imagenFile = null;
            imgInput.value = '';
            imgPreview.hidden = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            evalPublicar();
        };

        sheet.querySelector('#ini-add-feeling')?.addEventListener('click', () => {
            textarea.value = (textarea.value.trim() ? textarea.value.trim() + ' ' : '') + '😊 ';
            counter.textContent = textarea.value.length;
            evalPublicar();
            textarea.focus();
        });

        const cerrar = () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            backdrop.classList.remove('open');
            sheet.classList.remove('open');
            setTimeout(() => {
                backdrop.remove(); sheet.remove();
                this._sheetElements = this._sheetElements.filter(e => e !== backdrop && e !== sheet);
            }, 180);
        };
        sheet.querySelector('.ini-sheet-close').onclick = cerrar;
        backdrop.onclick = cerrar;

        publishBtn.onclick = async () => {
            const contenido = textarea.value.trim();
            if (!contenido && !imagenFile) return;
            publishBtn.disabled = true;
            publishBtn.textContent = 'Publicando…';
            try {
                const nuevo = await this.crearPublicacionUseCase.execute({
                    rol: this.currentUser?.rol,
                    contenido,
                    imagen: imagenFile,
                    visibilidad,
                    roles_destino: rolesDestino
                });
                if (visibilidad === 'publico') {
                    this._posts = [{ ...nuevo, _expanded: false, _allComments: null }, ...this._posts];
                    if (this._tabActiva === 'muro') this._renderFeed();
                } else {
                    this._noticiasLoaded = false;
                    if (this._tabActiva === 'noticias') await this._cargarNoticias({ force: true });
                    this._actualizarBadgeNoticias();
                }
                Toast.success(visibilidad === 'publico'
                    ? 'Publicación creada.'
                    : 'Noticia publicada.');
                cerrar();
            } catch (err) {
                console.error('[Inicio] Error al publicar:', err);
                Toast.error('No se pudo publicar: ' + err.message);
                publishBtn.disabled = false;
                publishBtn.textContent = 'Publicar';
            }
        };

        if (autoFoto) {
            imgInput.click();
        } else {
            requestAnimationFrame(() => textarea.focus());
        }
    }

    // ── EDITOR MODAL (reutiliza el composer con texto prellenado) ─
    _abrirEditor(postData) {
        const me = this.currentUser;
        const nombreCompleto = me?.nombre || me?.displayName || 'Usuario';

        const backdrop = document.createElement('div');
        backdrop.className = 'ini-backdrop';

        const sheet = document.createElement('div');
        sheet.className = 'ini-sheet';
        sheet.style.backgroundColor = '#ffffff';
        sheet.style.color = '#050505';

        const textoInicial = postData.contenido || '';

        sheet.innerHTML = `
            <div class="ini-sheet-handle"></div>
            <div class="ini-sheet-head">
                <span class="ini-sheet-title">Editar publicación</span>
                <button class="ini-sheet-close" aria-label="Cerrar" type="button">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
            <div class="ini-sheet-body">
                <div class="fb-composer-user">
                    ${this._getMiAvatarHtml(40)}
                    <div class="fb-composer-user-meta">
                        <span class="fb-composer-name">${this._esc(nombreCompleto)}</span>
                        <button type="button" class="fb-composer-audience" aria-label="Cambiar audiencia">
                            ${this._audienciaIconSvg(postData.visibilidad)}
                            <span>${this._esc(this._audienciaLabel(postData.visibilidad, postData.roles_destino))}</span>
                        </button>
                    </div>
                </div>

                <textarea class="ini-composer-textarea" maxlength="2000" placeholder="¿Qué estás pensando?">${this._esc(textoInicial)}</textarea>
                <div class="ini-composer-counter"><span id="ini-edit-counter">${textoInicial.length}</span>/2000</div>
            </div>
            <div class="ini-sheet-actions">
                <button class="ini-btn-primary" id="ini-edit-save" type="button" ${!textoInicial.trim() ? 'disabled' : ''}>Guardar</button>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(sheet);
        this._sheetElements.push(backdrop, sheet);

        requestAnimationFrame(() => {
            backdrop.classList.add('open');
            sheet.classList.add('open');
        });

        const textarea = sheet.querySelector('.ini-composer-textarea');
        const counter  = sheet.querySelector('#ini-edit-counter');
        const saveBtn  = sheet.querySelector('#ini-edit-save');
        const audienceBtn = sheet.querySelector('.fb-composer-audience');

        let visibilidad = Publicacion.normalizarVisibilidad(postData.visibilidad);
        let rolesDestino = Publicacion.normalizarRolesDestino(postData.roles_destino);

        const actualizarAudiencia = () => {
            if (!audienceBtn) return;
            audienceBtn.innerHTML = `${this._audienciaIconSvg(visibilidad)}<span>${this._esc(this._audienciaLabel(visibilidad, rolesDestino))}</span>`;
            audienceBtn.classList.toggle('is-private', visibilidad === 'privado');
            audienceBtn.classList.toggle('is-directed', visibilidad === 'dirigido');
        };

        audienceBtn?.addEventListener('click', () => {
            this._abrirAudienciaSheet({
                visibilidad,
                rolesDestino,
                onApply: (vis, roles) => {
                    visibilidad = vis;
                    rolesDestino = roles;
                    actualizarAudiencia();
                }
            });
        });

        textarea.oninput = () => {
            counter.textContent = textarea.value.length;
            saveBtn.disabled = !textarea.value.trim();
        };

        const cerrar = () => {
            backdrop.classList.remove('open');
            sheet.classList.remove('open');
            setTimeout(() => {
                backdrop.remove(); sheet.remove();
                this._sheetElements = this._sheetElements.filter(e => e !== backdrop && e !== sheet);
            }, 180);
        };
        sheet.querySelector('.ini-sheet-close').onclick = cerrar;
        backdrop.onclick = cerrar;

        saveBtn.onclick = async () => {
            const nuevo = textarea.value.trim();
            if (!nuevo) return;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Guardando…';
            try {
                await this.editarPublicacionUseCase.execute({
                    publicacion_id: postData.id,
                    contenido: nuevo,
                    visibilidad,
                    roles_destino: rolesDestino
                });
                postData.contenido = nuevo;
                postData.visibilidad = visibilidad;
                postData.roles_destino = rolesDestino;
                postData.canal = visibilidad === 'publico' ? 'muro' : 'noticias';
                this._noticiasLoaded = false;
                Toast.success('Publicación actualizada.');
                cerrar();
                await this._refrescarTabActiva();
                this._actualizarBadgeNoticias();
            } catch (err) {
                Toast.error('No se pudo editar: ' + err.message);
                saveBtn.disabled = false;
                saveBtn.textContent = 'Guardar';
            }
        };

        requestAnimationFrame(() => {
            textarea.focus();
            textarea.setSelectionRange(textarea.value.length, textarea.value.length);
        });
    }

    // ── CAMBIO RÁPIDO DE PRIVACIDAD (MENÚ 3 PUNTOS) ──────────────
    _abrirAudienciaPost(postData) {
        this._abrirAudienciaSheet({
            visibilidad: postData.visibilidad,
            rolesDestino: postData.roles_destino,
            titulo: 'Privacidad de la publicación',
            onApply: async (visibilidad, rolesDestino) => {
                try {
                    await this.editarPublicacionUseCase.execute({
                        publicacion_id: postData.id,
                        visibilidad,
                        roles_destino: rolesDestino
                    });
                    postData.visibilidad = visibilidad;
                    postData.roles_destino = rolesDestino;
                    postData.canal = visibilidad === 'publico' ? 'muro' : 'noticias';
                    this._noticiasLoaded = false;
                    Toast.success('Privacidad actualizada.');
                    await this._refrescarTabActiva();
                    this._actualizarBadgeNoticias();
                } catch (err) {
                    Toast.error('No se pudo cambiar la privacidad: ' + err.message);
                }
            }
        });
    }

    // ── SHEET DE AUDIENCIA (PÚBLICO / ROLES / PRIVADO) ───────────
    _abrirAudienciaSheet({ visibilidad = 'publico', rolesDestino = [], titulo = 'Audiencia de la publicación', onApply } = {}) {
        let vis = Publicacion.normalizarVisibilidad(visibilidad);
        let roles = Publicacion.normalizarRolesDestino(rolesDestino);

        const backdrop = document.createElement('div');
        backdrop.className = 'ini-backdrop';

        const sheet = document.createElement('div');
        sheet.className = 'ini-sheet ini-sheet-compact';

        const rolesLista = [Roles.USER_P, Roles.USER_C, Roles.USER_I, Roles.GUEST, Roles.MODERATOR, Roles.ADMIN];

        const opcionHtml = (valor, icono, tituloTxt, subtitulo) => `
            <button type="button" class="ini-audience-option" data-vis="${valor}">
                <span class="ini-audience-option-icon">${icono}</span>
                <span class="ini-audience-option-text">
                    <strong>${tituloTxt}</strong>
                    <small>${subtitulo}</small>
                </span>
                <span class="ini-audience-check">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
            </button>`;

        const rolesHtml = rolesLista.map(rol => `
            <label class="ini-audience-role" data-rol="${rol}">
                <input type="checkbox" value="${rol}">
                <span class="ini-audience-role-label">${this._esc(this._rolLabel(rol))}</span>
            </label>`).join('');

        sheet.innerHTML = `
            <div class="ini-sheet-handle"></div>
            <div class="ini-sheet-head">
                <span class="ini-sheet-title">${this._esc(titulo)}</span>
                <button class="ini-sheet-close" aria-label="Cerrar" type="button">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
            <div class="ini-sheet-body">
                <div class="ini-audience-group">
                    ${opcionHtml('publico', this._audienciaIconSvg('publico'), 'Público', 'Visible para todos en el Muro')}
                    ${opcionHtml('privado', this._audienciaIconSvg('privado'), 'Privado', 'Solo tú puedes verlo, en Noticias')}
                </div>
                <div class="ini-audience-divider"><span>Dirigido por rol · solo aparece en Noticias</span></div>
                <div class="ini-audience-roles">${rolesHtml}</div>
                <p class="ini-audience-note">Los administradores y moderadores ven todas las noticias dirigidas, pero nunca las privadas de otros.</p>
            </div>
            <div class="ini-sheet-actions">
                <button class="ini-btn-secondary" type="button" data-act="cancel">Cancelar</button>
                <button class="ini-btn-primary" type="button" data-act="apply">Aplicar</button>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(sheet);
        this._sheetElements.push(backdrop, sheet);

        requestAnimationFrame(() => {
            backdrop.classList.add('open');
            sheet.classList.add('open');
        });

        const opciones = [...sheet.querySelectorAll('.ini-audience-option')];
        const roleRows = [...sheet.querySelectorAll('.ini-audience-role')];
        const checkboxes = [...sheet.querySelectorAll('.ini-audience-role input')];

        const pintar = () => {
            opciones.forEach(op => {
                op.classList.toggle('selected', op.dataset.vis === vis);
            });
            checkboxes.forEach(cb => {
                cb.checked = roles.includes(cb.value);
            });
            roleRows.forEach(row => {
                row.classList.toggle('selected', roles.includes(row.dataset.rol));
            });
        };

        opciones.forEach(op => {
            op.addEventListener('click', () => {
                vis = op.dataset.vis;
                if (vis !== 'dirigido') roles = [];
                pintar();
            });
        });

        checkboxes.forEach(cb => {
            cb.addEventListener('change', () => {
                roles = checkboxes.filter(c => c.checked).map(c => c.value);
                vis = roles.length > 0 ? 'dirigido' : 'publico';
                pintar();
            });
        });

        pintar();

        const cerrar = () => {
            backdrop.classList.remove('open');
            sheet.classList.remove('open');
            setTimeout(() => {
                backdrop.remove();
                sheet.remove();
                this._sheetElements = this._sheetElements.filter(e => e !== backdrop && e !== sheet);
            }, 180);
        };

        sheet.querySelector('.ini-sheet-close').onclick = cerrar;
        sheet.querySelector('[data-act="cancel"]').onclick = cerrar;
        backdrop.onclick = cerrar;

        sheet.querySelector('[data-act="apply"]').onclick = () => {
            if (vis === 'dirigido' && roles.length === 0) {
                Toast.warning('Selecciona al menos un rol destinatario.');
                return;
            }
            const aplicar = () => {
                try { onApply?.(vis, vis === 'dirigido' ? roles : []); }
                finally { cerrar(); }
            };
            aplicar();
        };
    }

    // ── UTILIDADES ───────────────────────────────────────────────
    _skeletonHtml() {
        return appLoaderHtml();
    }

    // ── CALENDARIO (cumpleaños + festivos Colombia + días hábiles) ─
    /**
     * Calcula el domingo de Pascua para un año dado (algoritmo de Meeus/Jones/Butcher).
     */
    _pascua(anio) {
        const a = anio % 19;
        const b = Math.floor(anio / 100);
        const c = anio % 100;
        const d = Math.floor(b / 4);
        const e = b % 4;
        const f = Math.floor((b + 8) / 25);
        const g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4);
        const k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const mes = Math.floor((h + l - 7 * m + 114) / 31); // 1=ene
        const dia = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(anio, mes - 1, dia);
    }

    /**
     * Avanza una fecha al lunes siguiente si no es lunes (Ley Emiliani, Colombia).
     */
    _emiliani(d) {
        const dia = d.getDay(); // 0=dom
        if (dia === 1) return d;
        const diff = dia === 0 ? 1 : (8 - dia);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
    }

    /**
     * Retorna un Set con las fechas festivas de Colombia para el año dado
     * en formato 'YYYY-MM-DD'.
     */
    _festivosColombia(anio) {
        const fmtD = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const fijo  = (m, d)      => fmtD(new Date(anio, m - 1, d));
        const emili = (m, d)      => fmtD(this._emiliani(new Date(anio, m - 1, d)));
        const pascO = (offset)    => { const p = this._pascua(anio); return fmtD(new Date(p.getFullYear(), p.getMonth(), p.getDate() + offset)); };

        const festivos = new Set([
            // Fijos
            fijo(1, 1),   // Año Nuevo
            fijo(5, 1),   // Día del Trabajo
            fijo(7, 20),  // Independencia
            fijo(8, 7),   // Batalla de Boyacá
            fijo(12, 8),  // Inmaculada Concepción
            fijo(12, 25), // Navidad
            // Emiliani (trasladados al lunes)
            emili(1, 6),  // Reyes Magos
            emili(3, 19), // San José
            emili(6, 29), // San Pedro y San Pablo
            emili(8, 15), // Asunción de la Virgen
            emili(10,12), // Día de la Raza
            emili(11, 1), // Todos los Santos
            emili(11,11), // Independencia de Cartagena
            // Pascua y derivados
            pascO(-3),    // Jueves Santo
            pascO(-2),    // Viernes Santo
            pascO(39),    // Ascensión (trasladado lunes desde 1984)
            pascO(60),    // Corpus Christi (trasladado lunes)
            pascO(68),    // Sagrado Corazón (trasladado lunes)
        ]);
        return festivos;
    }

    _renderCumpleanos(container) {
        // Si el directorio aún no cargó, mostrar skeleton y reintentar al terminar
        if (!this._directorioLoaded) {
            container.innerHTML = appLoaderHtml();
            this._cargarDirectorio().then(() => {
                const tab = this.container?.querySelector('.tab-btn.active')?.dataset?.tab;
                if (tab === 'cumple') this._renderCumpleanos(container);
            });
            return;
        }

        const hoy = new Date();
        const mesActual = hoy.getMonth();
        const anioActual = hoy.getFullYear();
        let mesVista = mesActual;
        let anioVista = anioActual;

        const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        const DIAS  = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

        // Parsear fecha_nacimiento desde perfiles (formato YYYY-MM-DD prioritario)
        const personas = [];
        this._usersMap.forEach(u => {
            const rawFecha = u.cumpleanos || u.fecha_nacimiento || '';
            if (!rawFecha) return;
            const raw = String(rawFecha).trim();
            let dia = 0, mes = -1;
            const mISO = raw.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})/);
            const mDMY = raw.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
            const mDM  = raw.match(/^(\d{1,2})[-\/](\d{1,2})$/);
            if (mISO)      { mes = parseInt(mISO[2], 10) - 1; dia = parseInt(mISO[3], 10); }
            else if (mDMY) { dia = parseInt(mDMY[1], 10);     mes = parseInt(mDMY[2], 10) - 1; }
            else if (mDM)  { dia = parseInt(mDM[1], 10);      mes = parseInt(mDM[2], 10) - 1; }
            if (dia > 0 && mes >= 0 && mes <= 11) {
                personas.push({
                    nombre:  u.nombre || u.displayName || u.email || 'Colaborador',
                    fotoUrl: u.fotoUrl || u.foto_url || '',
                    email:   u.email || '',
                    dia, mes
                });
            }
        });
        personas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

        const render = () => {
            const festivos     = this._festivosColombia(anioVista);
            const primerDia    = new Date(anioVista, mesVista, 1).getDay();
            const diasEnMes    = new Date(anioVista, mesVista + 1, 0).getDate();
            const cumplesMes   = personas.filter(p => p.mes === mesVista);
            const esMesActual  = mesVista === mesActual && anioVista === anioActual;

            const porDia = {};
            cumplesMes.forEach(p => {
                if (!porDia[p.dia]) porDia[p.dia] = [];
                porDia[p.dia].push(p);
            });

            // Contadores de días hábiles del mes
            let diasHabilesMes = 0;
            for (let d = 1; d <= diasEnMes; d++) {
                const dow = new Date(anioVista, mesVista, d).getDay();
                const fKey = `${anioVista}-${String(mesVista+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
                if (dow !== 0 && dow !== 6 && !festivos.has(fKey)) diasHabilesMes++;
            }

            const celdas = [];
            for (let i = 0; i < primerDia; i++) celdas.push({ vacio: true });
            for (let d = 1; d <= diasEnMes; d++) {
                const dow   = new Date(anioVista, mesVista, d).getDay();
                const fKey  = `${anioVista}-${String(mesVista+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
                const esFestivo  = festivos.has(fKey);
                const esFindeSem = dow === 0 || dow === 6;
                const esHabil    = !esFindeSem && !esFestivo;
                const esHoy      = d === hoy.getDate() && esMesActual;
                // Pasado: antes de hoy en el mes actual, o mes anterior al actual
                const esPasado   = !esHoy && (
                    esMesActual ? d < hoy.getDate()
                    : (anioVista < anioActual || (anioVista === anioActual && mesVista < mesActual))
                );
                celdas.push({ dia: d, dow, esHoy, esPasado, esFestivo, esFindeSem, esHabil, cumples: porDia[d] || [] });
            }

            const proximos = cumplesMes
                .filter(p => esMesActual ? p.dia >= hoy.getDate() : true)
                .sort((a, b) => a.dia - b.dia);

            const tituloLista = esMesActual ? 'Próximos cumpleaños' : `Cumpleaños en ${MESES[mesVista]}`;
            const totalConCumple = personas.length;

            const html = `
                <div class="ini-cumple-wrap">
                    <div class="ini-cal-header">
                        <button class="ini-cal-nav" id="ini-cal-prev" aria-label="Mes anterior">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5">
                                <polyline points="15 18 9 12 15 6"/>
                            </svg>
                        </button>
                        <div style="text-align:center">
                            <span class="ini-cal-title">${MESES[mesVista]} ${anioVista}</span>
                            <div style="font-size:11px;color:#94a3b8;margin-top:2px">
                                ${diasHabilesMes} día${diasHabilesMes !== 1 ? 's' : ''} hábil${diasHabilesMes !== 1 ? 'es' : ''}
                                ${totalConCumple > 0 ? ` · ${cumplesMes.length} cumpleaños` : ''}
                            </div>
                        </div>
                        <button class="ini-cal-nav" id="ini-cal-next" aria-label="Mes siguiente">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5">
                                <polyline points="9 18 15 12 9 6"/>
                            </svg>
                        </button>
                    </div>

                    <div class="ini-cal-grid">
                        ${DIAS.map((d, i) => `<div class="ini-cal-dow${i === 0 || i === 6 ? ' ini-cal-dow-finde' : ''}">${d}</div>`).join('')}
                        ${celdas.map(c => {
                            if (c.vacio) return `<div class="ini-cal-cell ini-cal-empty"></div>`;
                            const tieneCumple = c.cumples.length > 0;

                            const clases = [
                                'ini-cal-cell',
                                c.esHoy      ? 'ini-cal-today'   : '',
                                c.esPasado   ? 'ini-cal-pasado'  : '',
                                c.esFestivo  ? 'ini-cal-festivo' : '',
                                c.esFindeSem ? 'ini-cal-finde'   : '',
                                tieneCumple  ? 'ini-cal-has-cumple' : '',
                            ].filter(Boolean).join(' ');

                            return `
                                <div class="${clases}" data-dia="${c.dia}" data-festivo="${c.esFestivo ? '1' : ''}" data-hoy="${c.esHoy ? '1' : ''}" data-cumples="${this._esc(c.cumples.map(p => p.nombre).join('|'))}">
                                    <span class="ini-cal-num">${c.dia}</span>
                                </div>`;
                        }).join('')}
                    </div>

                    ${proximos.length > 0 ? `
                        <div class="ini-cumple-list-title">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f43f5e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/>
                                <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/>
                                <path d="M2 21h20"/>
                                <line x1="7" y1="8" x2="7" y2="11"/>
                                <line x1="12" y1="8" x2="12" y2="11"/>
                                <line x1="17" y1="8" x2="17" y2="11"/>
                            </svg>
                            ${tituloLista}
                        </div>
                        <div class="ini-cumple-list">
                            ${proximos.map(p => {
                                const ini = this._initials(p.nombre);
                                const esHoyLocal = esMesActual && p.dia === hoy.getDate();
                                const avatarC = p.fotoUrl
                                    ? `<img src="${this._esc(p.fotoUrl)}" class="ini-cumple-ava" alt="${this._esc(p.nombre)}"
                                           onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                                       <div class="ini-cumple-ava ini-cumple-ini" style="display:none">${this._esc(ini)}</div>`
                                    : `<div class="ini-cumple-ava ini-cumple-ini">${this._esc(ini)}</div>`;
                                return `
                                    <div class="ini-cumple-item${esHoyLocal ? ' ini-cumple-hoy' : ''}">
                                        <div class="ini-cumple-ava-wrap">${avatarC}</div>
                                        <div class="ini-cumple-info">
                                            <span class="ini-cumple-nombre">${this._esc(p.nombre)}</span>
                                            <span class="ini-cumple-fecha">
                                                ${esHoyLocal ? '¡Hoy es su cumpleaños!' : `${p.dia} de ${MESES[p.mes]}`}
                                            </span>
                                        </div>
                                        ${esHoyLocal ? `<div class="ini-cumple-cake"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#f43f5e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><line x1="7" y1="8" x2="7" y2="11"/><line x1="12" y1="8" x2="12" y2="11"/><line x1="17" y1="8" x2="17" y2="11"/></svg></div>` : ''}
                                    </div>`;
                            }).join('')}
                        </div>
                    ` : ''}
                </div>
            `;

            container.innerHTML = html;

            // ── Selección de día + tooltip de badge ──────────────────────────
            let _selectedCell = null;
            let _tooltipEl = null;
            let _tooltipTimer = null;

            const _removeTooltip = () => {
                if (_tooltipTimer) { clearTimeout(_tooltipTimer); _tooltipTimer = null; }
                _tooltipEl?.remove();
                _tooltipEl = null;
            };

            const _showTooltip = (cell) => {
                _removeTooltip();

                const esHoy     = cell.dataset.hoy === '1';
                const esFestivo = cell.dataset.festivo === '1';
                const cumples   = (cell.dataset.cumples || '').split('|').filter(Boolean);

                // Solo mostrar tooltip si hay algo que informar
                if (!esHoy && !esFestivo && cumples.length === 0) return;

                const dia       = cell.dataset.dia;
                const nombreDia = DIAS[new Date(anioVista, mesVista, parseInt(dia)).getDay()];

                const filas = [];
                if (esHoy)
                    filas.push(`<div class="ini-cal-tip-row"><span>Hoy · ${nombreDia} ${dia} de ${MESES[mesVista]}</span></div>`);
                if (esFestivo)
                    filas.push(`<div class="ini-cal-tip-row ini-cal-tip-festivo"><span>Festivo</span></div>`);
                cumples.forEach(n =>
                    filas.push(`<div class="ini-cal-tip-row ini-cal-tip-cumple"><span>${n}</span></div>`)
                );

                const tip = document.createElement('div');
                tip.className = 'ini-cal-tooltip';
                tip.innerHTML = filas.join('');

                // Montar oculto para leer dimensiones reales sin rAF
                tip.style.visibility = 'hidden';
                document.body.appendChild(tip);
                _tooltipEl = tip;

                // Dimensiones reales (position:fixed no genera reflow del resto)
                const cellRect = cell.getBoundingClientRect();
                const tipW = tip.offsetWidth;
                const tipH = tip.offsetHeight;

                // Centro de la celda en el viewport
                const cellCX = cellRect.left + cellRect.width / 2;

                // Centrar el tooltip sobre la celda, con límites laterales
                let left = cellCX - tipW / 2;
                left = Math.max(8, Math.min(left, window.innerWidth - tipW - 8));

                // La flecha apunta al centro de la celda
                const arrowLeft = Math.max(10, Math.min(cellCX - left, tipW - 10));

                // Arriba o abajo según espacio disponible
                let top;
                if (cellRect.top >= tipH + 12) {
                    top = cellRect.top - tipH - 8;
                    tip.classList.remove('ini-cal-tooltip--below');
                } else {
                    top = cellRect.bottom + 8;
                    tip.classList.add('ini-cal-tooltip--below');
                }

                tip.style.setProperty('--arrow-left', `${arrowLeft}px`);
                tip.style.left = `${left}px`;
                tip.style.top  = `${top}px`;
                tip.style.visibility = 'visible';

                // Auto-cerrar en 3s con fade-out
                _tooltipTimer = setTimeout(() => {
                    if (_tooltipEl !== tip) return;
                    tip.style.animation = 'tooltipFadeOut 0.25s ease forwards';
                    setTimeout(() => {
                        if (_tooltipEl === tip) _removeTooltip();
                    }, 240);
                }, 3000);
            };

            container.querySelector('.ini-cal-grid')?.addEventListener('click', (e) => {
                const cell = e.target.closest('.ini-cal-cell:not(.ini-cal-empty)');
                if (!cell) { _removeTooltip(); return; }

                // Segunda tap en la misma celda: deseleccionar
                if (_selectedCell === cell) {
                    cell.classList.remove('ini-cal-selected');
                    _selectedCell = null;
                    _removeTooltip();
                    return;
                }

                // Cambiar selección
                _selectedCell?.classList.remove('ini-cal-selected');
                cell.classList.add('ini-cal-selected');
                _selectedCell = cell;

                _showTooltip(cell);
            });

            container.querySelector('#ini-cal-prev')?.addEventListener('click', () => {
                _removeTooltip();
                _selectedCell?.classList.remove('ini-cal-selected');
                _selectedCell = null;
                mesVista--;
                if (mesVista < 0) { mesVista = 11; anioVista--; }
                render();
            });
            container.querySelector('#ini-cal-next')?.addEventListener('click', () => {
                _removeTooltip();
                _selectedCell?.classList.remove('ini-cal-selected');
                _selectedCell = null;
                mesVista++;
                if (mesVista > 11) { mesVista = 0; anioVista++; }
                render();
            });
        };

        render();
    }

    _initials(name) {
        const parts = String(name || '').split(' ').filter(Boolean);
        if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
        return String(name || '').slice(0, 2).toUpperCase();
    }

    _reaccionLabel(tipo) {
        return REACCIONES_MAP[tipo]?.label || 'Reaccionar';
    }

    _formatearTexto(text) {
        if (!text) return '';
        const escaped = this._esc(text);
        // Autodetectar URLs simples
        return escaped.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    }

    _tiempo(fechaIso) {
        if (!fechaIso) return '';
        const d = new Date(fechaIso);
        if (isNaN(d.getTime())) return '';
        const diff = Date.now() - d.getTime();
        const min = Math.floor(diff / 60000);
        if (min < 1) return 'ahora';
        if (min < 60) return `hace ${min} min`;
        const h = Math.floor(min / 60);
        if (h < 24) return `hace ${h} h`;
        const dias = Math.floor(h / 24);
        if (dias < 7) return `hace ${dias} d`;
        return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
    }

    _esc(text) {
        return String(text || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    _cerrarTodosPickers() {
        this._openPickers.forEach(p => p.close());
        this._openPickers = [];
        this.container?.querySelectorAll('.ini-react-picker, .ini-options-menu').forEach(el => el.remove());
    }

    _cerrarPickersYCerrar(e) {
        if (!e.target.closest('.ini-react-picker') &&
            !e.target.closest('.ini-options-menu') &&
            !e.target.closest('[data-act="react"]') &&
            !e.target.closest('.ini-post-options')) {
            this._cerrarTodosPickers();
        }
    }

    onReattach() {
        if (this._mounted) {
            this._refrescarTabActiva();
        }
    }

    unmount() {
        this._mounted = false;
        this._sheetElements.forEach(el => el?.remove());
        this._sheetElements = [];
        this._cerrarTodosPickers();
        this.container = null;
        this._postsNoticias = [];
        this._noticiasLoaded = false;
    }
}
