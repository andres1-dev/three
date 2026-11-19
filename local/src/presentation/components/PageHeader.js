/**
 * ============================================================================
 * PageHeader — encabezado único de la plataforma
 * ============================================================================
 *
 * Contrato visual del header. Los módulos NO deben escribir el markup del
 * encabezado a mano: eso produjo 34 copias divergentes (ids distintos, botones
 * de acción a veces `.header-actions`, a veces sueltos, headers `fixed` en 2
 * módulos y `sticky` en el resto).
 *
 * USO:
 *
 *   import { PageHeader } from '../../components/PageHeader.js';
 *
 *   this.container.innerHTML = `
 *       ${PageHeader.html({ title: 'Archivo', back: { id: 'btn-back-apps' } })}
 *       <div id="view-archivo-hub">...</div>
 *   `;
 *
 *   // Con acciones a la derecha:
 *   ${PageHeader.html({
 *       title: 'Chats',
 *       back: { id: 'chats-btn-back', label: 'Volver a Apps' },
 *       actionsHtml: `<button class="icon-btn" id="chats-btn-new" aria-label="Nueva conversación">…</button>`
 *   })}
 *
 *   // Título dinámico (Nube, Liquidación, Rutero):
 *   ${PageHeader.html({ title: 'Liquidaciones', titleId: 'liq-page-title', back: { id: 'liq-btn-back' } })}
 *
 *   // Título con HTML propio (Perfil: <span> interno, o <div> en vez de <h1>):
 *   ${PageHeader.htmlRaw({
 *       titleHtml: '<span id="header-profile-title">Perfil</span>',
 *       titleId: 'header-profile-title-wrap',
 *       titleClass: 'profile-title',
 *       titleTag: 'div',
 *       headerClass: 'profile-header',
 *       back: { id: 'btn-header-back' }
 *   })}
 *
 * REGLAS:
 *   · El nodo raíz es SIEMPRE `.page-header` (sticky, 56px, z-index 999, sin
 *     capa GPU propia). No pasar `position`, `top`, `height` ni `z-index`.
 *   · El título es SIEMPRE `.page-title`.
 *   · El botón de volver es SIEMPRE solo el chevron, sin texto.
 *   · Las acciones van en `.header-actions` (el CSS las saca del flujo).
 *   · Excepciones legadas: `Accesos` y `Rutero` mantienen su CSS `fixed`
 *     (ver `accesos.css` / `rutero.css`); aquí solo se unifica el markup.
 *
 * El CSS correspondiente vive en `assets/css/base.css` y es la única fuente
 * de verdad de `.page-header`, `.page-title` y sus botones.
 */
export class PageHeader {

    /** Chevron de volver. Único icono permitido en el botón de regreso. */
    static chevron(width = 20, height = 20, strokeWidth = 2) {
        return `<svg viewBox="0 0 24 24" width="${width}" height="${height}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}">
                    <polyline points="15 18 9 12 15 6"></polyline>
                </svg>`;
    }

    /**
     * Encabezado estándar. El título se escapa automáticamente.
     *
     * @param {object}   opts
     * @param {string}   [opts.title]         Texto del encabezado (se escapa).
     * @param {string}   [opts.titleId]       id del título (para textos dinámicos).
     * @param {string}   [opts.titleClass]    Clases extra del título.
     * @param {string}   [opts.titleTag]      Etiqueta del título (`h1` por defecto).
     * @param {object|false} [opts.back]      `{ id, label, className, width, height }`.
     * @param {string}   [opts.actionsHtml]   HTML de los botones de acción.
     * @param {string}   [opts.actionsClass]  Clase del contenedor de acciones.
     * @param {string}   [opts.headerClass]   Clase extra del nodo raíz.
     * @param {string}   [opts.headerId]      id del nodo raíz.
     * @returns {string} HTML del encabezado.
     */
    static html(opts = {}) {
        return PageHeader.render({ ...opts, titleHtml: PageHeader.escape(opts.title || '') });
    }

    /** Encabezado con título enriquecido (HTML propio sin escapar). */
    static htmlRaw({ titleHtml = '', ...opts } = {}) {
        return PageHeader.render({ ...opts, titleHtml });
    }

    static render({
        titleHtml = '',
        titleTag = 'h1',
        titleId = '',
        titleClass = '',
        back = null,
        actionsHtml = '',
        actionsClass = 'header-actions',
        headerClass = '',
        headerId = ''
    } = {}) {
        const cls = headerClass ? `page-header ${headerClass}` : 'page-header';
        const idAttr = headerId ? ` id="${headerId}"` : '';

        const backIdAttr = back && back.id ? `\n                    id="${back.id}"` : '';
        const backHtml = back
            ? `<button type="button"
                    class="${back.className || 'icon-btn back-btn'}"${backIdAttr}
                    aria-label="${back.label || 'Volver'}">
                    ${PageHeader.chevron(back.width || 20, back.height || 20, back.strokeWidth || 2)}
                </button>`
            : '';

        const titleAttrs =
            (titleId ? ` id="${titleId}"` : '') +
            (titleClass ? ` class="page-title ${titleClass}"` : ' class="page-title"');

        const actionsHtmlFinal = actionsHtml
            ? `<div class="${actionsClass}">${actionsHtml}</div>`
            : '';

        return `
            <div class="${cls}"${idAttr}>
                ${backHtml}
                <${titleTag}${titleAttrs}>${titleHtml}</${titleTag}>
                ${actionsHtmlFinal}
            </div>
        `;
    }

    static escape(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }
}
