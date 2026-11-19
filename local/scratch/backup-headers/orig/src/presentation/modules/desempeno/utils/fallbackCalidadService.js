/**
 * Servicio Independiente: Fallback Desempeño Calidad
 * 
 * Invoca la Edge Function dedicada `/fallback-desempeno-calidad` para obtener
 * los reportes analíticos históricos de la base externa, alimentando los KPIs
 * y gráficas de Desempeño de Calidad durante la transición a la nueva app.
 */
import { ENV } from '../../../../infrastructure/config/env.js';
import { Store } from '../../../state/Store.js';

export async function fetchCalidadFallback({ productora = '', auditor = '', fechaInicio = '', fechaFin = '', planta = '' } = {}) {
    // Si el fallback está desactivado desde Accesos, corta de inmediato sin gastar egreso
    if (!Store.isFallbackEnabled('calidad')) {
        console.info('[FallbackCalidad] Desactivado por configuración de Accesos.');
        return [];
    }

    try {
        const primaryUrl = `${ENV.FUNCTIONS_URL}/fallback-desempeno-calidad`;
        
        let resp = await fetch(primaryUrl, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'LISTAR_CALIDAD',
                productora,
                auditor,
                planta,
                fechaInicio,
                fechaFin
            })
        });

        // Si la nueva EF aún no está desplegada en Supabase (404/502),
        // fallback suave a /fallback-mis-reportes o /fallback-sync
        if (!resp.ok && (resp.status === 404 || resp.status === 502)) {
            console.warn('[FallbackCalidad] /fallback-desempeno-calidad HTTP ' + resp.status + ', intentando con /fallback-mis-reportes...');
            resp = await fetch(`${ENV.FUNCTIONS_URL}/fallback-mis-reportes`, {
                method: 'POST',
                cache: 'no-store',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({
                    accion: 'CONSULTAR_MIS_REPORTES',
                    desde: fechaInicio || '',
                    hasta: fechaFin || '',
                    auditor: auditor || ''
                })
            });
        }

        if (!resp.ok) {
            console.warn(`[FallbackCalidad] Respuesta HTTP ${resp.status}`);
            return [];
        }

        const result = await resp.json();
        const data = result?.reportes || result?.data || [];
        return Array.isArray(data) ? data : [];
    } catch (err) {
        console.warn('[FallbackCalidad] Error al invocar fallback de calidad:', err?.message || err);
        return [];
    }
}
