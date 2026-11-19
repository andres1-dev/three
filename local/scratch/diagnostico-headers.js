/**
 * ============================================================================
 * DIAGNÓSTICO DE ENCABEZADOS — TDM PWA (iOS 27, modo standalone)
 * ============================================================================
 *
 * HERRAMIENTA DE SOLO LECTURA. No modifica estilos, no altera el DOM de
 * producción y no registra rutas. Solo lee estilos computados y devuelve un
 * informe de la cadena real de ancestros de cada encabezado.
 *
 * CÓMO USARLA EN LA PWA INSTALADA (dispositivo real):
 *   1. Conectar el iPhone al Mac por cable.
 *   2. Safari (Mac) → menú «Desarrollar» → [nombre del iPhone] → «TDM».
 *      (La PWA instalada aparece como página inspeccionable propia.)
 *   3. Pegar TODO este archivo en la consola y pulsar Enter.
 *   4. Ejecutar:  await __diag.sweep()
 *      Recorre todos los módulos, monta cada uno y registra su encabezado.
 *   5. Ejecutar:  __diag.copy()
 *      Copia el JSON completo al portapapeles para pegarlo en el informe.
 *
 * COMANDOS:
 *   __diag.env()        → entorno (standalone, display-mode, viewport, insets)
 *   __diag.current()    → encabezados del módulo visible ahora mismo
 *   __diag.sweep()      → recorre todos los módulos con el Router real
 *   __diag.copy()       → copia el último informe en JSON
 *   __diag.clear()      → limpia el informe acumulado
 *
 * NOTA: JavaScript NO puede leer las capas internas del compositor de WebKit.
 * Este informe mide geometría, estilos computados y contexto de apilamiento,
 * que es lo que sí es observable desde la página.
 * ============================================================================
 */
(() => {
    'use strict';

    /* ── Propiedades que crean contexto de apilamiento / capa / bloque contenedor ── */
    const TRACKED_PROPS = [
        'position', 'top', 'right', 'bottom', 'left',
        'z-index', 'display', 'overflow', 'overflow-x', 'overflow-y',
        'transform', 'translate', 'rotate', 'scale',
        'filter', 'backdrop-filter', 'opacity',
        'will-change', 'isolation', 'contain', 'content-visibility',
        'mix-blend-mode', 'clip-path', 'mask-image', 'perspective',
        'animation-name', 'transition-property',
        'background-color', 'background-image',
        'border-bottom-width', 'box-shadow',
        'height', 'min-height', 'max-height',
        'padding-top', 'margin-top',
        'font-size', 'font-weight', 'letter-spacing', 'line-height',
        '-webkit-font-smoothing', 'text-rendering',
        'color', 'font-family'
    ];

    /* Atributos de identidad para clasificar el encabezado */
    const HEADER_SELECTOR = [
        '.page-header',
        '.profile-header',
        '.feed-header',
        '.chat-profile-header',
        '.tabs-header'
    ].join(',');

    const state = {
        reports: [],
        last: null
    };

    /* ──────────────────────────────────────────────────────────────────────
       Utilidades
       ────────────────────────────────────────────────────────────────────── */

    const px = (n) => (Math.round(n * 100) / 100);

    function rectOf(el) {
        if (!el || !el.getBoundingClientRect) return null;
        const r = el.getBoundingClientRect();
        return {
            x: px(r.x), y: px(r.y),
            width: px(r.width), height: px(r.height),
            top: px(r.top), bottom: px(r.bottom),
            left: px(r.left), right: px(r.right)
        };
    }

    function stylesOf(el, props = TRACKED_PROPS) {
        const cs = getComputedStyle(el);
        const out = {};
        for (const p of props) {
            const v = cs.getPropertyValue(p);
            if (v !== '' && v !== 'none' && v !== 'normal' && v !== 'auto' &&
                v !== '0px' && v !== 'visible' && v !== 'static' &&
                v !== 'rgba(0, 0, 0, 0)') {
                out[p] = v;
            }
        }
        return out;
    }

    /** Rasgos que, según la hipótesis H3, crean capa o contexto. */
    function flags(st) {
        const f = [];
        if (st['transform'] && st['transform'] !== 'none') f.push('transform');
        if (st['translate'] && st['translate'] !== 'none') f.push('translate');
        if (st['scale'] && st['scale'] !== 'none') f.push('scale');
        if (st['filter']) f.push('filter');
        if (st['backdrop-filter']) f.push('backdrop-filter');
        if (st['opacity'] && parseFloat(st['opacity']) < 1) f.push('opacity<1');
        if (st['will-change']) f.push('will-change');
        if (st['isolation'] === 'isolate') f.push('isolation');
        if (st['contain'] && st['contain'] !== 'none') f.push('contain:' + st['contain']);
        if (st['content-visibility']) f.push('content-visibility');
        if (st['mix-blend-mode'] && st['mix-blend-mode'] !== 'normal') f.push('mix-blend:' + st['mix-blend-mode']);
        if (st['clip-path']) f.push('clip-path');
        if (st['mask-image']) f.push('mask-image');
        if (st['perspective']) f.push('perspective');
        if (st['z-index'] && st['z-index'] !== 'auto') f.push('z-index:' + st['z-index']);
        if (st['position'] && st['position'] !== 'static') f.push('position:' + st['position']);
        if (st['overflow'] && st['overflow'] !== 'visible') f.push('overflow:' + st['overflow']);
        return f;
    }

    function label(el) {
        if (!el || el.nodeType !== 1) return String(el);
        let s = el.tagName.toLowerCase();
        if (el.id) s += '#' + el.id;
        if (el.classList && el.classList.length) {
            s += '.' + [...el.classList].slice(0, 4).join('.');
        }
        return s;
    }

    /** Cadena de ancestros hasta <html>, con estilos y rect. */
    function chainOf(el) {
        const chain = [];
        let node = el;
        let depth = 0;
        while (node && node.nodeType === 1 && depth < 40) {
            const cs = getComputedStyle(node);
            chain.push({
                depth,
                node: label(node),
                rect: rectOf(node),
                position: cs.position,
                display: cs.display,
                overflow: cs.overflow,
                zIndex: cs.zIndex,
                flags: flags(stylesOf(node)),
                scroller: (cs.overflowY === 'auto' || cs.overflowY === 'scroll') ? true : undefined
            });
            node = node.parentElement;
            depth++;
        }
        return chain;
    }

    /* ──────────────────────────────────────────────────────────────────────
       Entorno: standalone, display-mode, viewport y áreas seguras
       ────────────────────────────────────────────────────────────────────── */

    function insetProbe() {
        const mk = (prop) => {
            const d = document.createElement('div');
            d.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;' +
                              'pointer-events:none;visibility:hidden;z-index:-1;';
            d.style.paddingTop = `env(safe-area-inset-${prop})`;
            document.documentElement.appendChild(d);
            const v = parseFloat(getComputedStyle(d).paddingTop) || 0;
            d.remove();
            return px(v);
        };
        return { top: mk('top'), bottom: mk('bottom'), left: mk('left'), right: mk('right') };
    }

    function env() {
        const mm = (q) => {
            try { return window.matchMedia(q).matches; } catch (_) { return null; }
        };
        const vv = window.visualViewport;
        const shell = document.querySelector('.app-shell, .app-container');
        const viewport = document.getElementById('module-viewport');

        return {
            capturedAt: new Date().toISOString(),
            userAgent: navigator.userAgent,
            platform: navigator.platform || '',
            standalone: {
                'navigator.standalone': navigator.standalone === true,
                'display-mode: standalone': mm('(display-mode: standalone)'),
                'display-mode: browser': mm('(display-mode: browser)'),
                'display-mode: fullscreen': mm('(display-mode: fullscreen)'),
                'display-mode: minimal-ui': mm('(display-mode: minimal-ui)')
            },
            devicePixelRatio: window.devicePixelRatio,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            outerWidth: window.outerWidth,
            outerHeight: window.outerHeight,
            documentElementClientWidth: document.documentElement.clientWidth,
            documentElementClientHeight: document.documentElement.clientHeight,
            scrollY: window.scrollY,
            visualViewport: vv ? {
                width: px(vv.width), height: px(vv.height),
                offsetTop: px(vv.offsetTop), offsetLeft: px(vv.offsetLeft),
                pageTop: px(vv.pageTop), scale: vv.scale
            } : null,
            safeAreaInsets: insetProbe(),
            shell: shell ? {
                rect: rectOf(shell),
                paddingTop: getComputedStyle(shell).paddingTop,
                height: getComputedStyle(shell).height,
                overflow: getComputedStyle(shell).overflow
            } : null,
            viewport: viewport ? {
                rect: rectOf(viewport),
                overflowY: getComputedStyle(viewport).overflowY,
                scrollTop: viewport.scrollTop,
                scrollHeight: viewport.scrollHeight,
                clientHeight: viewport.clientHeight,
                webkitOverflowScrolling: getComputedStyle(viewport).webkitOverflowScrolling || null
            } : null,
            meta: {
                viewport: document.querySelector('meta[name="viewport"]')?.content || null,
                statusBarStyle: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.content || null,
                themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content)
            },
            mediaQueries: {
                'prefers-color-scheme: dark': mm('(prefers-color-scheme: dark)'),
                'orientation: portrait': mm('(orientation: portrait)'),
                'hover: hover': mm('(hover: hover)')
            }
        };
    }

    /* ──────────────────────────────────────────────────────────────────────
       Registro de un encabezado
       ────────────────────────────────────────────────────────────────────── */

    function headerRecord(el, note = '') {
        const cs = getComputedStyle(el);
        const st = stylesOf(el);
        const r = rectOf(el);
        const title = el.querySelector('.page-title, .profile-title, .feed-title');

        // ¿Qué elemento ocupa realmente el centro del título?
        let hitCenter = null;
        let hitTop = null;
        if (title) {
            const tr = title.getBoundingClientRect();
            const cx = tr.left + tr.width / 2;
            const cy = tr.top + tr.height / 2;
            const hc = document.elementFromPoint(cx, cy);
            hitCenter = hc ? label(hc) : null;
            const ht = document.elementFromPoint(cx, tr.top + 1);
            hitTop = ht ? label(ht) : null;
        }

        return {
            note,
            route: location.hash || '#apps',
            header: label(el),
            titleText: title ? (title.textContent || '').trim() : null,
            titleElement: title ? label(title) : null,
            rect: r,
            titleRect: title ? rectOf(title) : null,
            headerStyles: st,
            headerFlags: flags(st),
            titleStyles: title ? stylesOf(title) : null,
            titleFlags: title ? flags(stylesOf(title)) : null,
            titleFont: title ? {
                fontSize: getComputedStyle(title).fontSize,
                fontWeight: getComputedStyle(title).fontWeight,
                fontFamily: getComputedStyle(title).fontFamily,
                letterSpacing: getComputedStyle(title).letterSpacing,
                lineHeight: getComputedStyle(title).lineHeight,
                webkitFontSmoothing: getComputedStyle(title).webkitFontSmoothing,
                textRendering: getComputedStyle(title).textRendering
            } : null,
            // Caja del encabezado respecto a la pantalla y al área segura
            geometry: {
                headerTopFromScreen: r ? r.top : null,
                headerHeight: r ? r.height : null,
                titleCenterYFromScreen: title ? px(title.getBoundingClientRect().top + title.getBoundingClientRect().height / 2) : null,
                scrollParent: (() => {
                    let n = el.parentElement;
                    while (n && n.nodeType === 1) {
                        const s = getComputedStyle(n);
                        if (s.overflowY === 'auto' || s.overflowY === 'scroll') return label(n);
                        n = n.parentElement;
                    }
                    return null;
                })()
            },
            hitTest: { center: hitCenter, topEdge: hitTop },
            chain: chainOf(el),
            siblings: el.parentElement ? [...el.parentElement.children].slice(0, 6).map(label) : []
        };
    }

    function collectVisible() {
        const nodes = [...document.querySelectorAll(HEADER_SELECTOR)]
            .filter(el => el.getBoundingClientRect().height > 0);
        return nodes.map(el => headerRecord(el, 'visible'));
    }

    /* ──────────────────────────────────────────────────────────────────────
       Barrido por módulos (usa el Router real, sin recargar)
       ────────────────────────────────────────────────────────────────────── */

    const wait = (ms) => new Promise(r => setTimeout(r, ms));

    async function sweep(routes) {
        const router = window.AppRouter;
        const list = routes || [
            'apps', 'inicio', 'chats', 'notificaciones', 'perfil',
            'personas', 'archivo', 'formularios', 'nube', 'desempeno',
            'citas', 'resolucion', 'accesos', 'rutero'
        ];

        state.reports = [];
        const envBefore = env();

        for (const route of list) {
            try {
                router.navigate(route);
                await wait(900);            // deja montar + precargas
                const records = collectVisible();
                state.reports.push({ route, ok: true, records });
            } catch (err) {
                state.reports.push({ route, ok: false, error: String(err) });
            }
        }

        state.last = { env: envBefore, reports: state.reports, finishedAt: new Date().toISOString() };

        // Resumen compacto en tabla
        const rows = state.reports.flatMap(r =>
            (r.records || []).map(rec => ({
                modulo: r.route,
                header: rec.header,
                titulo: rec.titleText,
                position: rec.headerStyles.position,
                top: rec.headerStyles.top || '-',
                zIndex: rec.headerStyles['z-index'] || '-',
                yPantalla: rec.geometry.headerTopFromScreen,
                altura: rec.geometry.headerHeight,
                centroTituloY: rec.geometry.titleCenterYFromScreen,
                scroller: rec.geometry.scrollParent,
                flags: rec.headerFlags.join(' ') || '-',
                hitTest: rec.hitTest.center
            }))
        );
        console.table(rows);
        console.log('Informe completo en __diag.last');

        // Volver al inicio del barrido
        if (list[0]) router.navigate(list[0]);
        return rows;
    }

    function copy() {
        const data = state.last ? JSON.stringify(state.last, null, 2) : JSON.stringify({ env: env(), current: collectVisible() }, null, 2);
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(data)
                .then(() => console.log(`[diag] JSON copiado (${data.length} caracteres).`))
                .catch(() => console.log(data));
        } else {
            console.log(data);
        }
        return data;
    }

    window.__diag = {
        env,
        current: () => ({ env: env(), records: collectVisible() }),
        sweep,
        copy,
        clear: () => { state.reports = []; state.last = null; },
        get last() { return state.last; },
        HEADER_SELECTOR
    };

    console.log('%c[diag] Instrumentación de encabezados lista.', 'color:#2563eb;font-weight:700');
    console.log('  1) __diag.env()      → entorno y áreas seguras');
    console.log('  2) __diag.current()  → encabezados del módulo actual');
    console.log('  3) await __diag.sweep() → recorre todos los módulos');
    console.log('  4) __diag.copy()     → copia el informe en JSON');
})();
