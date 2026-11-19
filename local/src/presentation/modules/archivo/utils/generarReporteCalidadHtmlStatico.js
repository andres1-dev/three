/**
 * Genera el documento HTML estático (sin scripts) del reporte de calidad
 * reutilizando la MISMA plantilla oficial que ve el usuario al pulsar «Ver».
 *
 * El documento resultante es idéntico al de la plantilla de impresión
 * (por defecto reports/calidad.html) y sirve tanto para PDF en el
 * cliente (html2pdf) como para el adjunto .pdf que convierte el servicio de
 * correo (GAS) — por eso los íconos FontAwesome se incrustan como SVG inline.
 */

// ── FontAwesome SVGs Oficiales (Free 6.5.2) ───────────────────────────

const FA_ICONS = {
    'user-check': {
        vb: '0 0 640 512',
        d: 'M96 128a128 128 0 1 1 256 0A128 128 0 1 1 96 128zM0 482.3C0 383.8 79.8 304 178.3 304h91.4C368.2 304 448 383.8 448 482.3c0 16.4-13.3 29.7-29.7 29.7H29.7C13.3 512 0 498.7 0 482.3zM625 177L497 305c-9.4 9.4-24.6 9.4-33.9 0l-64-64c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l47 47L591 143c9.4-9.4 24.6-9.4 33.9 0s9.4 24.6 0 33.9z'
    },
    'store': {
        vb: '0 0 576 512',
        d: 'M547.6 103.8L490.3 13.1C485.2 5 476.1 0 466.4 0H109.6C99.9 0 90.8 5 85.7 13.1L28.3 103.8c-29.6 46.8-3.4 111.9 51.9 119.4c4 .5 8.1 .8 12.1 .8c26.1 0 49.3-11.4 65.2-29c15.9 17.6 39.1 29 65.2 29c26.1 0 49.3-11.4 65.2-29c15.9 17.6 39.1 29 65.2 29c26.2 0 49.3-11.4 65.2-29c16 17.6 39.1 29 65.2 29c4.1 0 8.1-.3 12.1-.8c55.5-7.4 81.8-72.5 52.1-119.4zM499.7 254.9l-.1 0c-5.3 .7-10.7 1.1-16.2 1.1c-12.4 0-24.3-1.9-35.4-5.3V384H128V250.6c-11.2 3.5-23.2 5.4-35.6 5.4c-5.5 0-11-.4-16.3-1.1l-.1 0c-4.1-.6-8.1-1.3-12-2.3V384v64c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V384 252.6c-4 1-8 1.8-12.3 2.3z'
    },
    'clipboard-list': {
        vb: '0 0 384 512',
        d: 'M192 0c-41.8 0-77.4 26.7-90.5 64H64C28.7 64 0 92.7 0 128V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V128c0-35.3-28.7-64-64-64H282.5C269.4 26.7 233.8 0 192 0zm0 64a32 32 0 1 1 0 64 32 32 0 1 1 0-64zM72 272a24 24 0 1 1 48 0 24 24 0 1 1 -48 0zm104-16H304c8.8 0 16 7.2 16 16s-7.2 16-16 16H176c-8.8 0-16-7.2-16-16s7.2-16 16-16zM72 368a24 24 0 1 1 48 0 24 24 0 1 1 -48 0zm88 0c0-8.8 7.2-16 16-16H304c8.8 0 16 7.2 16 16s-7.2 16-16 16H176c-8.8 0-16-7.2-16-16z'
    },
    'truck-ramp-box': {
        vb: '0 0 640 512',
        d: 'M640 0V400c0 61.9-50.1 112-112 112c-61 0-110.5-48.7-112-109.3L48.4 502.9c-17.1 4.6-34.6-5.4-39.3-22.5s5.4-34.6 22.5-39.3L352 353.8V64c0-35.3 28.7-64 64-64H640zM576 400a48 48 0 1 0 -96 0 48 48 0 1 0 96 0zM23.1 207.7c-4.6-17.1 5.6-34.6 22.6-39.2l46.4-12.4 20.7 77.3c2.3 8.5 11.1 13.6 19.6 11.3l30.9-8.3c8.5-2.3 13.6-11.1 11.3-19.6l-20.7-77.3 46.4-12.4c17.1-4.6 34.6 5.6 39.2 22.6l41.4 154.5c4.6 17.1-5.6 34.6-22.6 39.2L103.7 384.9c-17.1 4.6-34.6-5.6-39.2-22.6L23.1 207.7z'
    },
    'layer-group': {
        vb: '0 0 576 512',
        d: 'M264.5 5.2c14.9-6.9 32.1-6.9 47 0l218.6 101c8.5 3.9 13.9 12.4 13.9 21.8s-5.4 17.9-13.9 21.8l-218.6 101c-14.9 6.9-32.1 6.9-47 0L45.9 149.8C37.4 145.8 32 137.3 32 128s5.4-17.9 13.9-21.8L264.5 5.2zM476.9 209.6l53.2 24.6c8.5 3.9 13.9 12.4 13.9 21.8s-5.4 17.9-13.9 21.8l-218.6 101c-14.9 6.9-32.1 6.9-47 0L45.9 277.8C37.4 273.8 32 265.3 32 256s5.4-17.9 13.9-21.8l53.2-24.6 152 70.2c23.4 10.8 50.4 10.8 73.8 0l152-70.2zm-152 198.2l152-70.2 53.2 24.6c8.5 3.9 13.9 12.4 13.9 21.8s-5.4 17.9-13.9 21.8l-218.6 101c-14.9 6.9-32.1 6.9-47 0L45.9 405.8C37.4 401.8 32 393.3 32 384s5.4-17.9 13.9-21.8l53.2-24.6 152 70.2c23.4 10.8 50.4 10.8 73.8 0z'
    },
    'scissors': {
        vb: '0 0 512 512',
        d: 'M256 192l-39.5-39.5c4.9-12.6 7.5-26.2 7.5-40.5C224 50.1 173.9 0 112 0S0 50.1 0 112s50.1 112 112 112c14.3 0 27.9-2.7 40.5-7.5L192 256l-39.5 39.5c-12.6-4.9-26.2-7.5-40.5-7.5C50.1 288 0 338.1 0 400s50.1 112 112 112s112-50.1 112-112c0-14.3-2.7-27.9-7.5-40.5L499.2 76.8c7.1-7.1 7.1-18.5 0-25.6c-28.3-28.3-74.1-28.3-102.4 0L256 192zm22.6 150.6L396.8 460.8c28.3 28.3 74.1 28.3 102.4 0c7.1-7.1 7.1-18.5 0-25.6L342.6 278.6l-64 64zM64 112a48 48 0 1 1 96 0 48 48 0 1 1 -96 0zm48 240a48 48 0 1 1 0 96 48 48 0 1 1 0-96z'
    },
    'money-bill': {
        vb: '0 0 576 512',
        d: 'M64 64C28.7 64 0 92.7 0 128V384c0 35.3 28.7 64 64 64H512c35.3 0 64-28.7 64-64V128c0-35.3-28.7-64-64-64H64zm64 320H64V320c35.3 0 64 28.7 64 64zM64 192V128h64c0 35.3-28.7 64-64 64zM448 384c0-35.3 28.7-64 64-64v64H448zm64-192c-35.3 0-64-28.7-64-64h64v64zM288 160a96 96 0 1 1 0 192 96 96 0 1 1 0-192z'
    },
    'tag': {
        vb: '0 0 448 512',
        d: 'M0 80V229.5c0 17 6.7 33.3 18.7 45.3l176 176c25 25 65.5 25 90.5 0L418.7 317.3c25-25 25-65.5 0-90.5l-176-176c-12-12-28.3-18.7-45.3-18.7H48C21.5 32 0 53.5 0 80zm112 32a32 32 0 1 1 0 64 32 32 0 1 1 0-64z'
    },
    'droplet': {
        vb: '0 0 384 512',
        d: 'M192 512C86 512 0 426 0 320C0 228.8 130.2 57.7 166.6 11.7C172.6 4.2 181.5 0 191.1 0h1.8c9.6 0 18.5 4.2 24.5 11.7C253.8 57.7 384 228.8 384 320c0 106-86 192-192 192zM96 336c0-8.8-7.2-16-16-16s-16 7.2-16 16c0 61.9 50.1 112 112 112c8.8 0 16-7.2 16-16s-7.2-16-16-16c-44.2 0-80-35.8-80-80z'
    },
    'circle-dot': {
        vb: '0 0 512 512',
        d: 'M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zm0-352a96 96 0 1 1 0 192 96 96 0 1 1 0-192z'
    },
    'box-open': {
        vb: '0 0 640 512',
        d: 'M58.9 42.1c3-6.1 9.6-9.6 16.3-8.7L320 64 564.8 33.4c6.7-.8 13.3 2.7 16.3 8.7l41.7 83.4c9 17.9-.6 39.6-19.8 45.1L439.6 217.3c-13.9 4-28.8-1.9-36.2-14.3L320 64 236.6 203c-7.4 12.4-22.3 18.3-36.2 14.3L37.1 170.6c-19.3-5.5-28.8-27.2-19.8-45.1L58.9 42.1zM321.1 128l54.9 91.4c14.9 24.8 44.6 36.6 72.5 28.6L576 211.6v167c0 22-15 41.2-36.4 46.6l-204.1 51c-10.2 2.6-20.9 2.6-31 0l-204.1-51C79 419.7 64 400.5 64 378.5v-167L191.6 248c27.8 8 57.6-3.8 72.5-28.6L318.9 128h2.2z'
    },
    'triangle-exclamation': {
        vb: '0 0 512 512',
        d: 'M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7 .2 40.1S486.3 480 472 480H40c-14.3 0-27.6-7.7-34.7-20.1s-7-27.8 .2-40.1l216-368C228.7 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24V296c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z'
    },
    'clipboard-check': {
        vb: '0 0 384 512',
        d: 'M192 0c-41.8 0-77.4 26.7-90.5 64H64C28.7 64 0 92.7 0 128V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V128c0-35.3-28.7-64-64-64H282.5C269.4 26.7 233.8 0 192 0zm0 64a32 32 0 1 1 0 64 32 32 0 1 1 0-64zM305 273L177 401c-9.4 9.4-24.6 9.4-33.9 0L79 337c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l47 47L271 239c9.4-9.4 24.6-9.4 33.9 0s9.4 24.6 0 33.9z'
    },
    'comment-dots': {
        vb: '0 0 512 512',
        d: 'M256 448c141.4 0 256-93.1 256-208S397.4 32 256 32S0 125.1 0 240c0 45.1 17.7 86.8 47.7 120.9c-1.9 24.5-11.4 46.3-21.4 62.9c-5.5 9.2-11.1 16.6-15.2 21.6c-2.1 2.5-3.7 4.4-4.9 5.7c-.6 .6-1 1.1-1.3 1.4l-.3 .3 0 0 0 0 0 0 0 0c-4.6 4.6-5.9 11.4-3.4 17.4c2.5 6 8.3 9.9 14.8 9.9c28.7 0 57.6-8.9 81.6-19.3c22.9-10 42.4-21.9 54.3-30.6c31.8 11.5 67 17.9 104.1 17.9zM128 208a32 32 0 1 1 0 64 32 32 0 1 1 0-64zm128 0a32 32 0 1 1 0 64 32 32 0 1 1 0-64zm96 32a32 32 0 1 1 64 0 32 32 0 1 1 -64 0z'
    },
    'signature': {
        vb: '0 0 640 512',
        d: 'M192 128c0-17.7 14.3-32 32-32s32 14.3 32 32v7.8c0 27.7-2.4 55.3-7.1 82.5l-84.4 25.3c-40.6 12.2-68.4 49.6-68.4 92v71.9c0 40 32.5 72.5 72.5 72.5c26 0 50-13.9 62.9-36.5l13.9-24.3c26.8-47 46.5-97.7 58.4-150.5l94.4-28.3-12.5 37.5c-3.3 9.8-1.6 20.5 4.4 28.8s15.7 13.3 26 13.3H544c17.7 0 32-14.3 32-32s-14.3-32-32-32H460.4l18-53.9c3.8-11.3 .9-23.8-7.4-32.4s-20.7-11.8-32.2-8.4L316.4 198.1c2.4-20.7 3.6-41.4 3.6-62.3V128c0-53-43-96-96-96s-96 43-96 96v32c0 17.7 14.3 32 32 32s32-14.3 32-32V128zm-9.2 177l49-14.7c-10.4 33.8-24.5 66.4-42.1 97.2l-13.9 24.3c-1.5 2.6-4.3 4.3-7.4 4.3c-4.7 0-8.5-3.8-8.5-8.5V335.6c0-14.1 9.3-26.6 22.8-30.7zM24 368c-13.3 0-24 10.7-24 24s10.7 24 24 24H64.3c-.2-2.8-.3-5.6-.3-8.5V368H24zm592 48c13.3 0 24-10.7 24-24s-10.7-24-24-24H305.9c-6.7 16.3-14.2 32.3-22.3 48H616z'
    },
    'circle-nodes': {
        vb: '0 0 512 512',
        d: 'M418.4 157.9c35.3-8.3 61.6-40 61.6-77.9c0-44.2-35.8-80-80-80c-43.4 0-78.7 34.5-80 77.5L136.2 151.1C121.7 136.8 101.9 128 80 128c-44.2 0-80 35.8-80 80s35.8 80 80 80c12.2 0 23.8-2.7 34.1-7.6L259.7 407.8c-2.4 7.6-3.7 15.8-3.7 24.2c0 44.2 35.8 80 80 80s80-35.8 80-80c0-27.7-14-52.1-35.4-66.4l37.8-207.7zM156.3 232.2c2.2-6.9 3.5-14.2 3.7-21.7l183.8-73.5c3.6 3.5 7.4 6.7 11.6 9.5L317.6 354.1c-5.5 1.3-10.8 3.1-15.8 5.5L156.3 232.2z'
    },
    'wave-square': {
        vb: '0 0 640 512',
        d: 'M128 64c0-17.7 14.3-32 32-32H320c17.7 0 32 14.3 32 32V416h96V256c0-17.7 14.3-32 32-32H608c17.7 0 32 14.3 32 32s-14.3 32-32 32H512V448c0 17.7-14.3 32-32 32H320c-17.7 0-32-14.3-32-32V96H192V256c0 17.7-14.3 32-32 32H32c-17.7 0-32-14.3-32-32s14.3-32 32-32h96V64z'
    },
    'ruler': {
        vb: '0 0 512 512',
        d: 'M177.9 494.1c-18.7 18.7-49.1 18.7-67.9 0L17.9 401.9c-18.7-18.7-18.7-49.1 0-67.9l50.7-50.7 48 48c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-48-48 41.4-41.4 48 48c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-48-48 41.4-41.4 48 48c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-48-48 41.4-41.4 48 48c6.2 6.2 16.4 6.2 22.6 0s6.2-16.4 0-22.6l-48-48 50.7-50.7c18.7-18.7 49.1-18.7 67.9 0l92.1 92.1c18.7 18.7 18.7 49.1 0 67.9L177.9 494.1z'
    },
    'anchor': {
        vb: '0 0 576 512',
        d: 'M320 96a32 32 0 1 1 -64 0 32 32 0 1 1 64 0zm21.1 80C367 158.8 384 129.4 384 96c0-53-43-96-96-96s-96 43-96 96c0 33.4 17 62.8 42.9 80L224 176c-17.7 0-32 14.3-32 32s14.3 32 32 32l32 0 0 208-48 0c-53 0-96-43-96-96l0-6.1 7 7c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9L97 263c-9.4-9.4-24.6-9.4-33.9 0L7 319c-9.4 9.4-9.4 24.6 0 33.9s24.6 9.4 33.9 0l7-7 0 6.1c0 88.4 71.6 160 160 160l80 0 80 0c88.4 0 160-71.6 160-160l0-6.1 7 7c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-56-56c-9.4-9.4-24.6-9.4-33.9 0l-56 56c-9.4 9.4-9.4 24.6 0 33.9s24.6 9.4 33.9 0l7-7 0 6.1c0 53-43 96-96 96l-48 0 0-208 32 0c17.7 0 32-14.3 32-32s-14.3-32-32-32l-10.9 0z'
    },
    'grip-lines': {
        vb: '0 0 448 512',
        d: 'M32 288c-17.7 0-32 14.3-32 32s14.3 32 32 32H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H32zm0-128c-17.7 0-32 14.3-32 32s14.3 32 32 32H416c17.7 0 32-14.3 32-32s-14.3-32-32-32H32z'
    },
    'bookmark': {
        vb: '0 0 384 512',
        d: 'M0 48C0 21.5 21.5 0 48 0l0 48V441.4l130.1-92.9c8.3-6 19.6-6 27.9 0L336 441.4V48H48V0H336c26.5 0 48 21.5 48 48V488c0 9.2-5.1 17.6-13.3 21.7s-17.9 3.7-25.4-1.1L192 397.5 38.7 508.6c-7.5 4.8-17.1 5.2-25.4 1.1S0 497.2 0 488V48z'
    }
};
// ════════════════════════════════════════════════════════════════════
//  REUTILIZACIÓN DE LA PLANTILLA OFICIAL DE IMPRESIÓN
// ═══════════════════════════════════════════════════════════════════
//
//  El PDF y el adjunto se generan con EXACTAMENTE la misma plantilla que
//  abre el botón «Ver» (reports/calidad.html): se renderiza en un
//  <iframe> oculto del mismo origen y de allí se extraen los estilos y el
//  nodo `.sheet` ya construido. Así la vista y el documento enviado nunca
//  se desincronizan.
//
//    · datos  → localStorage 'printReporteCalidad' (idéntico al flujo «Ver»)
//    · CSS    → <style> de la plantilla (y CSS locales incrustados vía fetch)
//    · íconos → FontAwesome <i class="fas fa-x"> reemplazados por SVG inline
//               para que GAS / html2canvas no dependan de la CDN.

const PLANTILLA_DEFECTO = 'calidad.html';
const STORAGE_KEY       = 'printReporteCalidad';
const TIMEOUT_RENDER    = 15000;   // ms máximos esperando el render de la plantilla

/**
 * URL absoluta de una plantilla dentro del mismo deploy.
 * Se calcula a partir de este módulo (import.meta.url) para que la ruta sea
 * válida tanto desde la SPA como desde reports/*.html.
 * @param {string} nombre - Nombre del archivo (ej: 'calidad.html')
 * @returns {string}
 */
function rutaPlantilla(nombre) {
    return new URL(`../../../../../reports/${nombre}`, import.meta.url).href;
}

/**
 * Escapa texto para insertarlo como contenido HTML.
 * @param {*} valor
 * @returns {string}
 */
function escaparHtml(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Convierte un ícono FontAwesome en SVG vectorial inline.
 * El color se hereda del texto (`currentColor`) para respetar cada contexto.
 * @param {string} nombre - Clave de FA_ICONS (ej: 'clipboard-list')
 * @returns {string} SVG inline o cadena vacía si el ícono no está mapeado
 */
function iconoSvgInline(nombre) {
    const icon = FA_ICONS[nombre];
    if (!icon) return '';

    const [, , vbW, vbH] = String(icon.vb).split(/\s+/).map(Number);
    const ratio = (vbW && vbH) ? (vbW / vbH) : 1;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.vb}" `
         + `style="width:${ratio.toFixed(3)}em;height:1em;fill:currentColor;vertical-align:-0.15em;display:inline-block;" `
         + `aria-hidden="true"><path fill="currentColor" d="${icon.d}"/></svg>`;
}

/**
 * Sustituye todos los <i class="fas fa-x"></i> del marcado por su SVG inline.
 * @param {string} html
 * @returns {string}
 */
function inyectarIconosInline(html) {
    return String(html).replace(/<i\b[^>]*class="([^"]*)"[^>]*>\s*<\/i>/gi, (match, clases) => {
        const tokens = String(clases).toLowerCase().match(/\bfa-[a-z0-9-]+/g) || [];
        const nombre = tokens.map(t => t.slice(3)).find(n => FA_ICONS[n]);
        if (!nombre) return match;
        return iconoSvgInline(nombre) || match;
    });
}

let _cssCache = null;
let _externosCache = null;

/**
 * ¿La plantilla ya terminó de renderizar el reporte?
 * @param {Document} doc
 * @returns {boolean}
 */
function plantillaRenderizada(doc) {
    const sheet = doc?.querySelector('.sheet');
    if (!sheet) return false;
    if (/cargando/i.test(sheet.textContent || '')) return false;
    return !!sheet.querySelector('.header-block, .header-main, .section-card, .liquidacion-table');
}

/**
 * Renderiza la plantilla oficial en un iframe oculto y resuelve cuando la hoja
 * del reporte está lista.
 * @param {string} plantilla - Nombre del archivo de plantilla
 * @returns {Promise<{ doc: Document, cleanup: () => void }>}
 */
function montarPlantilla(plantilla) {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement('iframe');

        // El iframe debe estar en el flujo del documento para que el navegador
        // ejecute los módulos y aplique los estilos, pero fuera de la vista.
        Object.assign(iframe.style, {
            position:      'absolute',
            top:           '0',
            left:          '-10000px',
            width:         '794px',    // ~A4 a 96dpi
            height:        '1122px',
            border:        'none',
            opacity:       '0',
            pointerEvents: 'none',
            zIndex:        '-9999'
        });
        iframe.setAttribute('aria-hidden', 'true');
        iframe.setAttribute('title', 'Plantilla de impresión del reporte');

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
            reject(new Error(`La plantilla "${plantilla}" tardó demasiado en renderizar el reporte`));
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

        // Un único vigilante con polling ultra-rápido (20ms)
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

/**
 * Recopila el CSS del documento renderizado: estilos embebidos + hojas locales
 * incrustadas (fetch). Las hojas de CDN se conservan como <link>.
 * Utiliza caché en memoria para no repetir fetches.
 * @param {Document} doc - Documento de la plantilla ya renderizada
 * @returns {Promise<{ css: string, externos: string[] }>}
 */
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
            // Hoja del propio deploy → se incrusta para que el documento sea autocontenido
            try {
                const res = await fetch(url.href, { cache: 'force-cache' });
                if (res.ok) {
                    const css = await res.text();
                    if (css.trim()) estilos.push(css);
                }
            } catch (_) { /* hoja local no disponible: se ignora */ }
        } else {
            externos.push(url.href);   // Google Fonts / FontAwesome (CDN)
        }
    }

    _cssCache = estilos.join('\n');
    _externosCache = externos;

    return { css: _cssCache, externos: _externosCache };
}

/**
 * Ensambla el documento HTML estático y autocontenido.
 * @param {{ titulo: string, css: string, links: string[], sheetHtml: string }} partes
 * @returns {string}
 */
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

    /* ── Ajustes para documento suelto (impresión / PDF) ── */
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
 * Genera un documento HTML estático (autocontenido, sin scripts) del reporte de
 * calidad usando la MISMA plantilla oficial que abre el botón «Ver».
 *
 * @param {Object} raw - Datos crudos del reporte (Supabase / EF archivo)
 * @param {Object} [opciones]
 * @param {string} [opciones.plantilla='calidad.html'] - Plantilla oficial a reutilizar
 * @param {string} [opciones.titulo] - Título del documento
 * @returns {Promise<string>} Documento HTML completo listo para PDF / adjunto
 */
export async function generarReporteCalidadHtmlStatico(raw, opciones = {}) {
    const plantilla = opciones.plantilla || PLANTILLA_DEFECTO;
    const idReporte = raw?.id_reporte || raw?.ID || 'S/N';
    const titulo    = opciones.titulo || `Reporte de Calidad #${idReporte}`;

    // La plantilla lee los datos del mismo almacenamiento que usa el flujo «Ver»
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(raw ?? {}));
    } catch (_) { /* almacenamiento no disponible: la plantilla mostrará el aviso */ }

    const { doc, cleanup } = await montarPlantilla(plantilla);

    try {
        const sheet = doc.querySelector('.sheet');
        if (!sheet) throw new Error(`La plantilla "${plantilla}" no generó la hoja del reporte`);

        const { css, externos } = await extraerEstilos(doc);
        const sheetHtml = inyectarIconosInline(sheet.outerHTML);

        return construirDocumento({ titulo, css, links: externos, sheetHtml });
    } finally {
        cleanup();
    }
}
