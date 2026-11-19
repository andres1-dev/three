/**
 * Utilidad independiente para generar y compartir/descargar el PDF
 * de la Liquidación de Rodamiento directamente en el cliente.
 *
 * Formato: Carta Horizontal (Letter Landscape) — compatible con iOS/iPhone y Desktop.
 * Motor: Renderizado por motor del navegador (SVG + foreignObject) y jsPDF,
 * con ancho fijo de 1050px para evitar distorsiones de viewport en móviles.
 */

import { LiquidacionRodamientoEntity } from '../../../../core/report-entities/liquidacion/LiquidacionRodamientoEntity.js';
import { HtmlLiquidacionRenderer }     from '../../../../infrastructure/report-renderers/HtmlLiquidacionRenderer.js';

const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
const JSPDF_CDN    = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

let _html2pdfCargado = null;
let _jsPdfCargado    = null;

/**
 * Carga html2pdf.js bajo demanda (lazy).
 */
export function cargarHtml2Pdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (_html2pdfCargado) return _html2pdfCargado;

    _html2pdfCargado = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = HTML2PDF_CDN;
        script.async = true;
        script.onload  = () => resolve(window.html2pdf);
        script.onerror = () => {
            _html2pdfCargado = null;
            reject(new Error('No se pudo cargar la librería PDF. Verifica tu conexión a Internet.'));
        };
        document.head.appendChild(script);
    });

    return _html2pdfCargado;
}

/**
 * Carga jsPDF bajo demanda (lazy).
 */
export function cargarJsPdf() {
    if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (_jsPdfCargado) return _jsPdfCargado;

    _jsPdfCargado = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = JSPDF_CDN;
        script.async = true;
        script.onload = () => {
            const JsPDF = window.jspdf?.jsPDF;
            if (JsPDF) {
                resolve(JsPDF);
            } else {
                _jsPdfCargado = null;
                reject(new Error('jsPDF no disponible'));
            }
        };
        script.onerror = () => {
            _jsPdfCargado = null;
            reject(new Error('No se pudo cargar la librería PDF. Verifica tu conexión a Internet.'));
        };
        document.head.appendChild(script);
    });

    return _jsPdfCargado;
}

// ── Cache de Fuentes Web para foreignObject ──────────────────────────
const _fontDataCache = new Map();
let _cssFuentesCache = null;

function bufferABase64(buffer) {
    const bytes  = new Uint8Array(buffer);
    const bloque = 0x8000;
    let binario  = '';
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

    const descargar = async (url) => {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res;
    };

    const incrustar = async () => {
        for (const link of links) {
            const css = await descargar(link.href).then(r => r.text()).catch(() => '');
            if (!css) continue;

            const bloques = (css.match(/@font-face\s*\{[^}]*\}/gi) || [])
                .filter(b => !/unicode-range/i.test(b) || /U\+0000-00FF/i.test(b));
            if (!bloques.length) continue;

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

            link.disabled = true;
        }
    };

    try {
        await Promise.race([incrustar(), new Promise(resolve => setTimeout(resolve, timeout))]);
    } catch (_) {}
}

function canvasTieneContenido(ctx, canvas) {
    try {
        const w = canvas.width;
        const h = canvas.height;
        if (h <= 5 || w <= 5) return false;

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        let pixelesConColor = 0;
        const paso = 4;

        for (let i = 0; i < data.length; i += paso * 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            if (a > 30 && (r < 240 || g < 240 || b < 240)) {
                pixelesConColor++;
                if (pixelesConColor > 30) return true;
            }
        }
        return false;
    } catch (_) {
        return true;
    }
}

/**
 * Detecta la altura real con contenido útil del canvas, asegurando incluir
 * completamente el pie de página, notas y bordes inferiores.
 */
function obtenerAlturaContenidoReal(canvas) {
    try {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const pasoY = 2;

        for (let y = h - 1; y >= 0; y -= pasoY) {
            const offset = y * w * 4;
            for (let x = 0; x < w; x += 4) {
                const idx = offset + x * 4;
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                const a = data[idx + 3];
                if (a > 15 && (r < 248 || g < 248 || b < 248)) {
                    // Margen generoso de 45px para garantizar que todo el footer/nota esté 100% visible
                    return Math.min(h, y + 45);
                }
            }
        }
        return h;
    } catch (_) {
        return canvas.height;
    }
}

/**
 * Rasteriza la hoja .sheet de liquidación usando el motor de render del navegador.
 */
async function capturarConForeignObject(elemento, escala = 2) {
    const doc   = elemento.ownerDocument;
    const vista = doc.defaultView;

    const ancho   = 1050;
    const medidas = elemento.getBoundingClientRect();
    const scrollH = elemento.scrollHeight || 0;
    const offsetH = elemento.offsetHeight || 0;
    const rectH   = medidas.height || 0;
    const bodyH   = doc.body ? doc.body.scrollHeight : 0;
    const alto    = Math.max(1, Math.ceil(Math.max(rectH, scrollH, offsetH, bodyH))) + 40;

    const escalaFinal = alto > 3000 ? Math.min(escala, 1.5) : escala;

    const contenedor = doc.createElement('div');
    contenedor.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    Object.assign(contenedor.style, {
        width:         `${ancho}px`,
        height:        `${alto}px`,
        minHeight:     `${alto}px`,
        margin:        '0',
        padding:       '0 0 20px 0',
        border:        '0',
        background:    '#ffffff',
        boxSizing:     'border-box',
        overflow:      'visible'
    });

    if (vista && doc.body) {
        const base = vista.getComputedStyle(doc.body);
        contenedor.style.fontFamily = base.fontFamily;
        contenedor.style.fontSize   = base.fontSize;
        contenedor.style.fontWeight = base.fontWeight;
        contenedor.style.lineHeight = base.lineHeight;
        contenedor.style.color      = base.color;
    }

    const estilos = doc.createElement('style');
    estilos.textContent = Array.from(doc.querySelectorAll('style'))
        .map(s => s.textContent || '')
        .join('\n');
    contenedor.appendChild(estilos);

    contenedor.appendChild(elemento.cloneNode(true));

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
        img.onload  = () => resolve(img);
        img.onerror = () => reject(new Error('El navegador no pudo rasterizar la plantilla'));
        img.src = urlSvg;
    });

    const canvas = doc.createElement('canvas');
    canvas.width  = Math.round(ancho * escalaFinal);
    canvas.height = Math.round(alto * escalaFinal);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);

    return canvasTieneContenido(ctx, canvas) ? canvas : null;
}

// ── Medidas Carta Horizontal (Letter Landscape) ─────────────────────
const PDF_LANDSCAPE_MARGEN_MM = 7.0; // 7 mm margen uniforme
const PDF_LANDSCAPE_ANCHO_MM  = 279.4; // 11 in
const PDF_LANDSCAPE_ALTO_MM   = 215.9; // 8.5 in

/**
 * Ensambla el PDF Carta Horizontal alineado correctamente y con márgenes exactos.
 * Evita la creación de páginas vacías al final mediante detección de contenido y auto-ajuste.
 */
async function ensamblarPdfLandscape(canvas) {
    const JsPDF = await cargarJsPdf();

    const anchoContenido = PDF_LANDSCAPE_ANCHO_MM - PDF_LANDSCAPE_MARGEN_MM * 2;
    const altoContenido  = PDF_LANDSCAPE_ALTO_MM  - PDF_LANDSCAPE_MARGEN_MM * 2;
    const pxPorMm        = canvas.width / anchoContenido;
    const altoPaginaPx   = Math.max(1, Math.floor(altoContenido * pxPorMm));

    // 1. Detectar la altura real con contenido útil (incluye footer y nota completa)
    const alturaReal = obtenerAlturaContenidoReal(canvas);
    const pdf = new JsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape', compress: true });

    // 2. AUTO-AJUSTE: Si el contenido cabe o tiene un leve desborde (hasta 28% por exceso de filas/líneas),
    // se escala armónicamente para que quede en UNA SOLA PÁGINA perfecta sin cortar nada ni generar una 2da página vacía.
    if (alturaReal <= altoPaginaPx * 1.28) {
        const factorEscala = Math.min(1, altoPaginaPx / Math.max(1, alturaReal));
        const corte = document.createElement('canvas');
        corte.width = canvas.width;
        corte.height = alturaReal;

        const ctx = corte.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, corte.width, corte.height);
        ctx.drawImage(canvas, 0, 0, canvas.width, alturaReal, 0, 0, canvas.width, alturaReal);

        const altoMmFinal = (alturaReal / pxPorMm) * factorEscala;
        const anchoMmFinal = anchoContenido * factorEscala;
        const margenXFinal = PDF_LANDSCAPE_MARGEN_MM + (anchoContenido - anchoMmFinal) / 2;

        pdf.addImage(
            corte.toDataURL('image/jpeg', 0.96),
            'JPEG',
            margenXFinal,
            PDF_LANDSCAPE_MARGEN_MM,
            anchoMmFinal,
            altoMmFinal
        );
        return pdf.output('blob');
    }

    // 3. MULTIPÁGINA REAL (para liquidaciones verdaderamente extensas que superen el 128% de una página)
    const totalPaginas = Math.max(1, Math.ceil(alturaReal / altoPaginaPx));

    for (let pagina = 0; pagina < totalPaginas; pagina++) {
        const altoCorte = Math.min(altoPaginaPx, alturaReal - pagina * altoPaginaPx);
        if (altoCorte <= 0) break;

        const corte = document.createElement('canvas');
        corte.width  = canvas.width;
        corte.height = altoCorte;

        const ctx = corte.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, corte.width, corte.height);
        ctx.drawImage(canvas, 0, pagina * altoPaginaPx, canvas.width, altoCorte, 0, 0, canvas.width, altoCorte);

        // Si es una página posterior y no tiene contenido real visible, NO agregar página en blanco
        if (pagina > 0 && (!canvasTieneContenido(ctx, corte) || altoCorte < 30)) {
            break;
        }

        if (pagina > 0) pdf.addPage();
        pdf.addImage(
            corte.toDataURL('image/jpeg', 0.96),
            'JPEG',
            PDF_LANDSCAPE_MARGEN_MM,
            PDF_LANDSCAPE_MARGEN_MM,
            anchoContenido,
            altoCorte / pxPorMm
        );
    }

    return pdf.output('blob');
}

/**
 * Respaldo con html2pdf.js / html2canvas en caso de que foreignObject no esté disponible (ej. iOS/Safari).
 */
async function generarPdfConHtml2PdfLandscape(sheetEl, filename) {
    const html2pdf = await cargarHtml2Pdf();

    // En navegadores móviles (iOS/Safari), intentar rasterizar directamente con html2canvas y procesar con ensamblarPdfLandscape
    const html2canvas = window.html2canvas;
    if (html2canvas) {
        try {
            const canvas = await html2canvas(sheetEl, {
                scale:           2,
                useCORS:         true,
                allowTaint:      false,
                logging:         false,
                backgroundColor: '#ffffff',
                scrollX:         0,
                scrollY:         0,
                windowWidth:     1050
            });
            if (canvas && canvasTieneContenido(canvas.getContext('2d'), canvas)) {
                return await ensamblarPdfLandscape(canvas);
            }
        } catch (_) {}
    }

    const opciones = (extra = {}) => ({
        margin:  [7, 7, 7, 7],
        filename,
        image:   { type: 'jpeg', quality: 0.98 },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'], avoid: ['.sheet', '.liqdoc-linea', '.liqdoc-resumen-section', '.liqdoc-table-wrap', 'tr'] },
        html2canvas: {
            scale:           2,
            useCORS:         true,
            allowTaint:      false,
            logging:         false,
            backgroundColor: '#ffffff',
            scrollX:         0,
            scrollY:         0,
            windowWidth:     1050,
            ...extra
        },
        jsPDF: { unit: 'mm', format: 'letter', orientation: 'landscape' }
    });

    try {
        const blob = await html2pdf()
            .set(opciones({ foreignObjectRendering: true }))
            .from(sheetEl)
            .output('blob');
        if (blob && blob.size >= 20000) return blob;
    } catch (_) {}

    return html2pdf().set(opciones()).from(sheetEl).output('blob');
}

/**
 * Monta el documento HTML en un iframe oculto en el flujo del viewport (0, 0, opacity 0)
 * para garantizar que los motores WebKit (iOS/Safari) y Chromium rendericen fielmente.
 */
function montarIframeLandscape(htmlDoc) {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement('iframe');

        Object.assign(iframe.style, {
            position:      'absolute',
            top:           '0',
            left:          '0',
            width:         '1050px',
            height:        '1200px',
            border:        'none',
            opacity:       '0',
            pointerEvents: 'none',
            zIndex:        '-9999',
            overflow:      'hidden'
        });

        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);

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
            reject(new Error('Timeout al cargar la plantilla de liquidación en el iframe'));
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
            if (d.querySelector('.sheet')) return true;
            return d.readyState === 'complete' && !d.body?.querySelector?.('#app p');
        };

        iframe.onload = () => { if (contenidoListo()) finalizar(); };
        iframe.onerror = () => {
            clearTimeout(timeout);
            cleanup();
            reject(new Error('Error al cargar la plantilla de liquidación'));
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
 * Convierte el documento HTML de la liquidación en un Blob PDF Carta Horizontal.
 * @param {string} htmlDoc
 * @param {string} filename
 * @returns {Promise<Blob>}
 */
export async function generarLiquidacionPdfBlob(htmlDoc, filename = 'Liquidacion_Rodamiento.pdf') {
    const { iframe, cleanup } = await montarIframeLandscape(htmlDoc);

    try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        await incrustarFuentesWeb(iframeDoc);

        const sheetEl = iframeDoc?.querySelector('.sheet') || iframeDoc?.body;
        if (!sheetEl) throw new Error('No se pudo acceder al contenido de la liquidación generada');

        // 1. Captura fiel con el motor del navegador → jsPDF
        try {
            const canvas = await capturarConForeignObject(sheetEl);
            if (canvas) return await ensamblarPdfLandscape(canvas);
            console.warn('[PDF Liquidación] Captura fiel en blanco: usando respaldo html2pdf');
        } catch (err) {
            console.warn('[PDF Liquidación] Captura fiel no disponible:', err.message);
        }

        // 2. Respaldo con html2pdf
        return await generarPdfConHtml2PdfLandscape(sheetEl, filename);
    } finally {
        cleanup();
    }
}

/**
 * Genera el documento HTML estático y autocontenido para la liquidación.
 * Ancho fijo 1050px sin compresión por viewport móvil.
 * @param {Object} datos - { liquidacion, meta, visitas }
 * @returns {string} HTML completo
 */
export function generarLiquidacionHtmlEstatico(datos = {}) {
    const entity = new LiquidacionRodamientoEntity(datos);
    const renderer = new HtmlLiquidacionRenderer();
    const sheetHtml = renderer.render(entity);

    const titulo = `Liquidación de Rodamiento — ${entity.productora || 'Grupo TDM'}`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=1050, initial-scale=1.0">
  <title>${titulo}</title>

  <!-- Fuentes Corporativas -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@700;800&display=swap" rel="stylesheet">

  <style>
    /* ── Tokens & Variables ── */
    :root {
      --primary: #1e40af;
      --primary-dark: #1e3a8a;
      --primary-light: #eff6ff;
      --text-dark: #0F172A;
      --text-body: #334155;
      --text-muted: #64748B;
      --border: #CBD5E1;
      --border-dark: #94A3B8;
      --bg-light: #F8FAFC;
      --bg-subtle: #F1F5F9;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }

    html, body {
      width: 1050px !important;
      min-width: 1050px !important;
      background: #ffffff !important;
      padding: 0 !important;
      margin: 0 !important;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #334155;
      line-height: 1.3;
      font-size: 11px;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    .sheet {
      width: 1050px !important;
      max-width: 1050px !important;
      min-width: 1050px !important;
      margin: 0 !important;
      background: #ffffff !important;
      padding: 0 0 16px 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      position: relative;
      box-sizing: border-box !important;
    }

    .control-header, .no-print {
      display: none !important;
    }

    @page {
      size: letter landscape;
      margin: 0.7cm;
    }

    @media print {
      body {
        background: #fff !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      .sheet {
        max-width: 100% !important;
        width: 100% !important;
        padding: 0 !important;
        margin: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
      }
    }
  </style>
</head>
<body>
  ${sheetHtml}
</body>
</html>`;
}

/**
 * Genera el PDF de liquidación y lo comparte vía Web Share API (móvil / WhatsApp)
 * o lo descarga directamente en Desktop / fallback.
 *
 * @param {Object} options
 * @param {string} options.html
 * @param {string} options.filename
 * @param {string} [options.title]
 * @param {string} [options.text]
 * @returns {Promise<{ shared: boolean, downloaded: boolean, aborted?: boolean }>}
 */
export async function compartirODescargarLiquidacionPdf({ html, filename = 'Liquidacion_Rodamiento.pdf', title = 'Liquidación de Rodamiento', text = '' }) {
    const blob = await generarLiquidacionPdfBlob(html, filename);
    const file = new File([blob], filename, { type: 'application/pdf' });

    // 1. Web Share API (WhatsApp móvil, Android Chrome, iOS Safari 15.1+)
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title, text });
            return { shared: true, downloaded: false };
        } catch (shareErr) {
            if (shareErr.name === 'AbortError') {
                return { shared: false, downloaded: false, aborted: true };
            }
            console.warn('[PDF Liquidación] navigator.share falló, usando descarga directa:', shareErr.message);
        }
    }

    // 2. Fallback: descarga directa en el navegador
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

    // Si hay texto formateado, copiarlo al portapapeles para facilitar el envío en PC
    if (text && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {}
    }

    return { shared: false, downloaded: true };
}
