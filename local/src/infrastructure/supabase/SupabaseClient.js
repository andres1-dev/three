import { ENV } from '../config/env.js';

let _client = null;

/**
 * Proveedor Singleton para el cliente de Supabase.
 * Se apoya en window.supabase cargado via CDN o import dinámico.
 */
export function getSupabaseClient() {
    if (_client) return _client;

    if (typeof window !== 'undefined' && window.supabase && window.supabase.createClient) {
        _client = window.supabase.createClient(ENV.SUPABASE_URL, ENV.SUPABASE_KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
        });
        return _client;
    }

    console.warn('[SupabaseClient] Supabase SDK no encontrado en window.supabase.');
    return null;
}

/**
 * Limpia todas las credenciales locales y expulsa al usuario a login.html de inmediato.
 */
export function handleSessionExpired() {
    if (typeof window === 'undefined') return;
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k.includes('-auth-token') || k.startsWith('sb-') || k.startsWith('CALIDAD') || k.includes('login_timestamp'))) {
                localStorage.removeItem(k);
            }
        }
        sessionStorage.clear();
    } catch (_) {}
    window.location.replace('login.html');
}

/**
 * Obtiene un access_token SIEMPRE válido y fresco.
 * Si el token ya expiró o expirará en menos de 90 segundos, se renueva automáticamente con el refresh token.
 * Si la renovación falla (refresh token expirado o revocado), expulsa inmediatamente a login.html sin permitir navegar en la interfaz.
 * @returns {Promise<string>}
 */
export async function getValidAccessToken() {
    const client = getSupabaseClient();
    if (!client) {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.includes('-auth-token')) {
                const s = JSON.parse(localStorage.getItem(k) || 'null');
                if (s?.access_token) return s.access_token;
            }
        }
        return '';
    }

    try {
        const { data } = await client.auth.getSession();
        const session = data?.session;
        const nowSec = Math.floor(Date.now() / 1000);

        // Si la sesión no existe, o expires_at indica que está por vencer o ya venció (<90 segundos)
        const isExpiring = !session || !session.access_token || (session.expires_at && (session.expires_at - nowSec) < 90);

        if (isExpiring) {
            const { data: refData, error: refErr } = await client.auth.refreshSession();
            if (refErr || !refData?.session?.access_token) {
                console.warn('[Auth] No se pudo renovar la sesión expirada:', refErr?.message);
                handleSessionExpired();
                return '';
            }
            return refData.session.access_token;
        }

        return session.access_token;
    } catch (err) {
        console.error('[Auth] Error al verificar/renovar sesión:', err);
        handleSessionExpired();
        return '';
    }
}
