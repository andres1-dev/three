/**
 * Adaptador: Módulo NUBE (Programación de Taller).
 * Comunica la presentación con la Edge Function dedicada `/nube`.
 */
import { INubeService } from '../../core/ports/INubeService.js';
import { ENV } from '../config/env.js';
import { getValidAccessToken, handleSessionExpired } from './SupabaseClient.js';

export class SupabaseNubeAdapter extends INubeService {
    constructor() {
        super();
        this.url = `${ENV.FUNCTIONS_URL}/nube`;
    }

    async _getAccessToken() {
        return await getValidAccessToken();
    }

    async _call(payload, { force = false } = {}) {
        const token = await this._getAccessToken();
        const url = force ? `${this.url}?_=${Date.now()}` : this.url;
        const resp = await fetch(url, {
            method: 'POST',
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => String(resp.status));
            if (resp.status === 401 || (typeof text === 'string' && (text.includes('Usuario no autenticado') || text.includes('JWT expired')))) {
                handleSessionExpired();
            }
            throw new Error(`[nube] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    async getProductoras() {
        const res = await this._call({ accion: 'LISTAR_PRODUCTORAS' });
        return res?.productoras || [];
    }

    async listarProgramacion(filtros = {}) {
        const res = await this._call({
            accion: 'LISTAR_PROGRAMACION',
            op: filtros.op,
            idProductora: filtros.idProductora,
            fecha: filtros.fecha,
            limit: filtros.limit
        });
        return res?.rows || [];
    }

    /**
     * Resumen COMPLETO en una sola llamada (extensiones + master).
     * Filtros: { idProductora?: string, limitRows?: number, force?: boolean }
     */
    async resumenProgramacion(filtros = {}) {
        const force = filtros.force === true;
        const res = await this._call({
            accion: 'RESUMEN_COMPLETO',
            idProductora: filtros.idProductora || null,
            limitRows: filtros.limitRows,
            force
        }, { force });

        if (res && Array.isArray(res.extensiones)) {
            return res;
        }

        // Formato antiguo { resumen, ultima } (RESUMEN_PROGRAMACION)
        if (res && Array.isArray(res.resumen)) {
            return res;
        }

        return res || { extensiones: [], confeccion: [], procesos: [], rows: { confeccion: [], procesos: [] }, ultima: null };
    }

    async guardarProgramacion(payload) {
        const nombre = payload.productora || payload.productoraNombre || '';
        return await this._call({
            accion: 'GUARDAR_PROGRAMACION',
            rows: payload.rows,
            idProductora: payload.idProductora,
            productora: nombre,
            productoraNombre: nombre,
            usuarioNombre: payload.usuarioNombre || payload.usuarioEmail || '',
            fecha: payload.fecha
        });
    }

    async syncConfeccion(payload) {
        return await this._call({
            accion: 'SYNC_CONFECCION',
            rows: payload.rows,
            idProductora: payload.idProductora,
            productora: payload.productoraNombre || payload.productora || '',
            productoraNombre: payload.productoraNombre || payload.productora || '',
            usuarioNombre: payload.usuarioNombre || payload.usuarioEmail || ''
        });
    }

    async syncProcesos(payload) {
        return await this._call({
            accion: 'SYNC_PROCESOS',
            rows: payload.rows,
            idProductora: payload.idProductora,
            productora: payload.productoraNombre || payload.productora || '',
            productoraNombre: payload.productoraNombre || payload.productora || '',
            usuarioNombre: payload.usuarioNombre || payload.usuarioEmail || ''
        });
    }

    async listarMaster(filtros = {}) {
        const res = await this._call({
            accion: 'LISTAR_MASTER',
            tipo: filtros.tipo,
            idProductora: filtros.idProductora,
            limit: filtros.limit
        });
        return res?.rows || [];
    }
}
