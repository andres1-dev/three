/**
 * Adaptador: Módulo Rutero.
 * Llama a la Edge Function /rutero.
 */
import { IRuteroService } from '../../core/ports/IRuteroService.js';
import { ENV } from '../config/env.js';
import { getValidAccessToken } from './SupabaseClient.js';

export class SupabaseRuteroAdapter extends IRuteroService {
    constructor() {
        super();
        this.url = `${ENV.FUNCTIONS_URL}/rutero`;
    }

    async _getAccessToken() {
        return await getValidAccessToken();
    }

    async _call(payload) {
        const token = await this._getAccessToken();
        const resp  = await fetch(this.url, {
            method: 'POST',
            cache:  'no-store',
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey':        ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });

        if (!resp.ok) {
            const text = await resp.text().catch(() => String(resp.status));
            let message = text;
            try { message = JSON.parse(text)?.error || text; } catch (_) {}
            console.error('[SupabaseRuteroAdapter] HTTP', resp.status, message);
            throw new Error(message || `HTTP ${resp.status}`);
        }

        return resp.json();
    }

    /** Visitas del rango con cumplimiento calculado. */
    async getAgenda({ desde, hasta }) {
        const res = await this._call({ accion: 'GET_AGENDA', desde, hasta });
        return { visitas: res?.visitas || [] };
    }

    /** Crea una visita con sus ítems. */
    async insertVisita(visita) {
        return await this._call({ accion: 'INSERT_VISITA', visita });
    }

    /**
     * Reemplaza el array de ítems completo (reorden o edición).
     * @param {{ id_visita: string, items: Array, observaciones?: string }} params
     */
    async updateItems({ id_visita, items, observaciones }) {
        return await this._call({ accion: 'UPDATE_ITEMS', id_visita, items, observaciones });
    }

    /** Elimina una visita. */
    async deleteVisita(id_visita) {
        return await this._call({ accion: 'DELETE_VISITA', id_visita });
    }
}
