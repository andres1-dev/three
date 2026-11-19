/**
 * Servicio Independiente: Fallback Desempeño Métricas
 * 
 * Invoca la Edge Function dedicada `/fallback-desempeno-metricas` para obtener
 * las novedades analíticas históricas de la base externa, alimentando los KPIs
 * y gráficos del dashboard de Métricas.
 */
import { ENV } from '../../../../infrastructure/config/env.js';
import { Store } from '../../../state/Store.js';

export async function fetchMetricasFallback({ productora = '', planta = '', fechaInicio = '', fechaFin = '' } = {}) {
    // Si el fallback está desactivado desde Accesos, corta de inmediato sin gastar egreso
    if (!Store.isFallbackEnabled('metricas')) {
        console.info('[FallbackMetricas] Desactivado por configuración de Accesos.');
        return [];
    }

    try {
        const primaryUrl = `${ENV.FUNCTIONS_URL}/fallback-desempeno-metricas`;

        const resp = await fetch(primaryUrl, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'LISTAR_METRICAS',
                productora,
                planta,
                fechaInicio,
                fechaFin
            })
        });

        if (!resp.ok) {
            console.warn(`[FallbackMetricas] Respuesta HTTP ${resp.status}`);
            return [];
        }

        const result = await resp.json();
        const data = result?.novedades || result?.data || [];
        return Array.isArray(data) ? data : [];
    } catch (err) {
        console.warn('[FallbackMetricas] Error al invocar fallback de métricas:', err?.message || err);
        return [];
    }
}
