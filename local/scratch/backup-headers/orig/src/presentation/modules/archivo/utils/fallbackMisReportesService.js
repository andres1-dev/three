/**
 * Servicio Independiente: Fallback Mis Reportes
 * 
 * Invoca la nueva Edge Function dedicada `/fallback-mis-reportes` para obtener
 * los reportes históricos completos de la base externa durante la transición.
 * 
 * Reglas esenciales:
 *   - CERO filtros por productora (el auditor audita múltiples productoras).
 *   - id -> op
 *   - email -> correo
 *   - tejido -> ""
 *   - Incluye información completa (novedades_auditoria, soporte, firma_svg, etc.)
 */
import { ENV } from '../../../../infrastructure/config/env.js';
import { Store } from '../../../state/Store.js';

export async function sincronizarMisReportesFallback({ fecha, desde, hasta, email, rol } = {}) {
    if (!Store.isFallbackEnabled('mis_reportes')) {
        console.info('[FallbackMisReportes] Desactivado por configuración de Accesos.');
        return null;
    }

    if (!fecha && (!desde || !hasta)) return null;

    try {
        // 1. Invocar la nueva Edge Function independiente /fallback-mis-reportes
        const primaryUrl = `${ENV.FUNCTIONS_URL}/fallback-mis-reportes`;
        let resp = await fetch(primaryUrl, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'CONSULTAR_MIS_REPORTES',
                fecha: fecha || '',
                desde: desde || '',
                hasta: hasta || '',
                email: email || '',
                rol: rol || ''
            })
        });

        // 2. Si la nueva EF aún no está desplegada en Supabase (404/502),
        // fallback suave a /fallback-sync sin filtro de productora
        if (!resp.ok && (resp.status === 404 || resp.status === 502)) {
            console.warn('[FallbackMisReportes] /fallback-mis-reportes no disponible (HTTP ' + resp.status + '), recurriendo a /fallback-sync...');
            resp = await fetch(`${ENV.FUNCTIONS_URL}/fallback-sync`, {
                method: 'POST',
                cache: 'no-store',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({
                    accion: 'CONSULTAR_REPORTES_FALLBACK',
                    fecha: fecha || '',
                    desde: desde || (fecha ? fecha : ''),
                    hasta: hasta || (fecha ? fecha : ''),
                    email: email || '',
                    productora: '' // SIN filtro por productora
                })
            });
        }

        if (!resp.ok) {
            console.warn(`[FallbackMisReportes] Respuesta HTTP ${resp.status}`);
            return null;
        }

        const result = await resp.json();
        if (result && Array.isArray(result.data)) {
            result.data = result.data.map(r => normalizarReporteFallback(r));
        }

        return result;
    } catch (err) {
        console.warn('[FallbackMisReportes] Error al invocar fallback:', err?.message || err);
        return null;
    }
}

/**
 * Consulta un reporte histórico específico por ID en la base externa
 * con toda su información para visualización, edición o compartir.
 */
export async function obtenerReporteFallback(idReporte) {
    if (!idReporte) return null;

    try {
        // 1. Probar en nueva EF /fallback-mis-reportes
        let resp = await fetch(`${ENV.FUNCTIONS_URL}/fallback-mis-reportes`, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'OBTENER_REPORTE',
                id_reporte: idReporte
            })
        });

        // 2. Si la nueva EF falla (400, 404, 502), recurrir a /fallback-sync
        if (!resp.ok && (resp.status === 400 || resp.status === 404 || resp.status === 502)) {
            resp = await fetch(`${ENV.FUNCTIONS_URL}/fallback-sync`, {
                method: 'POST',
                cache: 'no-store',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({
                    accion: 'OBTENER_REPORTE_FALLBACK',
                    id_reporte: idReporte
                })
            });
        }

        if (!resp.ok) return null;
        const result = await resp.json();
        const data = result?.data;
        if (!data) return null;

        return normalizarReporteFallback(data);
    } catch (err) {
        console.warn('[FallbackMisReportes] Error en obtenerReporteFallback:', err?.message || err);
        return null;
    }
}

/**
 * Lista reportes históricos por OP desde la base externa.
 * Sin filtro de propietario: cualquier auditor puede ver el historial de la OP.
 * Retorna el mismo formato que getReportesPorOP del DataRepository.
 */
export async function listarReportesOPFallback(op, idProductora = '') {
    if (!op) return [];

    if (!Store.isFallbackEnabled('mis_reportes')) {
        return [];
    }

    try {
        let resp = await fetch(`${ENV.FUNCTIONS_URL}/fallback-mis-reportes`, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'LISTAR_REPORTES_OP',
                op: Number(op) || 0
            })
        });

        // Si la EF no soporta la acción aún, recurrir a /fallback-sync
        if (!resp.ok && (resp.status === 400 || resp.status === 404 || resp.status === 502)) {
            return [];
        }

        if (!resp.ok) return [];
        const result = await resp.json();
        if (result?.success && Array.isArray(result.data)) return result.data;
        return [];
    } catch (err) {
        console.warn('[FallbackMisReportes] Error en listarReportesOPFallback:', err?.message || err);
        return [];
    }
}

/**
 * Normaliza un reporte de la base externa asegurando:
 *   - id = op
 *   - email = correo
 *   - tejido = ""
 *   - preserva soporte, novedades_auditoria, firma_svg y metadatos completos
 */
function normalizarReporteFallback(r) {
    if (!r) return r;
    const opVal = String(r.id || r.op || r.lote || r.LOTE || '');
    const emailVal = r.email || r.correo || r.EMAIL || r.CORREO || '';
    const idRep = r.id_reporte || r.ID || '';

    return {
        ...r,
        id_reporte: idRep,
        ID: idRep,
        id: opVal,
        op: opVal,
        LOTE: opVal,
        fecha: r.fecha || r.FECHA || '',
        FECHA: r.fecha || r.FECHA || '',
        referencia: r.referencia || r.REFERENCIA || '',
        REFERENCIA: r.referencia || r.REFERENCIA || '',
        cantidad: r.cantidad !== null && r.cantidad !== undefined ? String(r.cantidad) : '0',
        CANTIDAD: r.cantidad !== null && r.cantidad !== undefined ? String(r.cantidad) : '0',
        planta: r.planta || r.PLANTA || '',
        PLANTA: r.planta || r.PLANTA || '',
        salida: r.salida || r.SALIDA || '',
        SALIDA: r.salida || r.SALIDA || '',
        entrada: r.entrada || r.ENTRADA || '',
        ENTRADA: r.entrada || r.ENTRADA || '',
        linea: r.linea || r.LINEA || '',
        LINEA: r.linea || r.LINEA || '',
        proceso: r.proceso || r.PROCESO || '',
        PROCESO: r.proceso || r.PROCESO || '',
        prenda: r.prenda || r.PRENDA || '',
        PRENDA: r.prenda || r.PRENDA || '',
        genero: r.genero || r.GENERO || '',
        GENERO: r.genero || r.GENERO || '',
        tejido: '', // ya no se usa en la base actual
        TEJIDO: '',
        email: emailVal,
        correo: emailVal,
        EMAIL: emailVal,
        auditor: emailVal,
        AUDITOR: emailVal,
        localizacion: r.localizacion || r.LOCALIZACION || '',
        LOCALIZACION: r.localizacion || r.LOCALIZACION || '',
        tipo_visita: r.tipo_visita || r.TIPO_VISITA || 'AUDITORIA',
        TIPO_VISITA: r.tipo_visita || r.TIPO_VISITA || 'AUDITORIA',
        conclusion: r.conclusion || r.CONCLUSION || '',
        CONCLUSION: r.conclusion || r.CONCLUSION || '',
        observaciones: r.observaciones || r.OBSERVACIONES || '',
        OBSERVACIONES: r.observaciones || r.OBSERVACIONES || '',
        soporte: r.soporte || r.SOPORTE || '',
        SOPORTE: r.soporte || r.SOPORTE || '',
        productora: r.productora || r.PRODUCTORA || '',
        PRODUCTORA: r.productora || r.PRODUCTORA || '',
        id_productora: r.productora || r.ID_PRODUCTORA || '',
        ID_PRODUCTORA: r.productora || r.ID_PRODUCTORA || '',
        firma_svg: r.firma_svg || r.FIRMA_SVG || '',
        FIRMA_SVG: r.firma_svg || r.FIRMA_SVG || '',
        destino_proceso: r.destino_proceso || r.DESTINO_PROCESO || '',
        DESTINO_PROCESO: r.destino_proceso || r.DESTINO_PROCESO || '',
        destino_planta: r.destino_planta || r.DESTINO_PLANTA || '',
        DESTINO_PLANTA: r.destino_planta || r.DESTINO_PLANTA || '',
        avance: r.avance !== null && r.avance !== undefined ? String(r.avance) : '0',
        AVANCE: r.avance !== null && r.avance !== undefined ? String(r.avance) : '0',
        novedades_auditoria: r.novedades_auditoria || r.NOVEDADES || r.novedades || null,
        novedades: r.novedades_auditoria || r.NOVEDADES || r.novedades || null,
        NOVEDADES: r.novedades_auditoria || r.NOVEDADES || r.novedades || null,
        estado: r.estado !== false,
        ESTADO: r.conclusion || r.CONCLUSION || 'APROBADO'
    };
}
