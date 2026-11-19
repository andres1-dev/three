/**
 * AccessConfig.js
 * Permisos de acceso a módulos por rol.
 *
 * Sin caché — cada consulta va directo a Supabase vía dataService.getAccesos().
 * Fallback a ACCESS_DEFAULTS solo si no hay red.
 */

import { Roles } from './Roles.js';

// ─── Módulos activos ──────────────────────────────────────────────────────────
export const ALL_MODULES = [
    { id: 'formularios', label: 'Formularios', grupo: 'Operaciones'    },
    { id: 'citas',       label: 'Citas',        grupo: 'Operaciones'    },
    { id: 'rutero',      label: 'Rutero',        grupo: 'Operaciones'    },
    { id: 'resolucion',  label: 'Resolución',  grupo: 'Operaciones'    },
    { id: 'archivo',     label: 'Archivo',     grupo: 'Operaciones'    },
    { id: 'nube',        label: 'Nube',         grupo: 'Operaciones'    },
    { id: 'personas',    label: 'Personas',     grupo: 'Organización'  },
    { id: 'desempeno',   label: 'Desempeño',   grupo: 'Analítica'     },
    { id: 'perfil',      label: 'Perfil',       grupo: 'Sistema'       },
    { id: 'inicio',      label: 'Inicio',       grupo: 'Sistema'       },
    { id: 'accesos',     label: 'Accesos',      grupo: 'Administración'},
];

export const ALWAYS_VISIBLE = new Set(['inicio', 'perfil', 'chats']);
export const ADMIN_ONLY     = new Set(['accesos']);

// ─── Defaults de fábrica (fallback sin red) ───────────────────────────────────
export const ACCESS_DEFAULTS = Object.freeze({
    [Roles.ADMIN]:     { formularios: true,  citas: true,  rutero: true,  resolucion: true,  archivo: true,  nube: true,  personas: true, desempeno: true,  perfil: true, inicio: true, accesos: true  },
    [Roles.MODERATOR]: { formularios: true,  citas: true,  rutero: true,  resolucion: true,  archivo: true,  nube: true,  personas: true, desempeno: true,  perfil: true, inicio: true, accesos: false },
    [Roles.USER_P]:    { formularios: false, citas: false, rutero: false, resolucion: true,  archivo: false, nube: true,  personas: true, desempeno: true,  perfil: true, inicio: true, accesos: false },
    [Roles.USER_C]:    { formularios: true,  citas: true,  rutero: true,  resolucion: true,  archivo: true,  nube: false, personas: true, desempeno: true,  perfil: true, inicio: true, accesos: false },
    [Roles.USER_I]:    { formularios: true,  citas: false, rutero: false, resolucion: false, archivo: false, nube: false, personas: false, desempeno: false, perfil: true, inicio: true, accesos: false },
    [Roles.GUEST]:     { formularios: false, citas: false, rutero: false, resolucion: false, archivo: false, nube: false, personas: false, desempeno: false, perfil: true, inicio: true, accesos: false },
});

// ─── Clase AccessConfig ───────────────────────────────────────────────────────
export class AccessConfig {
    static _instance = null;
    static _fetchPromise = null;

    /**
     * Normaliza cualquier representación de rol (con guiones, guiones bajos o nombres comunes)
     * al estándar de Roles del sistema.
     * @param {string} rol
     * @returns {string}
     */
    static normalizeRole(rol) {
        if (!rol) return Roles.GUEST;
        const r = String(rol).trim().toUpperCase();
        if (r === 'ADMIN' || r === 'ADMINISTRADOR' || r === 'ADM' || r === 'SUPERADMIN') return Roles.ADMIN;
        if (r === 'MODERATOR' || r === 'MODERADOR' || r === 'MOD') return Roles.MODERATOR;
        if (r === 'USER-C' || r === 'USER_C' || r === 'CALIDAD' || r === 'AUDITOR' || r === 'AUDITOR DE CALIDAD') return Roles.USER_C;
        if (r === 'USER-P' || r === 'USER_P' || r === 'PRODUCCION' || r === 'PRODUCCIÓN' || r === 'TALLER DE CONFECCION') return Roles.USER_P;
        if (r === 'USER-I' || r === 'USER_I' || r === 'INGRESO' || r === 'INGRESOS') return Roles.USER_I;
        if (r === 'GUEST' || r === 'TALLER' || r === 'PLANTA' || r === 'EXTERNO') return Roles.GUEST;
        if (r === 'PENDIENTE') return Roles.PENDIENTE;
        if (r === 'DESHABILITADO' || r === 'INACTIVO') return Roles.DESHABILITADO;
        return r.replace(/_/g, '-');
    }

    constructor(rawConfig = {}) {
        this._config = {};

        // Inicializar con los defaults de fábrica normalizados
        for (const rol of Object.values(Roles)) {
            const normRol = AccessConfig.normalizeRole(rol);
            this._config[normRol] = { ...(ACCESS_DEFAULTS[normRol] || ACCESS_DEFAULTS[rol] || {}) };
        }

        // Sobrescribir con lo que venga de Supabase
        if (rawConfig && typeof rawConfig === 'object') {
            for (const [r, modulos] of Object.entries(rawConfig)) {
                if (!modulos || typeof modulos !== 'object') continue;
                const normRol = AccessConfig.normalizeRole(r);
                if (!this._config[normRol]) {
                    this._config[normRol] = { ...(ACCESS_DEFAULTS[normRol] || {}) };
                }
                for (const [modId, val] of Object.entries(modulos)) {
                    // Asegurar valor booleano estricto
                    this._config[normRol][modId] = val === true || val === 'true' || val === 1 || val === '1';
                }
            }
        }

        // Garantías irrenunciables de seguridad y navegación
        for (const normRol of Object.keys(this._config)) {
            for (const id of ALWAYS_VISIBLE) {
                this._config[normRol][id] = true;
            }
            for (const id of ADMIN_ONLY) {
                this._config[normRol][id] = (normRol === Roles.ADMIN);
            }
        }
    }

    /**
     * Obtiene la instancia activa en memoria inmediatamente (0ms).
     * Si no existe o se requiere, lanza la carga sin bloquear la UI innecesariamente.
     * @param {object} dataService
     * @returns {Promise<AccessConfig>}
     */
    static async get(dataService) {
        if (AccessConfig._instance) {
            return AccessConfig._instance;
        }
        return AccessConfig.fetch(dataService);
    }

    /**
     * Obtiene la config desde Supabase y actualiza la instancia en memoria.
     * @param {object} dataService
     * @returns {Promise<AccessConfig>}
     */
    static async fetch(dataService) {
        if (AccessConfig._fetchPromise) {
            return AccessConfig._fetchPromise;
        }

        AccessConfig._fetchPromise = (async () => {
            try {
                if (!dataService || typeof dataService.getAccesos !== 'function') {
                    AccessConfig._instance = AccessConfig.fromDefaults();
                    return AccessConfig._instance;
                }
                const remote = await dataService.getAccesos();
                AccessConfig._instance = new AccessConfig(remote || {});
                return AccessConfig._instance;
            } catch (err) {
                console.warn('[AccessConfig] Usando defaults de fábrica:', err?.message);
                if (!AccessConfig._instance) {
                    AccessConfig._instance = new AccessConfig({});
                }
                return AccessConfig._instance;
            } finally {
                AccessConfig._fetchPromise = null;
            }
        })();

        return AccessConfig._fetchPromise;
    }

    /**
     * Instancia con defaults puros (sin red).
     */
    static fromDefaults() {
        return new AccessConfig({});
    }

    canAccess(rol, moduleId) {
        if (!moduleId) return false;
        if (ALWAYS_VISIBLE.has(moduleId)) return true;
        
        const normRol = AccessConfig.normalizeRole(rol);
        if (ADMIN_ONLY.has(moduleId)) return normRol === Roles.ADMIN;

        const cfg = this._config[normRol];
        if (!cfg) return false;
        return cfg[moduleId] === true;
    }

    getVisibleModules(rol) {
        const normRol = AccessConfig.normalizeRole(rol);
        const cfg = this._config[normRol] || {};
        return ALL_MODULES
            .filter(m => this.canAccess(normRol, m.id))
            .map(m => m.id);
    }

    getAll() {
        return JSON.parse(JSON.stringify(this._config));
    }
}
