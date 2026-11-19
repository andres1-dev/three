/**
 * ============================================================================
 * diag-overlay.js — Entorno de diagnóstico de encabezados (iOS 27 / PWA)
 * ============================================================================
 *
 * INERTE POR DEFECTO. No modifica nada hasta que se activa con un gesto.
 *
 * ACTIVACIÓN EN LA PWA INSTALADA (sin Mac, sin cable):
 *   Tocar 4 veces seguidas el TÍTULO del encabezado (el texto, ej. «Archivo»)
 *   dentro de 1.5 s. Se abre el panel de diagnóstico.
 *   Para cerrarlo: botón «Cerrar» o 4 toques otra vez.
 *
 * QUÉ PERMITE:
 *   1. Medir geometría y estilos computados reales de cada encabezado.
 *   2. Detectar desplazamientos subpíxel (rect.top con fracción ≠ 0), que es
 *      la firma típica de un texto rasterizado fuera de la retícula de píxeles.
 *   3. Forzar un repintado controlado: si al repintar el texto vuelve a verse
 *      nítido, el defecto es rasterizado obsoleto (WebKit), NO una capa del SO.
 *   4. Probar variantes A/B de una sola propiedad cada una, para aislar la
 *      causa sin tocar el CSS de producción.
 *
 * Todas las variantes se aplican con un <style id="diag-ab"> inyectado y se
 * retiran con «Quitar variante». No quedan en el proyecto.
 * ============================================================================
 */
(() => {
    'use strict';

    const VERSION = '1.0';
    const TAPS_NEEDED = 4;
    const TAP_WINDOW_MS = 1500;
    const STYLE_ID = 'diag-ab';
    const Z = 2147483000;

    let taps = [];
    let panel = null;
    let activeVariant = null;

    /* ── Variantes A/B: UNA sola propiedad por variante ─────────────────── */
    const VARIANTS = {
        nosmooth: {
            label: 'scroll-behavior: auto',
            hint: 'Descarta el scroll suave (offsets fraccionarios del scroller)',
            css: '.app-viewport{scroll-behavior:auto!important}'
        },
        static: {
            label: 'header static',
            hint: 'Elimina sticky. Si con esto NO se difumina, el layer sticky es causal',
            css: '.page-header,.profile-header{position:static!important}'
        },
        layer: {
            label: 'header translateZ(0)',
            hint: 'Promueve el header a capa propia (rasterizado estable)',
            css: '.page-header,.profile-header{transform:translateZ(0)!important;will-change:transform!important}'
        },
        textlayer: {
            label: 'texto translateZ(0)',
            hint: 'Promueve solo el texto del título',
            css: '.page-title{transform:translateZ(0)!important;backface-visibility:hidden!important}'
        },
        containment: {
            label: 'header contain: paint',
            hint: 'Aísla el pintado del header del resto del módulo',
            css: '.page-header,.profile-header{contain:paint!important}'
        },
        smoothfont: {
            label: 'font-smoothing: auto',
            hint: 'Descarta el suavizado de fuente forzado',
            css: '.page-title{-webkit-font-smoothing:auto!important;-moz-osx-font-smoothing:auto!important;text-rendering:auto!important}'
        },
        opaque: {
            label: 'header 100% opaco',
            hint: 'Fondo blanco puro + borde sólido, sin alfa',
            css: '.page-header,.profile-header{background:#fff!important;border-bottom-color:#e2e8f0!important;box-shadow:none!important}'
        },
        push60: {
            label: 'empujar 60px',
            hint: 'Si con esto queda nítido, la banda superior del SO es la causa',
            css: '.app-container{padding-top:60px!important}'
        }
    };

    /* ── Utilidades ─────────────────────────────────────────────────────── */

    const px = (n) => Math.round(n * 100) / 100;
    const frac = (n) => Math.round((n - Math.floor(n)) * 1000) / 1000;

    function label(el) {
        if (!el || el.nodeType !== 1) return String(el);
        let s = el.tagName.toLowerCase();
        if (el.id) s += '#' + el.id;
        if (el.classList?.length) s += '.' + [...el.classList].slice(0, 3).join('.');
        return s;
    }

    function rect(el) {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
            x: px(r.x), y: px(r.y), w: px(r.width), h: px(r.height),
            top: px(r.top), bottom: px(r.bottom),
            fraccionY: frac(r.top), fraccionX: frac(r.x)
        };
    }

    function insets() {
        const mk = (p) => {
            const d = document.createElement('div');
            d.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;';
            d.style.paddingTop = `env(safe-area-inset-${p})`;
            document.documentElement.appendChild(d);
            const v = parseFloat(getComputedStyle(d).paddingTop) || 0;
            d.remove();
            return v;
        };
        return { top: mk('top'), bottom: mk('bottom') };
    }

    function displayMode() {
        const m = (q) => { try { return matchMedia(q).matches; } catch (_) { return null; } };
        return {
            standalone: navigator.standalone === true,
            'standalone()': m('(display-mode: standalone)'),
            browser: m('(display-mode: browser)'),
            fullscreen: m('(display-mode: fullscreen)')
        };
    }

    function headerRecord(el) {
        const cs = getComputedStyle(el);
        const title = el.querySelector('.page-title, .profile-title');
        const tcs = title ? getComputedStyle(title) : null;
        const r = rect(el);
        const tr = rect(title);
        const vp = document.getElementById('module-viewport');
        const shell = document.querySelector('.app-shell, .app-container');

        const chain = [];
        let n = el.parentElement;
        let d = 0;
        while (n && n.nodeType === 1 && d < 12) {
            const s = getComputedStyle(n);
            const marks = [];
            if (s.transform !== 'none') marks.push('transform');
            if (s.filter !== 'none') marks.push('filter');
            if (s.backdropFilter && s.backdropFilter !== 'none') marks.push('backdrop-filter');
            if (parseFloat(s.opacity) < 1) marks.push('opacity');
            if (s.willChange !== 'auto') marks.push('will-change');
            if (s.contain !== 'none') marks.push('contain:' + s.contain);
            if (s.isolation === 'isolate') marks.push('isolation');
            if (s.zIndex !== 'auto') marks.push('z:' + s.zIndex);
            if (s.overflow !== 'visible') marks.push('overflow');
            if (s.position !== 'static') marks.push(s.position);
            chain.push({ node: label(n), marks, overflowY: s.overflowY });
            n = n.parentElement;
            d++;
        }

        return {
            ruta: location.hash || '#apps',
            header: label(el),
            headerRect: r,
            tituloRect: tr,
            position: cs.position,
            top: cs.top,
            zIndex: cs.zIndex,
            height: cs.height,
            background: cs.backgroundColor,
            borderBottom: cs.borderBottomWidth + ' ' + cs.borderBottomColor,
            transform: cs.transform,
            filter: cs.filter,
            backdropFilter: cs.backdropFilter || 'none',
            opacity: cs.opacity,
            willChange: cs.willChange,
            contain: cs.contain,
            isolation: cs.isolation,
            overflow: cs.overflow,
            titulo: {
                texto: title ? title.textContent.trim() : null,
                fontSize: tcs?.fontSize,
                fontWeight: tcs?.fontWeight,
                lineHeight: tcs?.lineHeight,
                letterSpacing: tcs?.letterSpacing,
                fontFamily: tcs?.fontFamily,
                fontSmoothing: tcs?.webkitFontSmoothing,
                textRendering: tcs?.textRendering,
                color: tcs?.color,
                transform: tcs?.transform
            },
            scroller: vp ? {
                scrollTop: px(vp.scrollTop),
                scrollTopFraccion: frac(vp.scrollTop),
                scrollBehavior: getComputedStyle(vp).scrollBehavior,
                scrollHeight: vp.scrollHeight,
                clientHeight: vp.clientHeight
            } : null,
            shell: shell ? {
                paddingTop: getComputedStyle(shell).paddingTop,
                height: getComputedStyle(shell).height
            } : null,
            geometria: {
                headerY: r ? r.top : null,
                headerYFraccion: r ? r.fraccionY : null,
                tituloY: tr ? tr.top : null,
                tituloYFraccion: tr ? tr.fraccionY : null
            },
            ancestros: chain
        };
    }

    function currentRecords() {
        return [...document.querySelectorAll('.page-header, .profile-header')]
            .filter(el => el.getBoundingClientRect().height > 0)
            .map(headerRecord);
    }

    function environment() {
        const vp = document.getElementById('module-viewport');
        const shell = document.querySelector('.app-shell, .app-container');
        return {
            version: VERSION,
            ua: navigator.userAgent,
            displayMode: displayMode(),
            dpr: devicePixelRatio,
            innerWidth, innerHeight,
            visualViewport: window.visualViewport ? {
                width: px(visualViewport.width),
                height: px(visualViewport.height),
                offsetTop: px(visualViewport.offsetTop),
                scale: visualViewport.scale
            } : null,
            safeArea: insets(),
            meta: {
                viewport: document.querySelector('meta[name="viewport"]')?.content || null,
                statusBar: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content || null,
                themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content)
            },
            shell: shell ? {
                paddingTop: getComputedStyle(shell).paddingTop,
                height: getComputedStyle(shell).height,
                rect: rect(shell)
            } : null,
            viewport: vp ? {
                rect: rect(vp),
                scrollTop: px(vp.scrollTop),
                scrollBehavior: getComputedStyle(vp).scrollBehavior
            } : null,
            fuentes: document.fonts ? document.fonts.status : 'n/d'
        };
    }

    /* ── Acciones de diagnóstico ────────────────────────────────────────── */

    /**
     * Repintado controlado. Si el título vuelve a verse nítido tras esto,
     * el defecto es una textura rasterizada obsoleta retenida por WebKit.
     * No se usa como solución: solo como discriminador de causa.
     *
     * Se fuerza un ciclo completo de capa (crear → destruir) sobre cada
     * encabezado visible, sin tocar layout, tamaño ni posición final.
     */
    function forceRepaint() {
        const headers = [...document.querySelectorAll('.page-header, .profile-header')]
            .filter(el => el.getBoundingClientRect().height > 0);
        const before = currentRecords();

        for (const el of headers) {
            el.style.setProperty('will-change', 'transform', 'important');
            el.style.setProperty('transform', 'translateZ(0)', 'important');
        }
        // Forzar cálculo de estilo + capa en este frame
        void document.body.offsetHeight;

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                for (const el of headers) {
                    el.style.removeProperty('will-change');
                    el.style.removeProperty('transform');
                }
                void document.body.offsetHeight;
            });
        });

        return before;
    }

    function applyVariant(key) {
        removeVariant();
        const v = VARIANTS[key];
        if (!v) return null;
        const st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = v.css;
        document.head.appendChild(st);
        activeVariant = key;
        renderStatus();
        return key;
    }

    function removeVariant() {
        document.getElementById(STYLE_ID)?.remove();
        activeVariant = null;
        renderStatus();
    }

    /* ── Panel ──────────────────────────────────────────────────────────── */

    function h(tag, attrs = {}, html = '') {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) {
            if (k === 'style') el.style.cssText = v;
            else if (k === 'class') el.className = v;
            else el.setAttribute(k, v);
        }
        if (html) el.innerHTML = html;
        return el;
    }

    function renderStatus() {
        const s = panel?.querySelector('#diag-status');
        if (!s) return;
        s.textContent = activeVariant
            ? `Variante activa: ${VARIANTS[activeVariant].label}`
            : 'Sin variante activa';
        s.style.color = activeVariant ? '#b45309' : '#64748b';
    }

    function buildPanel() {
        const root = h('div', {
            style: `position:fixed;inset:0;z-index:${Z};background:#0f172a;color:#e2e8f0;` +
                   'font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;' +
                   'display:flex;flex-direction:column;overflow:hidden;' +
                   '-webkit-overflow-scrolling:auto;'
        });

        const bar = h('div', {
            style: 'display:flex;align-items:center;gap:8px;padding:10px 12px;' +
                   'padding-top:calc(env(safe-area-inset-top) + 10px);' +
                   'background:#111c34;border-bottom:1px solid #1e293b;flex-shrink:0;'
        });
        bar.appendChild(h('strong', { style: 'font-size:13px;color:#fff;flex:1' }, 'Diagnóstico · Encabezados'));
        bar.appendChild(h('span', { style: 'font-size:10px;color:#64748b;margin-right:6px' }, 'v' + VERSION));
        const close = h('button', {
            style: 'background:#1e293b;color:#e2e8f0;border:0;border-radius:8px;padding:6px 10px;font-size:12px'
        }, 'Cerrar');
        close.onclick = () => toggle(false);
        bar.appendChild(close);
        root.appendChild(bar);

        const body = h('div', { style: 'flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px' });

        const status = h('div', {
            id: 'diag-status',
            style: 'font-weight:600;font-size:12px;color:#64748b'
        }, 'Sin variante activa');
        body.appendChild(status);

        /* Acciones base */
        const actions = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px' });
        const mkBtn = (txt, fn, bg = '#2563eb') => {
            const b = h('button', {
                style: `background:${bg};color:#fff;border:0;border-radius:8px;padding:9px 12px;font-size:12px;font-weight:600`
            }, txt);
            b.onclick = fn;
            return b;
        };

        actions.appendChild(mkBtn('Capturar', () => { dump('captura'); }));
        actions.appendChild(mkBtn('Repintar', () => {
            forceRepaint();
            setTimeout(() => dump('tras-repintar'), 120);
            setHint('¿El título volvió a verse nítido? Si sí: rasterizado obsoleto (WebKit). Si no: capa del sistema o tipografía.');
        }, '#0f766e'));
        actions.appendChild(mkBtn('Quitar variante', () => removeVariant(), '#475569'));
        actions.appendChild(mkBtn('Copiar JSON', () => copyAll(), '#7c3aed'));
        body.appendChild(actions);

        const hint = h('div', {
            id: 'diag-hint',
            style: 'font-size:11px;color:#94a3b8;background:#111c34;border:1px solid #1e293b;border-radius:8px;padding:8px;min-height:34px'
        }, 'Toca «Capturar» para leer el encabezado actual.');
        body.appendChild(hint);

        /* Variantes A/B */
        body.appendChild(h('div', { style: 'font-size:11px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:.06em' }, 'Variantes A/B (una propiedad)'));
        for (const [key, v] of Object.entries(VARIANTS)) {
            const row = h('div', {
                style: 'display:flex;align-items:center;gap:10px;background:#111c34;border:1px solid #1e293b;border-radius:10px;padding:9px 10px'
            });
            const info = h('div', { style: 'flex:1;min-width:0' });
            info.appendChild(h('div', { style: 'font-weight:700;color:#e2e8f0;font-size:12px' }, v.label));
            info.appendChild(h('div', { style: 'font-size:10.5px;color:#64748b;margin-top:2px' }, v.hint));
            row.appendChild(info);
            const b = h('button', {
                style: 'background:#1e293b;color:#93c5fd;border:0;border-radius:7px;padding:7px 10px;font-size:11px;font-weight:700;flex-shrink:0'
            }, 'Aplicar');
            b.onclick = () => {
                applyVariant(key);
                setHint(`Aplicada «${v.label}». Ahora reproduce el caso (entrar/salir de la subvista) y observa el encabezado.`);
            };
            row.appendChild(b);
            body.appendChild(row);
        }

        /* Salida */
        const out = h('textarea', {
            id: 'diag-out',
            readonly: 'readonly',
            style: 'width:100%;height:180px;background:#0b1220;color:#93c5fd;border:1px solid #1e293b;' +
                   'border-radius:8px;padding:8px;font:10.5px/1.4 ui-monospace,Menlo,monospace;' +
                   'box-sizing:border-box;resize:vertical;flex-shrink:0'
        });
        body.appendChild(out);

        root.appendChild(body);

        /* Guardar referencias */
        root._setHint = (t) => { hint.textContent = t; };
        root._dump = (tag) => {
            const data = { tag, cuando: new Date().toISOString(), entorno: environment(), encabezados: currentRecords() };
            out.value = JSON.stringify(data, null, 2);
            out.scrollTop = 0;
            return data;
        };
        root._copyAll = () => {
            const data = { cuando: new Date().toISOString(), variante: activeVariant, entorno: environment(), encabezados: currentRecords() };
            const txt = JSON.stringify(data, null, 2);
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(txt)
                    .then(() => setHint('JSON copiado al portapapeles. Pégalo en el chat.'))
                    .catch(() => setHint('No se pudo copiar. Mantén pulsado el cuadro de salida para copiar.'));
            } else {
                setHint('Sin API de portapapeles. Mantén pulsado el cuadro de salida.');
            }
            return txt;
        };

        return root;
    }

    let dump = () => {};
    let copyAll = () => {};
    let setHint = () => {};

    function toggle(force) {
        const open = force !== undefined ? force : !panel;
        if (open && !panel) {
            panel = buildPanel();
            dump = (tag) => panel._dump(tag);
            copyAll = () => panel._copyAll();
            setHint = (t) => panel._setHint(t);
            document.body.appendChild(panel);
            renderStatus();
            dump('apertura');
        } else if (!open && panel) {
            panel.remove();
            panel = null;
            removeVariant();
        }
        taps = [];
    }

    /* ── Gesto de activación: 4 toques en el título ─────────────────────── */

    /**
     * El título tiene `pointer-events: none` (base.css), así que el evento
     * llega al `.page-header`. Se valida que el toque caiga dentro del rect
     * del título y que no sea sobre un botón del header.
     */
    function isTitleTap(e) {
        if (e.target.closest?.('button, a, input, select, textarea, [role="button"]')) return false;
        const header = e.target.closest?.('.page-header, .profile-header');
        if (!header) return false;
        const title = header.querySelector('.page-title, .profile-title');
        if (!title) return false;
        const r = title.getBoundingClientRect();
        const x = e.clientX, y = e.clientY;
        return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8;
    }

    document.addEventListener('pointerdown', (e) => {
        if (!isTitleTap(e)) return;

        const now = Date.now();
        taps = taps.filter(t => now - t < TAP_WINDOW_MS);
        taps.push(now);

        if (taps.length >= TAPS_NEEDED) {
            taps = [];
            toggle();
        }
    }, { passive: true, capture: true });

    /* Exposición opcional desde consola (si hay Mac conectado) */
    window.__diagOverlay = {
        open: () => toggle(true),
        close: () => toggle(false),
        env: environment,
        headers: currentRecords,
        repaint: forceRepaint,
        variant: applyVariant,
        off: removeVariant,
        variants: VARIANTS
    };

    // Sin log en consola: el overlay se abre con 4 toques sobre el título
    // (o desde la consola con __diagOverlay.open()).
})();
