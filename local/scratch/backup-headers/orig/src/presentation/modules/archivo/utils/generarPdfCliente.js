/**
 * Utilidad para generar PDF del reporte de calidad directamente en el cliente.
 *
 * ESTRATEGIA (por qué NO se usa html2canvas directamente):
 *   - html2canvas implementa su PROPIO motor de layout: reconoce
 *     `display:grid` pero NO lo implementa (no tiene GridLayout), y también
 *     falla con `display:table` sobre divs. La plantilla oficial usa CSS Grid
 *     (.header-data, .data-grid, .firmas-grid) → el PDF salía "disperso",
 *     con las celdas apiladas y sin la estructura de la plantilla.
 *   - La solución es rasterizar con el MOTOR DEL NAVEGADOR: la hoja completa
 *     (marcado + CSS) se serializa dentro de un <foreignObject> de un SVG y
 *     se dibuja en un canvas. El navegador hace el layout real (grid, flex,
 *     tablas) → el PDF es fiel a la vista de impresión.
 *   - Como un SVG cargado como imagen NO puede pedir recursos por red, las
 *     fuentes web se incrustan antes como data URI (ver incrustarFuentesWeb).
 *   - El PDF (paginación A4) se arma con jsPDF a partir del canvas. Si esa
 *     captura fiel fallara, se usa html2pdf/html2canvas como respaldo.
 *
 * El HTML de entrada es un documento COMPLETO (<!DOCTYPE html>…) generado por
 * generarReporteCalidadHtmlStatico(): se escribe en un <iframe> oculto porque
 * insertarlo con innerHTML descartaría <head>/<style> y se perderían los estilos.
 */

const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';

let _html2pdfCargado = null;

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

// ── jsPDF (ensamblado del PDF) ───────────────────────────────────────

const JSPDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';

let _jsPdfCargado = null;

/**
 * Carga jsPDF bajo demanda (lazy). El bundle UMD expone window.jspdf.jsPDF.
 * @returns {Promise<Function>} Constructor jsPDF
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

const _fontDataCache = new Map();
let _cssFuentesCache = null;

/**
 * Convierte un ArrayBuffer a base64 (sin desbordar la pila en archivos grandes).
 * @param {ArrayBuffer} buffer
 * @returns {string}
 */
function bufferABase64(buffer) {
    const bytes  = new Uint8Array(buffer);
    const bloque = 0x8000;
    let binario  = '';

    for (let i = 0; i < bytes.length; i += bloque) {
        binario += String.fromCharCode.apply(null, bytes.subarray(i, i + bloque));
    }

    return btoa(binario);
}

/**
 * Precalienta y descarga las fuentes web en memoria para que no haya delay
 * al momento de hacer clic en compartir.
 */
export async function precalentarFuentes() {
    if (_cssFuentesCache) return _cssFuentesCache;

    const fontUrl = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap';
    try {
        const res = await fetch(fontUrl, { cache: 'force-cache' });
        if (!res.ok) return null;
        const css = await res.text();
        if (!css) return null;

        const bloques = (css.match(/@font-face\s*\{[^}]*\}/gi) || [])
            .filter(b => !/unicode-range/i.test(b) || /U\+0000-00FF/i.test(b));
        if (!bloques.length) return null;

        const cssFuentes = bloques.join('\n');
        const urls = Array.from(new Set(
            cssFuentes.match(/https:\/\/[^)"'\s]+\.(?:woff2|woff|ttf|otf)/gi) || []
        ));

        await Promise.all(urls.map(async (u) => {
            if (_fontDataCache.has(u)) return;
            try {
                const buf = await fetch(u, { cache: 'force-cache' }).then(r => r.arrayBuffer());
                if (buf?.byteLength) {
                    _fontDataCache.set(u, `data:font/woff2;base64,${bufferABase64(buf)}`);
                }
            } catch (_) {}
        }));

        _cssFuentesCache = cssFuentes.replace(
            /url\(\s*(['"]?)(https:\/\/[^)"'\s]+\.(?:woff2|woff|ttf|otf))\1\s*\)/gi,
            (original, _comilla, u) => (_fontDataCache.get(u) ? `url(${_fontDataCache.get(u)})` : original)
        );

        return _cssFuentesCache;
    } catch (_) {
        return null;
    }
}

/**
 * Convierte las hojas de Google Fonts en CSS embebido con las fuentes en
 * base64, para que la tipografía viaje DENTRO del SVG (en un SVG cargado como
 * imagen no hay acceso a la red) y no dependa de la CDN.
 * Utiliza caché en memoria para ejecución instantánea (< 1ms).
 *
 * @param {Document} doc - Documento de la plantilla cargado en el iframe
 * @param {number} [timeout=1500] ms máximos de espera
 */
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
    } catch (_) { /* best-effort: se usan las fuentes del sistema */ }
}

/**
 * Espera a que el documento del iframe tenga listos los recursos visuales
 * (hojas externas, imágenes y fuentes web) antes de rasterizar la hoja.
 * @param {Document} doc
 * @param {number} [timeout=1000] ms máximos de espera
 */
async function esperarRecursosVisuales(doc, timeout = 1000) {
    if (!doc) return;

    const pendientes = [];

    // Hojas de estilo externas (Google Fonts / FontAwesome)
    for (const link of doc.querySelectorAll('link[rel="stylesheet"]')) {
        if (link.sheet) continue;
        pendientes.push(new Promise(resolve => {
            link.addEventListener('load',  resolve, { once: true });
            link.addEventListener('error', resolve, { once: true });
        }));
    }

    // Imágenes del reporte (foto de soporte, firmas, etc.)
    for (const img of doc.querySelectorAll('img')) {
        if (img.complete) continue;
        pendientes.push(new Promise(resolve => {
            img.addEventListener('load',  resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
        }));
    }

    // Fuentes web (Inter)
    if (doc.fonts?.ready) pendientes.push(doc.fonts.ready.catch(() => {}));

    if (!pendientes.length) return;

    try {
        await Promise.race([
            Promise.all(pendientes),
            new Promise(resolve => setTimeout(resolve, timeout))
        ]);
    } catch (_) { /* recursos no disponibles: se continúa con el fallback */ }
}

// ════════════════════════════════════════════════════════════════════
//  CAPTURA FIEL: RASTERIZA EL MOTOR DEL NAVEGADOR (SVG + foreignObject)
// ═══════════════════════════════════════════════════════════════════
//  html2canvas tiene su propio motor de layout y NO soporta CSS Grid
//  (la plantilla usa display:grid en .header-data, .data-grid y
//  .firmas-grid) → el PDF salía con las celdas apiladas. Aquí la hoja se
//  serializa completa (marcado + CSS) dentro de un <foreignObject> y la
//  rasteriza el navegador: el layout es el de la vista de impresión.

/**
 * Rasteriza una hoja del reporte usando el motor de render del navegador.
 *
 * @param {HTMLElement} elemento - Hoja `.sheet` del reporte
 * @param {number} [escala=2] - Factor de resolución del canvas
 * @returns {Promise<HTMLCanvasElement|null>} canvas o null si salió en blanco
 */
async function capturarConForeignObject(elemento, escala = 2) {
    const doc   = elemento.ownerDocument;
    const vista = doc.defaultView;

    const medidas = elemento.getBoundingClientRect();
    const ancho   = Math.max(1, Math.ceil(medidas.width));
    const alto    = Math.max(1, Math.ceil(Math.max(medidas.height, elemento.scrollHeight)));

    // Salvaguarda de memoria: reportes muy largos se capturan con menos resolución
    const escalaFinal = alto > 3000 ? Math.min(escala, 1.5) : escala;

    // 1. Contenedor XHTML con TODOS los estilos del documento + herencia del
    //    <body>: dentro del SVG no existe <body>, así que la tipografía y el
    //    color deben inyectarse o el texto saldría sin formato.
    const contenedor = doc.createElement('div');
    contenedor.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    Object.assign(contenedor.style, {
        width:      `${ancho}px`,
        minHeight:  `${alto}px`,
        margin:     '0',
        padding:    '0',
        border:     '0',
        background: '#ffffff',
        boxSizing:  'border-box',
        overflow:   'hidden'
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

    // 2. Clon de la hoja ya renderizada (sin margen/sombra/borde: el documento
    //    estático los neutraliza antes de la captura)
    const clon = elemento.cloneNode(true);
    // Convertir imágenes cargadas a data: URLs para que foreignObject las dibuje sin violar restricciones de red
    const imgsOriginales = elemento.querySelectorAll('img');
    const imgsClonadas = clon.querySelectorAll('img');
    imgsOriginales.forEach((imgOrig, i) => {
        const imgClon = imgsClonadas[i];
        if (!imgClon) return;
        if (imgOrig.src && !imgOrig.src.startsWith('data:')) {
            try {
                if (imgOrig.complete && imgOrig.naturalWidth > 0) {
                    const c = doc.createElement('canvas');
                    c.width = imgOrig.naturalWidth;
                    c.height = imgOrig.naturalHeight;
                    const ctx = c.getContext('2d');
                    ctx.drawImage(imgOrig, 0, 0);
                    imgClon.src = c.toDataURL('image/png');
                }
            } catch (_) {}
        }
    });
    contenedor.appendChild(clon);

    // 3. <svg><foreignObject>… y rasterizado por el navegador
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

/**
 * ¿El canvas tiene algo pintado? Detecta capturas en blanco (fallo del rasterizado).
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement} canvas
 * @returns {boolean}
 */
function canvasTieneContenido(ctx, canvas) {
    try {
        const pasoY = Math.max(1, Math.floor(canvas.height / 80));

        for (let y = 0; y < canvas.height; y += pasoY) {
            const fila = ctx.getImageData(0, y, canvas.width, 1).data;
            for (let x = 0; x < fila.length; x += 4) {
                if (fila[x] < 245 || fila[x + 1] < 245 || fila[x + 2] < 245) return true;
            }
        }

        return false;
    } catch (_) {
        // Canvas no legible (imagen externa sin CORS): no se puede verificar
        return true;
    }
}

// ════════════════════════════════════════════════════════════════════
//  ENSAMBLADO DEL PDF (A4, multipágina) CON jsPDF
// ═══════════════════════════════════════════════════════════════════

const PDF_MARGEN_MM = 6;       // margen de la hoja dentro del A4
const PDF_ANCHO_MM  = 210;
const PDF_ALTO_MM   = 297;

/**
 * Crea el PDF A4 (multipágina) a partir del canvas capturado.
 * @param {HTMLCanvasElement} canvas
 * @returns {Promise<Blob>}
 */
async function ensamblarPdf(canvas) {
    const JsPDF = await cargarJsPdf();

    const anchoContenido = PDF_ANCHO_MM - PDF_MARGEN_MM * 2;
    const altoContenido  = PDF_ALTO_MM  - PDF_MARGEN_MM * 2;
    const pxPorMm        = canvas.width / anchoContenido;
    const altoPaginaPx   = Math.max(1, Math.floor(altoContenido * pxPorMm));

    const pdf = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const totalPaginas = Math.max(1, Math.ceil(canvas.height / altoPaginaPx));

    for (let pagina = 0; pagina < totalPaginas; pagina++) {
        const altoCorte = Math.min(altoPaginaPx, canvas.height - pagina * altoPaginaPx);
        if (altoCorte <= 0) break;

        const corte = document.createElement('canvas');
        corte.width  = canvas.width;
        corte.height = altoCorte;

        const ctx = corte.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, corte.width, corte.height);
        ctx.drawImage(canvas, 0, pagina * altoPaginaPx, canvas.width, altoCorte, 0, 0, canvas.width, altoCorte);

        if (pagina > 0) pdf.addPage();
        pdf.addImage(
            corte.toDataURL('image/jpeg', 0.95),
            'JPEG',
            PDF_MARGEN_MM,
            PDF_MARGEN_MM,
            anchoContenido,
            altoCorte / pxPorMm
        );
    }

    return pdf.output('blob');
}

// ════════════════════════════════════════════════════════════════════
//  RESPALDO: html2pdf (html2canvas) — solo si la captura fiel falla
// ══════════════════════════════════════════════════════════════════

const PDF_MIN_BYTES = 25000;   // por debajo de esto se asume página vacía

/**
 * Respaldo con html2pdf: primero con el foreignObjectRendering de html2canvas
 * (layout del navegador) y, si el PDF resultara vacío, con el modo clásico.
 * @param {HTMLElement} sheetEl
 * @param {string} filename
 * @returns {Promise<Blob>}
 */
async function generarPdfConHtml2Pdf(sheetEl, filename) {
    const html2pdf = await cargarHtml2Pdf();

    const opciones = (extra = {}) => ({
        margin:  [4, 4, 4, 4],
        filename,
        image:   { type: 'jpeg', quality: 0.98 },
        html2canvas: {
            scale:           2,
            useCORS:         true,
            allowTaint:      false,
            logging:         false,
            backgroundColor: '#ffffff',
            scrollX:         0,
            scrollY:         0,
            windowWidth:     794,
            ...extra
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    });

    try {
        const blob = await html2pdf()
            .set(opciones({ foreignObjectRendering: true }))
            .from(sheetEl)
            .output('blob');
        if (blob && blob.size >= PDF_MIN_BYTES) return blob;
    } catch (_) { /* se intenta el modo clásico */ }

    return html2pdf().set(opciones()).from(sheetEl).output('blob');
}

/**
 * Escribe el documento HTML completo en un iframe oculto y espera a que cargue.
 * @param {string} htmlDoc - Documento HTML completo con <!DOCTYPE>, <head>, <body>
 * @returns {Promise<{ iframe: HTMLIFrameElement, cleanup: () => void }>}
 */
function montarIframe(htmlDoc) {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement('iframe');

        // El iframe debe estar en el flujo del documento para que html2canvas
        // pueda capturarlo, pero completamente invisible al usuario.
        Object.assign(iframe.style, {
            position:      'absolute',
            top:           '0',
            left:          '0',
            width:         '794px',   // ~A4 a 96dpi
            height:        '1122px',  // ~A4 a 96dpi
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

        // Timeout de seguridad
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

        // ¿El documento ya tiene el contenido del reporte?
        const contenidoListo = () => {
            const d = iframe.contentDocument || iframe.contentWindow?.document;
            if (!d) return false;
            if (d.querySelector('.sheet')) return true;
            return d.readyState === 'complete' && !!d.body;
        };

        iframe.onload = () => { if (contenidoListo()) finalizar(); };

        iframe.onerror = () => {
            clearTimeout(timeout);
            cleanup();
            reject(new Error('Error al cargar el documento en el iframe'));
        };

        // Escribir el documento HTML completo al iframe
        const doc = iframe.contentDocument || iframe.contentWindow.document;
        doc.open();
        doc.write(htmlDoc);
        doc.close();

        // No se depende de `load`: las hojas de CDN pueden retrasarlo y el
        // layout ya está listo porque el CSS del reporte viaja inline.
        if (contenidoListo()) {
            finalizar();
        } else {
            intervalo = setInterval(() => { if (contenidoListo()) finalizar(); }, 80);
        }
    });
}

/**
 * Convierte el documento HTML del reporte en un Blob PDF.
 *
 *  1. El documento se escribe en un <iframe> oculto (contexto de navegador real).
 *  2. Se esperan los recursos visuales y se incrustan las fuentes web en base64.
 *  3. La hoja `.sheet` se rasteriza con el MOTOR DEL NAVEGADOR (SVG +
 *     foreignObject) → el PDF respeta el layout real de la plantilla,
 *     incluido CSS Grid, que html2canvas no soporta.
 *  4. El canvas se pagina en A4 con jsPDF. Si la captura fiel fallara, se usa
 *     html2pdf (html2canvas) como respaldo.
 *
 * @param {string} htmlDoc  - Documento HTML completo (string con <!DOCTYPE html>…)
 * @param {string} filename - Nombre de archivo sugerido
 * @returns {Promise<Blob>}
 */
export async function generarPdfBlob(htmlDoc, filename = 'reporte.pdf') {
    const { iframe, cleanup } = await montarIframe(htmlDoc);

    try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;

        // Incrustar las fuentes web en base64 (instantáneo con caché)
        await incrustarFuentesWeb(iframeDoc);

        const sheetEl = iframeDoc?.querySelector('.sheet') || iframeDoc?.body;
        if (!sheetEl) throw new Error('No se pudo acceder al contenido del documento generado');

        // 1) Captura fiel con el motor del navegador → PDF con jsPDF
        try {
            const canvas = await capturarConForeignObject(sheetEl);
            if (canvas) return await ensamblarPdf(canvas);
            console.warn('[PDF] La captura fiel salió en blanco: se usa html2pdf');
        } catch (err) {
            console.warn('[PDF] Captura fiel no disponible, se usa html2pdf:', err.message);
        }

        // 2) Respaldo con html2pdf (html2canvas)
        return await generarPdfConHtml2Pdf(sheetEl, filename);
    } finally {
        cleanup();
    }
}

/**
 * Genera el PDF y lo comparte vía Web Share API (WhatsApp móvil, etc.)
 * o lo descarga en PC/Desktop como fallback.
 *
 * @param {Object} options
 * @param {string} options.html       - Documento HTML completo del reporte
 * @param {string} options.filename   - Nombre del archivo (ej: 12345.pdf)
 * @param {string} [options.title]    - Título para el share nativo
 * @param {string} [options.text]     - Texto adicional para el share nativo
 * @returns {Promise<{ shared: boolean, downloaded: boolean, aborted?: boolean }>}
 */
export async function compartirODescargarPdf({ html, filename = 'reporte.pdf', title = 'Reporte de Calidad', text = '' }) {
    const blob = await generarPdfBlob(html, filename);
    const file = new File([blob], filename, { type: 'application/pdf' });

    // 1. Web Share API con archivos (Android Chrome, iOS Safari 15.1+, Edge)
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title, text });
            return { shared: true, downloaded: false };
        } catch (shareErr) {
            if (shareErr.name === 'AbortError') {
                // Usuario cerró el selector nativo sin elegir destino
                return { shared: false, downloaded: false, aborted: true };
            }
            console.warn('[PDF] navigator.share falló, usando descarga directa:', shareErr.message);
        }
    }

    // 2. Fallback: descarga directa del archivo en el navegador
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

    // Si hay texto formateado, copiarlo al portapapeles para facilitar el envío manual en PC/Desktop
    if (text && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {}
    }

    return { shared: false, downloaded: true };
}

// Precalentar librerías y fuentes en segundo plano tras cargar la aplicación
if (typeof window !== 'undefined') {
    setTimeout(() => {
        cargarJsPdf().catch(() => {});
        cargarHtml2Pdf().catch(() => {});
        precalentarFuentes().catch(() => {});
    }, 400);
}
