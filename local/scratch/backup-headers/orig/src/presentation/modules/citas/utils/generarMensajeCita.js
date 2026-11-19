/**
 * generarMensajeCita.js
 * Genera el mensaje de WhatsApp para compartir una cita de pedido.
 * Usa el mismo estilo legacy (comillas simples, sin emojis en tablas)
 * que ya se usa en generarMensajeWhatsAppCalidad.js.
 */

import { compartirWhatsApp } from '../../archivo/utils/generarMensajeWhatsAppCalidad.js';

// Re-exportar para uso directo desde CitasModule
export { compartirWhatsApp };

// ── Helpers ───────────────────────────────────────────────────────────────────

function padR(str, len) { return String(str).padEnd(len, ' '); }
function padL(str, len) { return String(str).padStart(len, ' '); }

function formatearFechaHora(fechaCita, horaCita) {
    if (!fechaCita) return '—';
    try {
        const [y, m, d] = fechaCita.split('-').map(Number);
        const fecha = new Date(y, m - 1, d);
        const fechaStr = fecha.toLocaleDateString('es-CO', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
        const horaStr = horaCita ? _formatHora12(horaCita) : '';
        return horaStr ? `${fechaStr} · ${horaStr}` : fechaStr;
    } catch (_) {
        return fechaCita;
    }
}

function _formatHora12(hora) {
    try {
        const [h, min] = hora.split(':').map(Number);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12  = h % 12 || 12;
        return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
    } catch (_) {
        return hora;
    }
}

// ── Renderizado de Curva (estilo WhatsApp legacy) ─────────────────────────────

function renderCurvaWhatsApp(extensiones) {
    if (!extensiones || !extensiones.length) return '';

    // Construir matriz
    const tallasSet = new Set();
    extensiones.forEach(i => tallasSet.add(i.talla));
    const tallas = Array.from(tallasSet);

    const colorMap = new Map();
    extensiones.forEach(i => {
        const color = (i.color || 'ÚNICO').trim();
        if (!colorMap.has(color)) colorMap.set(color, { color, cantidades: {} });
        colorMap.get(color).cantidades[i.talla] =
            (colorMap.get(color).cantidades[i.talla] || 0) + i.cantidad;
    });
    const filas = Array.from(colorMap.values());

    // Anchos de columna
    const colColorW = Math.max(6, ...filas.map(f => f.color.length));
    const colTallaW = Math.max(4, ...tallas.map(t => t.length));
    const colTotW   = 4;

    let res = '*CURVA DE PRODUCCIÓN:*\n\n';

    // Encabezado
    const hTallas = tallas.map(t => padL(t, colTallaW)).join(' | ');
    res += `\`${padR('COLOR', colColorW)} | ${hTallas} | ${padL('TOT', colTotW)}\`\n`;

    // Filas de colores
    filas.forEach(fila => {
        let totalFila = 0;
        const celdasTalla = tallas.map(t => {
            const c = fila.cantidades[t] || 0;
            totalFila += c;
            return padL(c > 0 ? c : '—', colTallaW);
        }).join(' | ');
        res += `\`${padR(fila.color, colColorW)} | ${celdasTalla} | ${padL(totalFila, colTotW)}\`\n`;
    });

    // Fila TOTAL
    const totPorTalla = tallas.map(t => {
        const tot = filas.reduce((s, f) => s + (f.cantidades[t] || 0), 0);
        return padL(tot, colTallaW);
    }).join(' | ');
    const granTotal = filas.reduce((s, f) =>
        s + Object.values(f.cantidades).reduce((ss, v) => ss + v, 0), 0);
    res += `\`${padR('TOTAL', colColorW)} | ${totPorTalla} | ${padL(granTotal, colTotW)}\`\n\n`;

    return res;
}

// ── API pública ───────────────────────────────────────────────────────────────

/**
 * Genera el mensaje de WhatsApp para una cita.
 *
 * @param {Object} cita
 * @param {string}  cita.op
 * @param {string}  cita.lote
 * @param {string}  cita.planta
 * @param {string}  cita.referencia
 * @param {string}  cita.proceso
 * @param {string}  cita.genero
 * @param {number}  cita.cantidadTotal
 * @param {string}  cita.fechaCita        - yyyy-MM-dd
 * @param {string}  cita.horaCita         - HH:mm
 * @param {Array}   cita.extensiones      - [{ talla, color, cantidad }]
 * @param {string}  cita.observaciones
 * @param {string}  cita.urlPedido        - URL pública del pedido
 * @param {string}  cita.nombreProductora
 *
 * @returns {string} Mensaje formateado para WhatsApp
 */
export function generarMensajeCita(cita) {
    if (!cita) return '';

    const taller      = (cita.planta || cita.nombreProductora || 'TALLER').toUpperCase();
    const fechaHora   = formatearFechaHora(cita.fechaCita, cita.horaCita);
    const op          = cita.op || cita.lote || 'N/A';
    const referencia  = cita.referencia || 'N/A';
    const genero      = (cita.genero || '').toUpperCase() || 'N/A';
    const proceso     = (cita.proceso || '').toUpperCase() || 'N/A';
    const cantidad    = Number(cita.cantidadTotal || cita.cantidad || 0);
    const cuento      = cita.cuento || cita.modulo || cita.linea || '';
    const urlPedido   = cita.urlPedido || '';
    const observaciones = (cita.observaciones || '').trim();

    let msg = '';
    msg += `*${taller}*\n\n`;

    msg += `*Orden:* ${op}\n`;
    msg += `*Referencia:* ${referencia}\n`;
    msg += `*Proceso:* ${proceso}\n`;
    msg += `*Género:* ${genero}\n`;
    if (cantidad > 0) msg += `*Cantidad:* ${cantidad.toLocaleString()}\n`;
    if (cuento && cuento !== '—' && cuento !== '-') msg += `*Línea:* ${cuento}\n`;
    msg += '\n';
    msg += `*Fecha de cita:* ${fechaHora}\n\n`;

    // Curva
    const curvaTxt = renderCurvaWhatsApp(cita.extensiones || []);
    if (curvaTxt) msg += curvaTxt;

    // Observaciones
    msg += '*OBSERVACIONES:*\n\n';
    if (observaciones) {
        msg += `_${observaciones}_\n\n`;
    } else {
        msg += '_Sin observaciones adicionales._\n\n';
    }

    // Link de pedido
    if (urlPedido) {
        msg += `*Realizar pedido:* ${urlPedido}\n`;
    }

    return msg;
}
