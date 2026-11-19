/**
 * Generador y compartidor de PDF específico para Cuenta de Cobro.
 * Formato: Carta Vertical (Letter Portrait - 8.5 x 11 in / 215.9 x 279.4 mm).
 * Motor: Renderizado por motor del navegador (SVG + foreignObject) y jsPDF,
 * con ancho fijo de 816px y alto 1056px exacto al formato carta a 96dpi.
 */

import { cargarJsPdf, cargarHtml2Pdf } from './generarPdfCliente.js';
import { generarCuentaHtmlEstatico } from './generarCuentaHtmlEstatico.js';

// Medidas exactas Carta Vertical (Letter Portrait)
const CARTA_ANCHO_MM = 215.9;
const CARTA_ALTO_MM  = 279.4;
const CARTA_ANCHO_PX = 816;
const CARTA_ALTO_PX  = 1056;

// Cache de fuentes web para foreignObject
const _fontDataCache = new Map();
let _cssFuentesCache = null;

function bufferABase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const bloque = 0x8000;
    let binario = '';
    for (let i = 0; i < bytes.length; i += bloque) {
        binario += String.fromCharCode.apply(null, bytes.subarray(i, i + bloque));
    }
    return btoa(binario);
}

async function incrustarFuentesWeb(doc, timeout = 1500) {
    if (_cssFuentesCache) {
        const style = doc.createElement('style');
        style.textContent = _cssFuentesCache;
        doc.head.appendChild(style);
        doc.querySelectorAll('link[rel="stylesheet"]').forEach(l => {
            if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(l.href || '')) {
                l.disabled = true;
            }
        });
        return;
    }

    const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
        .filter(l => /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(l.href || ''));

    if (!links.length) return;

    try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), timeout);

        const descargar = async (url) => {
            const res = await fetch(url, { cache: 'force-cache', signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res;
        };

        const cssArray = await Promise.all(
            links.map(l => descargar(l.href).then(r => r.text()).catch(() => ''))
        );
        clearTimeout(tid);

        const bloques = cssArray.join('\n')
            .match(/@font-face\s*\{[^}]*\}/gi) || [];

        if (!bloques.length) return;

        const cssFuentes = bloques.join('\n');
        const urls = Array.from(new Set(
            cssFuentes.match(/https:\/\/[^)"'\s]+\.(?:woff2|woff|ttf|otf)/gi) || []
        ));

        await Promise.all(urls.map(async (u) => {
            if (_fontDataCache.has(u)) return;
            try {
                const buf = await descargar(u).then(r => r.arrayBuffer());
                if (buf?.byteLength) {
                    _fontDataCache.set(u, `data:font/woff2;base64,${bufferABase64(buf)}`);
                }
            } catch (_) {}
        }));

        const cssLocal = cssFuentes.replace(
            /url\(\s*(['"]?)(https:\/\/[^)"'\s]+\.(?:woff2|woff|ttf|otf))\1\s*\)/gi,
            (original, _comilla, u) => (_fontDataCache.get(u) ? `url(${_fontDataCache.get(u)})` : original)
        );

        _cssFuentesCache = cssLocal;

        const style = doc.createElement('style');
        style.textContent = cssLocal;
        doc.head.appendChild(style);

        links.forEach(l => { l.disabled = true; });
    } catch (_) {}
}

/**
 * Rasteriza la hoja con foreignObject
 */
async function capturarConForeignObject(elemento, escala = 2) {
    const doc = elemento.ownerDocument;
    const vista = doc.defaultView;

    const ancho = CARTA_ANCHO_PX;
    const alto  = CARTA_ALTO_PX;

    const contenedor = doc.createElement('div');
    contenedor.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    Object.assign(contenedor.style, {
        width: `${ancho}px`,
        height: `${alto}px`,
        margin: '0',
        padding: '0',
        border: '0',
        background: '#ffffff',
        boxSizing: 'border-box',
        overflow: 'hidden'
    });

    if (vista && doc.body) {
        const base = vista.getComputedStyle(doc.body);
        contenedor.style.fontFamily = base.fontFamily;
        contenedor.style.fontSize = base.fontSize;
        contenedor.style.color = base.color;
    }

    const estilos = doc.createElement('style');
    estilos.textContent = Array.from(doc.querySelectorAll('style'))
        .map(s => s.textContent || '')
        .join('\n');
    contenedor.appendChild(estilos);

    const clon = elemento.cloneNode(true);
    contenedor.appendChild(clon);

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('xmlns', SVG_NS);
    svg.setAttribute('width', String(ancho));
    svg.setAttribute('height', String(alto));
    svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);

    const foreign = doc.createElementNS(SVG_NS, 'foreignObject');
    foreign.setAttribute('x', '0');
    foreign.setAttribute('y', '0');
    foreign.setAttribute('width', String(ancho));
    foreign.setAttribute('height', String(alto));
    foreign.setAttribute('externalResourcesRequired', 'true');
    foreign.appendChild(contenedor);
    svg.appendChild(foreign);

    const urlSvg = 'data:image/svg+xml;charset=utf-8,'
        + encodeURIComponent(new XMLSerializer().serializeToString(svg));

    const imagen = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('El navegador no pudo rasterizar la plantilla'));
        img.src = urlSvg;
    });

    const canvas = doc.createElement('canvas');
    canvas.width = Math.round(ancho * escala);
    canvas.height = Math.round(alto * escala);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);

    return canvas;
}

function montarIframe(htmlDoc) {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement('iframe');
        Object.assign(iframe.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            width: `${CARTA_ANCHO_PX}px`,
            height: `${CARTA_ALTO_PX}px`,
            border: 'none',
            opacity: '0',
            pointerEvents: 'none',
            zIndex: '-9999',
            overflow: 'hidden'
        });

        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);

        let intervalo = null;
        let resuelto = false;

        const cleanup = () => {
            resuelto = true;
            if (intervalo) clearInterval(intervalo);
            intervalo = null;
            try { iframe.remove(); } catch (_) {}
        };

        const timeout = setTimeout(() => {
            if (resuelto) return;
            cleanup();
            reject(new Error('Timeout al cargar el documento en el iframe'));
        }, 15_000);

        const finalizar = () => {
            if (resuelto) return;
            resuelto = true;
            clearTimeout(timeout);
            if (intervalo) clearInterval(intervalo);
            intervalo = null;
            resolve({ iframe, cleanup });
        };

        const contenidoListo = () => {
            const d = iframe.contentDocument || iframe.contentWindow?.document;
            if (!d) return false;
            if (d.querySelector('.hoja, .marco, .documento')) return true;
            return d.readyState === 'complete' && !!d.body;
        };

        iframe.onload = () => { if (contenidoListo()) finalizar(); };
        iframe.onerror = () => {
            clearTimeout(timeout);
            cleanup();
            reject(new Error('Error al cargar el documento'));
        };

        const doc = iframe.contentDocument || iframe.contentWindow.document;
        doc.open();
        doc.write(htmlDoc);
        doc.close();

        if (contenidoListo()) {
            finalizar();
        } else {
            intervalo = setInterval(() => { if (contenidoListo()) finalizar(); }, 80);
        }
    });
}

/**
 * Respaldo con html2pdf.js en caso de que foreignObject falle
 */
async function generarPdfConHtml2Pdf(targetEl, filename) {
    const html2pdf = await cargarHtml2Pdf();
    const opciones = {
        margin: [0, 0, 0, 0],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
            scale: 2,
            useCORS: true,
            allowTaint: false,
            logging: false,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            windowWidth: CARTA_ANCHO_PX
        },
        jsPDF: { unit: 'mm', format: 'letter', orientation: 'portrait' }
    };

    return html2pdf().set(opciones).from(targetEl).output('blob');
}

/**
 * Genera el Blob PDF de la Cuenta de Cobro en formato Carta Vertical exacto
 */
export async function generarCuentaPdfBlob(htmlDoc, filename = 'cuenta_cobro.pdf') {
    const { iframe, cleanup } = await montarIframe(htmlDoc);

    try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        await incrustarFuentesWeb(iframeDoc);

        const sheetEl = iframeDoc?.querySelector('.hoja') || iframeDoc?.querySelector('.lienzo') || iframeDoc?.body;
        if (!sheetEl) throw new Error('No se pudo acceder a la hoja del documento');

        // 1. Captura fiel con foreignObject + jsPDF en formato Carta
        try {
            const canvas = await capturarConForeignObject(sheetEl);
            if (canvas) {
                const JsPDF = await cargarJsPdf();
                const pdf = new JsPDF({ unit: 'mm', format: 'letter', orientation: 'portrait', compress: true });
                pdf.addImage(
                    canvas.toDataURL('image/jpeg', 0.98),
                    'JPEG',
                    0,
                    0,
                    CARTA_ANCHO_MM,
                    CARTA_ALTO_MM
                );
                return pdf.output('blob');
            }
        } catch (err) {
            console.warn('[PDF Cuenta] Falló foreignObject, intentando con html2pdf:', err.message);
        }

        // 2. Respaldo con html2pdf
        return await generarPdfConHtml2Pdf(sheetEl, filename);
    } finally {
        cleanup();
    }
}

/**
 * Genera y comparte (vía Web Share API en móvil o descarga en Desktop)
 */
export async function compartirODescargarCuentaPdf({ cuenta, filename = 'Cuenta_de_Cobro.pdf', title = 'Cuenta de Cobro', text = '' }) {
    const htmlDoc = generarCuentaHtmlEstatico(cuenta);
    const blob = await generarCuentaPdfBlob(htmlDoc, filename);
    const file = new File([blob], filename, { type: 'application/pdf' });

    // 1. Web Share API (móvil: WhatsApp, etc.)
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title, text });
            return { shared: true, downloaded: false };
        } catch (shareErr) {
            if (shareErr.name === 'AbortError') {
                return { shared: false, downloaded: false, aborted: true };
            }
            console.warn('[PDF Cuenta] navigator.share falló, usando descarga:', shareErr.message);
        }
    }

    // 2. Fallback: descarga directa en navegador
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

    if (text && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {}
    }

    return { shared: false, downloaded: true };
}
