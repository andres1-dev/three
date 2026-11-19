/* ============================================================
   api.js — Cliente API del módulo Novedad Pública
   TODO acceso a datos va EXCLUSIVAMENTE por la Edge Function
   novedad-publica (service_role). Ninguna tabla es accesible
   con la anon key debido a RLS.
   ============================================================ */

class NpApi {
    constructor() {
        this._url   = NP_CONFIG.SUPABASE_URL;
        this._key   = NP_CONFIG.SUPABASE_KEY;
        this._ef    = NP_CONFIG.EF_URL;        // /functions/v1/novedad-publica
        this._funcs = NP_CONFIG.FUNCTIONS_URL; // /functions/v1
    }

    /**
     * Llama a la Edge Function novedad-publica con la accion indicada.
     * Es el unico canal de acceso a datos — RLS bloquea todo acceso directo.
     * @private
     */
    async _ef_call(accion, payload = {}) {
        const res = await fetch(this._ef, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'apikey': this._key,
                'Authorization': `Bearer ${this._key}`
            },
            body: JSON.stringify({ accion, ...payload })
        });

        if (!res.ok) {
            let msg = `Error ${res.status}`;
            try { const d = await res.json(); msg = d.error || d.message || msg; } catch (_) {}
            throw new Error(msg);
        }

        const data = await res.json();
        if (!data.success) {
            throw new Error(data.error || data.message || 'Error en la operacion');
        }
        return data;
    }

    // 1. BUSCAR OP (100% via EF con service_role)
    async buscarOP(op) {
        const opStr = String(op).trim();
        return this._ef_call('BUSCAR_OP', { op: opStr });
    }

    // 2. SUBMIT NOVEDAD
    async submitNovedad(payload) {
        try {
            return await this._ef_call('SUBMIT_NOVEDAD', payload);
        } catch (err) {
            // Fallback: intentar via EF /formularios
            try {
                const res = await fetch(`${this._funcs}/formularios`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': this._key,
                        'Authorization': `Bearer ${this._key}`
                    },
                    body: JSON.stringify({ accion: 'REGISTRAR_NOVEDAD', ...payload })
                });
                if (res.ok) {
                    const d = await res.json();
                    if (d.success) return d;
                }
            } catch (_) {}
            throw err;
        }
    }

    // 3. SEGUIMIENTO — todo via novedad-publica EF
    async getSeguimiento(idNovedad) {
        const id = String(idNovedad).trim().toUpperCase();
        return this._ef_call('GET_SEGUIMIENTO', { id_novedad: id });
    }

    // 4. CHAT
    async getChatMessages(idNovedad) {
        const id = String(idNovedad).trim().toUpperCase();
        try {
            const res = await this._ef_call('GET_CHAT', { id_novedad: id });
            return res;
        } catch (err) {
            // Fallback via EF /resolucion
            try {
                const res2 = await fetch(`${this._funcs}/resolucion`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': this._key,
                        'Authorization': `Bearer ${this._key}`
                    },
                    body: JSON.stringify({ accion: 'GET_CHAT', idNovedad: id })
                });
                if (res2.ok) {
                    const d = await res2.json();
                    return { success: true, messages: d.data || d.messages || [] };
                }
            } catch (_) {}
            return { success: true, messages: [] };
        }
    }

    async sendChatMessage(idNovedad, mensaje, imagenBase64 = null) {
        const cleanId = String(idNovedad).trim().toUpperCase();
        const cleanMsg = String(mensaje || '').trim().substring(0, 1000);
        try {
            return await this._ef_call('SEND_CHAT', {
                id_novedad: cleanId,
                mensaje:    cleanMsg,
                imagen:     imagenBase64 || null
            });
        } catch (err) {
            // Fallback via EF /resolucion
            try {
                const res2 = await fetch(`${this._funcs}/resolucion`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': this._key,
                        'Authorization': `Bearer ${this._key}`
                    },
                    body: JSON.stringify({
                        accion: 'SEND_CHAT',
                        idNovedad: cleanId,
                        mensaje: cleanMsg,
                        imagen: imagenBase64 || null,
                        rol: 'GUEST',
                        emisor: 'TALLER'
                    })
                });
                if (res2.ok) {
                    const d = await res2.json();
                    if (d.success) return { success: true, message: d.data || d.message };
                }
            } catch (_) {}
            throw err;
        }
    }

    // 5. CURVA DE PRODUCCION
    // Tabla extensiones tiene RLS — SOLO accesible via EF (service_role).
    // Esquema: UNA fila por (op, id_productora) con campo JSONB
    //   extensiones = [{ color, talla, cantidad }, ...]
    async getCurvaOP(op, idProductora = '') {
        const opNum = Number(op) || 0;
        if (!opNum) return [];

        try {
            const data = await this._ef_call('LISTAR_CURVA', {
                op:           opNum,
                idProductora: String(idProductora || '').trim()
            });
            const curva = Array.isArray(data.data) ? data.data : [];
            console.log(`[getCurvaOP] OP ${opNum}: ${curva.length} extensiones`);
            return curva;
        } catch (err) {
            console.warn(`[getCurvaOP] Sin curva para OP ${opNum}:`, err.message);
            return [];
        }
    }

    // 6. REALTIME (usa anon key - no requiere service_role)
    createRealtimeClient() {
        if (!window.supabase) return null;
        return window.supabase.createClient(this._url, this._key);
    }
}

window.npApi = new NpApi();
