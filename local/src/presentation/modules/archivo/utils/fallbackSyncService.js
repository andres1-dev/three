/**
 * Servicio Independiente y Temporal: Fallback Sync
 * 
 * Invoca la Edge Function dedicada `/fallback-sync` para cargar los datos
 * desde la base externa y guardarlos (UPSERT) en la base de datos actual,
 * permitiendo que la aplicación continúe su curso normal de inmediato.
 */
import { ENV } from '../../../../infrastructure/config/env.js';

export async function sincronizarReportesFallback({ desde, hasta, productora, email } = {}) {
    if (!desde || !hasta) return null;

    try {
        const url = `${ENV.FUNCTIONS_URL}/fallback-sync`;
        const resp = await fetch(url, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify({
                accion: 'CONSULTAR_REPORTES_FALLBACK',
                desde,
                hasta,
                productora: productora || '',
                email: email || ''
            })
        });

        if (!resp.ok) {
            console.warn(`[FallbackSync] Respuesta HTTP ${resp.status}`);
            return null;
        }

        const result = await resp.json();
        return result;
    } catch (err) {
        console.warn('[FallbackSync] Error al invocar fallback-sync:', err?.message || err);
        return null;
    }
}
