/**
 * Generador de mensaje de programación diaria del Rutero para compartir.
 * Usa el mismo patrón que generarMensajeWhatsAppCalidad.js:
 * navigator.share (texto plano, sin URL) → fallback clipboard + wa.me.
 */

const TIPO_LABEL = {
    AUDITORIA_INICIAL:    'Auditoría Inicial',
    AUDITORIA_INTERMEDIA: 'Auditoría Intermedia',
    AUDITORIA_FINAL:      'Auditoría Final (100%)',
    SEGUIMIENTO_CALIDAD:  'Seguimiento de Calidad',
    AUDITORIA_PLANTA:     'Auditoría de Planta',
    AUDITORIA:            'Auditoría',
};

const DESTINO_LABEL = {
    CONFECCION:  'Confección',
    CORTE:       'Corte',
    TERMINACION: 'Terminación',
    LAVANDERIA:  'Lavandería',
};

/**
 * Formatea una fecha ISO a "miércoles 18 de noviembre".
 */
function formatFechaLarga(isoDate) {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const fecha = new Date(y, m - 1, d);
    return fecha.toLocaleDateString('es-CO', {
        weekday: 'long', day: 'numeric', month: 'long'
    });
}

/**
 * Genera el texto de la programación del día para compartir.
 *
 * @param {Object} params
 * @param {Array}  params.visitas     — visitas del día con estado ya calculado
 * @param {string} params.fecha       — YYYY-MM-DD del día que se envía
 * @param {Object} params.currentUser
 * @returns {string}
 */
export function generarMensajeProgramacionRutero({ visitas, fecha, currentUser }) {
    const nombre = currentUser?.nombre || currentUser?.displayName || currentUser?.nombre_completo || 'Auditor';
    const fechaLarga = formatFechaLarga(fecha);

    const pendientes = visitas.filter(v => v._estado !== 'VISITADO' && v._estado !== 'REPROGRAMADO' && v._estado !== 'CANCELADO');

    if (!pendientes.length) {
        return `📋 *RUTERO DE CALIDAD*\n${fechaLarga.toUpperCase()}\n\nAuditor: ${nombre}\n\n_Sin visitas programadas para este día._`;
    }

    const lineas = pendientes.map((v, i) => {
        const tipo    = TIPO_LABEL[v.tipo_visita] || v.tipo_visita || 'Auditoría';
        const destino = DESTINO_LABEL[v.destino]  || v.destino    || '';
        const lote    = v.lote ? ` · OP: ${v.lote}` : '';
        const ref     = v.referencia ? ` · Ref: ${v.referencia}` : '';
        const cant    = v.cantidad  ? ` · ${v.cantidad} uds` : '';
        const obs     = v.observaciones ? `\n   _${v.observaciones}_` : '';

        return `${i + 1}. *${v.planta}*\n   ${tipo}${destino ? ` — ${destino}` : ''}${lote}${ref}${cant}${obs}`;
    });

    return [
        `📋 *PROGRAMACIÓN DE CALIDAD*`,
        `${fechaLarga.toUpperCase()}`,
        ``,
        `Auditor: ${nombre}`,
        `Visitas programadas: ${pendientes.length}`,
        ``,
        lineas.join('\n\n'),
        ``,
        `_Enviado desde CALIDAD_`
    ].join('\n');
}

/**
 * Comparte el mensaje usando Web Share API (igual que compartirWhatsApp).
 * @param {string} texto
 * @returns {Promise<{ metodo: string }>}
 */
export async function compartirProgramacionRutero(texto) {
    if (!texto?.trim()) throw new Error('Mensaje vacío');

    // 1) Web Share nativo
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            await navigator.share({ text: texto });
            return { metodo: 'share' };
        }
    } catch (err) {
        if (err?.name === 'AbortError' || err?.name === 'NotAllowedError') throw err;
    }

    // 2) Fallback: copiar al portapapeles
    try {
        if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(texto);
        }
    } catch (_) {}

    return { metodo: 'clipboard' };
}
