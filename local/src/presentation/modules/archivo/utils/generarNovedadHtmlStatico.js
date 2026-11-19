/**
 * generarNovedadHtmlStatico.js
 * Genera el documento HTML estático (listo para PDF y compartir) de la novedad de producción
 * utilizando la Arquitectura Hexagonal (HtmlNovedadRenderer + NovedadEntity).
 *
 * Los íconos FontAwesome se incrustan como SVG inline para que el documento
 * sea autocontenido y funcione correctamente en contextos sin acceso a la CDN
 * (PDF vía SVG foreignObject, adjuntos de correo, etc.).
 */

import { NovedadEntity }        from '/src/core/report-entities/novedad/NovedadEntity.js';
import { HtmlNovedadRenderer }   from '/src/infrastructure/report-renderers/HtmlNovedadRenderer.js';
import { inyectarIconosInline }  from '/src/presentation/report-components/shared/reportIcons.js';

let _cssTokensCache = null;
let _cssPrintCache = null;

async function cargarEstilos() {
    if (_cssTokensCache && _cssPrintCache) {
        return { tokens: _cssTokensCache, print: _cssPrintCache };
    }
    try {
        const [rTokens, rPrint] = await Promise.all([
            fetch('/assets/css/reporte-tokens.css').then(r => r.text()),
            fetch('/assets/css/reporte-print.css').then(r => r.text())
        ]);
        _cssTokensCache = rTokens;
        _cssPrintCache = rPrint;
        return { tokens: _cssTokensCache, print: _cssPrintCache };
    } catch (_) {
        return { tokens: '', print: '' };
    }
}

/**
 * Convierte el código QR a un Data URL (base64) para que se incluya de forma
 * autocontenida sin requerir llamadas externas a la red en la generación de PDF o correo.
 * @param {string} valor
 * @returns {Promise<string|null>}
 */
async function obtenerQrDataUrl(valor) {
    if (!valor) return null;
    const url = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(valor)}&color=3F51B5`;

    // 1. Intento por fetch directo a Blob
    try {
        const resp = await fetch(url, { mode: 'cors' });
        if (resp.ok) {
            const blob = await resp.blob();
            const dataUrl = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result);
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(blob);
            });
            if (dataUrl) return dataUrl;
        }
    } catch (_) {}

    // 2. Intento por elemento Image + canvas
    try {
        const dataUrl = await new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth || 150;
                    canvas.height = img.naturalHeight || 150;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                    resolve(canvas.toDataURL('image/png'));
                } catch (_) {
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            img.src = url;
            setTimeout(() => resolve(null), 2000);
        });
        if (dataUrl) return dataUrl;
    } catch (_) {}

    return null;
}

/**
 * Genera documento HTML completo para exportar a PDF o enviar.
 * Los íconos FontAwesome se convierten a SVG inline para que el documento
 * sea autocontenido y no dependa de la CDN (necesario para PDF y correo).
 * @param {Object|NovedadEntity} novedadData
 * @returns {Promise<string>} Documento HTML completo con <!DOCTYPE html>
 */
export async function generarNovedadHtmlStatico(novedadData) {
    const novedad = (novedadData instanceof NovedadEntity)
        ? novedadData
        : new NovedadEntity(novedadData);

    // Pre-cargar QR en Base64 para que el SVG foreignObject del PDF y los adjuntos no fallen por bloqueos de red
    if (!novedad.qrDataUrl) {
        const qrSource = novedad.imagen || novedad.idNovedad;
        novedad.qrDataUrl = await obtenerQrDataUrl(qrSource);
    }

    const renderer = new HtmlNovedadRenderer();
    let bodyHtml = inyectarIconosInline(renderer.render(novedad));

    // Reemplazar cualquier URL de qrserver residual con el Data URL si fue generado
    if (novedad.qrDataUrl) {
        bodyHtml = bodyHtml.replace(/https:\/\/api\.qrserver\.com\/v1\/create-qr-code\/[^\s"'>]+/g, novedad.qrDataUrl);
    }

    const { tokens, print } = await cargarEstilos();

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Reporte Novedad — ${novedad.idNovedad || 'NOV'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@700;800&display=swap" rel="stylesheet">
  <style>
    ${tokens}
    ${print}
    body {
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      font-size: 9pt;
      color: var(--text-body, #334155);
      background: #ffffff;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 210mm;
      min-height: 297mm;
      background: #ffffff;
      margin: 0 auto;
      padding: 12mm 14mm 10mm;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

/**
 * Genera el texto formateado para compartir la novedad vía WhatsApp.
 * @param {Object} nov
 * @returns {string}
 */
export function generarMensajeWhatsAppNovedad(nov) {
    const id = nov.idNovedad || nov.id || 'S/N';
    const op = nov.op || nov.lote || '—';
    const ref = nov.referencia || '—';
    const planta = (typeof nov.planta === 'object' ? nov.planta?.nombre : nov.planta) || 'Taller';
    const area = nov.area || 'GENERAL';
    const tipo = nov.tipoNovedad || nov.tipo_novedad || 'NOVEDAD';
    const estado = (nov.estado || 'PENDIENTE').toUpperCase();
    const cant = nov.cantidadSolicitada || nov.cantidad || 0;

    let msg = `*REPORTE DE NOVEDAD DE PRODUCCIÓN*\n`
        + `*ID:* ${id}\n`
        + `*OP / Lote:* ${op} (Ref: ${ref})\n`
        + `*Planta / Taller:* ${planta}\n`
        + `*Área:* ${area} | *Tipo:* ${tipo}\n`
        + `*Cantidad afectada:* ${cant} und\n`
        + `*Estado:* ${estado}\n`;

    if (nov.descripcion) {
        msg += `*Descripción:* ${nov.descripcion}\n`;
    }

    if (nov.cobro) {
        msg += `*Cobro:* ${String(nov.cobro).replace(/_/g, ' ')}\n`;
    }

    if (nov.comentarios) {
        msg += `*Resolución:* ${nov.comentarios}\n`;
    }

    return msg;
}
