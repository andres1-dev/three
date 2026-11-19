/**
 * Genera el documento HTML estático (sin scripts) de la aprobación de establecimiento
 * reutilizando la plantilla oficial aprobacion.html.
 *
 * El documento resultante es idéntico al de la plantilla de impresión (plantillas/aprobacion.html)
 * y sirve tanto para PDF en el cliente como para el adjunto enviado por correo.
 */
import { inyectarIconosInline } from '/src/presentation/report-components/shared/reportIcons.js';

const PLANTILLA_DEFECTO = 'aprobacion.html';
const STORAGE_KEY       = 'printAprobacion';
const TIMEOUT_RENDER    = 15000;

function rutaPlantilla(nombre) {
    return new URL(`../../../../../reports/${nombre}`, import.meta.url).href;
}

function escaparHtml(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

let _cssCache = null;
let _externosCache = null;

function plantillaRenderizada(doc) {
    const sheet = doc?.querySelector('.sheet');
    if (!sheet) return false;
    if (/cargando/i.test(sheet.textContent || '')) return false;
    return !!sheet.querySelector('.apr-header-main, .apr-estado-card, .apr-section-card, .header-block, .section-card, .status-band');
}

function montarPlantilla(plantilla) {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement('iframe');

        Object.assign(iframe.style, {
            position:      'absolute',
            top:           '0',
            left:          '-10000px',
            width:         '794px',
            height:        '1122px',
            border:        'none',
            opacity:       '0',
            pointerEvents: 'none',
            zIndex:        '-9999'
        });
        iframe.setAttribute('aria-hidden', 'true');
        iframe.setAttribute('title', 'Plantilla de impresión de aprobación');

        let intervalo = null;
        let resuelto  = false;

        const cleanup = () => {
            resuelto = true;
            if (intervalo) clearInterval(intervalo);
            intervalo = null;
            try { iframe.remove(); } catch (_) {}
        };

        const timeout = setTimeout(() => {
            if (resuelto) return;
            cleanup();
            reject(new Error(`La plantilla "${plantilla}" tardó demasiado en renderizar la aprobación`));
        }, TIMEOUT_RENDER);

        const verificar = () => {
            if (resuelto) return;
            const doc = iframe.contentDocument || iframe.contentWindow?.document;
            if (!doc || !plantillaRenderizada(doc)) return;

            resuelto = true;
            clearTimeout(timeout);
            if (intervalo) clearInterval(intervalo);
            intervalo = null;
            resolve({ doc, cleanup });
        };

        iframe.onload = () => verificar();

        iframe.onerror = () => {
            clearTimeout(timeout);
            cleanup();
            reject(new Error(`No se pudo cargar la plantilla "${plantilla}"`));
        };

        iframe.src = rutaPlantilla(plantilla);
        document.body.appendChild(iframe);

        intervalo = setInterval(verificar, 20);
    });
}

async function extraerEstilos(doc) {
    if (_cssCache && _externosCache) {
        return { css: _cssCache, externos: _externosCache };
    }

    const estilos  = [];
    const externos = [];

    doc.querySelectorAll('style').forEach(el => {
        const css = el.textContent || '';
        if (css.trim()) estilos.push(css);
    });

    for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
        const href = (link.getAttribute('href') || '').trim();
        if (!href) continue;

        if (href.startsWith('data:')) { externos.push(href); continue; }

        let url;
        try { url = new URL(href, doc.baseURI); } catch (_) { continue; }

        if (url.origin === window.location.origin) {
            try {
                const res = await fetch(url.href, { cache: 'force-cache' });
                if (res.ok) {
                    const css = await res.text();
                    if (css.trim()) estilos.push(css);
                }
            } catch (_) {}
        } else {
            externos.push(url.href);
        }
    }

    _cssCache = estilos.join('\n');
    _externosCache = externos;

    return { css: _cssCache, externos: _externosCache };
}

function construirDocumento({ titulo, css, links, sheetHtml }) {
    const linksHtml = (links || []).map(h => `    <link rel="stylesheet" href="${h}">`).join('\n');

    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escaparHtml(titulo)}</title>
${linksHtml}
    <style>
${css}

    /* Ajustes para documento suelto (impresión / PDF) */
    html, body { background:#ffffff !important; padding:0 !important; margin:0 !important; }
    .control-header, .no-print { display:none !important; }
    .sheet { margin:0 auto !important; border:none !important; border-radius:0 !important; box-shadow:none !important; }
    @page { size:A4; margin:8mm; }
    </style>
</head>
<body>
${sheetHtml}
</body>
</html>`;
}

/**
 * Genera un documento HTML estático (autocontenido, sin scripts) de la aprobación.
 *
 * @param {Object} raw - Datos crudos de la aprobación (Supabase / EF archivo)
 * @param {Object} [opciones]
 * @param {string} [opciones.plantilla='aprobacion.html'] - Plantilla oficial a reutilizar
 * @param {string} [opciones.titulo] - Título del documento
 * @returns {Promise<string>} Documento HTML completo listo para PDF / adjunto
 */
export async function generarAprobacionHtmlStatico(raw, opciones = {}) {
    const plantilla = opciones.plantilla || PLANTILLA_DEFECTO;
    const idAprob   = raw?.id_aprobacion || raw?.idAprobacion || raw?.ID || 'S/N';
    const titulo    = opciones.titulo || `Aprobación de Establecimiento #${idAprob}`;

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(raw ?? {}));
    } catch (_) {}

    const { doc, cleanup } = await montarPlantilla(plantilla);

    try {
        const sheet = doc.querySelector('.sheet');
        if (!sheet) throw new Error(`La plantilla "${plantilla}" no generó la hoja de aprobación`);

        const { css, externos } = await extraerEstilos(doc);
        const sheetHtml = inyectarIconosInline(sheet.outerHTML);

        return construirDocumento({ titulo, css, links: externos, sheetHtml });
    } finally {
        cleanup();
    }
}
