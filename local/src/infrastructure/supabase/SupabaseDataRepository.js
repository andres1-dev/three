import { IDataService } from '../../core/ports/IDataService.js';
import { getSupabaseClient, getValidAccessToken, handleSessionExpired } from './SupabaseClient.js';
import { ENV } from '../config/env.js';
import { TableNames } from '../../core/domain/constants/TableNames.js';
import { User } from '../../core/domain/models/User.js';
import { Plant } from '../../core/domain/models/Plant.js';

/**
 * Repositorio de datos conectado a Supabase.
 *
 * IMPORTANTE: Las tablas `usuarios` y `plantas` NO son accesibles directamente
 * desde el SDK con el key anon (RLS + schema custom). Exactamente como hace el
 * proyecto original (calidad/), se usan las Edge Functions:
 *   - /personas  → LISTAR_USUARIOS, LISTAR_PLANTAS
 *   - /perfiles  → OBTENER_PERFIL, ACTUALIZAR_PERFIL, SUBIR_FOTO
 *
 * Solo `master` y similares se acceden por SDK directo.
 */
export class SupabaseDataRepository extends IDataService {
    constructor() {
        super();
        this.sb = getSupabaseClient();
        this._usersCache = null;
        this._plantsCache = null;
    }

    _isCacheEnabled() {
        if (typeof window !== 'undefined' && typeof window.__CALIDAD_ENABLE_CACHE__ === 'boolean') {
            return window.__CALIDAD_ENABLE_CACHE__;
        }
        return Boolean(ENV.ENABLE_CACHE);
    }

    _getClient() {

        if (!this.sb) this.sb = getSupabaseClient();
        return this.sb;
    }

    /**
     * Obtiene el access_token de la sesión activa.
     * Primero intenta el SDK; si no, lee localStorage directamente.
     */
    async _getAccessToken() {
        const token = await getValidAccessToken();
        return token || ENV.SUPABASE_KEY;
    }

    /**
     * Llama a la Edge Function /personas (igual que fetchUsuariosData en original)
     * Incluye timeout de 12s y reintentos automáticos (hasta 2) con backoff.
     */
    async _callPersonas(accion, extra = {}, { retries = 2, timeoutMs = 12000 } = {}) {
        const token = await this._getAccessToken();
        let lastErr;

        for (let attempt = 0; attempt <= retries; attempt++) {
            if (attempt > 0) {
                // Backoff exponencial: 800ms, 1600ms…
                await new Promise(r => setTimeout(r, 800 * Math.pow(2, attempt - 1)));
            }

            const controller = new AbortController();
            const tid = setTimeout(() => controller.abort(), timeoutMs);

            try {
                const resp = await fetch(`${ENV.FUNCTIONS_URL}/personas`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                        'apikey': ENV.SUPABASE_KEY
                    },
                    body: JSON.stringify({ accion, ...extra }),
                    signal: controller.signal
                });
                clearTimeout(tid);

                if (!resp.ok) {
                    const text = await resp.text().catch(() => String(resp.status));
                    const isTimeout = typeof text === 'string' && text.includes('Gateway Timeout');

                    // Extraer el mensaje legible del cuerpo JSON de la Edge Function.
                    let message = text;
                    try {
                        const parsed = JSON.parse(text);
                        message = parsed?.message || parsed?.error || text;
                    } catch (_) { /* cuerpo no JSON: se usa el texto crudo */ }

                    lastErr = new Error(message || `HTTP ${resp.status}`);
                    // Reintentar solo en timeout o 5xx
                    if ((isTimeout || resp.status >= 500) && attempt < retries) continue;
                    throw lastErr;
                }
                return resp.json();
            } catch (err) {
                clearTimeout(tid);
                lastErr = err;
                const isAbort = err.name === 'AbortError';
                const isNetwork = err instanceof TypeError;
                if ((isAbort || isNetwork) && attempt < retries) continue;
                throw err;
            }
        }
        throw lastErr;
    }

    // ── USUARIOS ──────────────────────────────────────────────────────────────

    async getUsers(options = {}) {
        try {
            // Usar caché en memoria solo si el interruptor de caché está activo
            if (this._isCacheEnabled() && this._usersCache) {
                return this._filterUsers(this._usersCache, options);
            }

            const result = await this._callPersonas('LISTAR_USUARIOS');
            const raw = result.data || [];
            const users = raw.map(User.fromRecord);

            if (this._isCacheEnabled()) {
                this._usersCache = users;
                // Limpiar caché después de 10 min
                setTimeout(() => { this._usersCache = null; }, 10 * 60 * 1000);
            } else {
                this._usersCache = null;
            }

            return this._filterUsers(users, options);
        } catch (err) {
            console.error('[DataRepository] Error al obtener usuarios:', err);
            return [];
        }
    }


    _filterUsers(users, options = {}) {
        if (!options.query) return users;
        const q = options.query.toLowerCase();
        return users.filter(u =>
            (u.nombre || '').toLowerCase().includes(q) ||
            (u.cedula || '').includes(q) ||
            (u.email || '').toLowerCase().includes(q) ||
            (u.cargo || '').toLowerCase().includes(q) ||
            (u.planta || '').toLowerCase().includes(q)
        );
    }

    /**
     * Busca un usuario por cédula o email en la lista completa de usuarios.
     * Carga todos y filtra en memoria (igual que el original).
     */
    async getUserByCedula(cedulaOrEmail) {
        if (!cedulaOrEmail) return null;
        const key = String(cedulaOrEmail).trim().toLowerCase();

        try {
            const all = await this.getUsers();
            let found = all.find(u => {
                const ced = String(u.cedula || '').trim().toLowerCase();
                const email = String(u.email || '').trim().toLowerCase();
                const id = String(u.id || '').trim().toLowerCase();
                return ced === key || email === key || id === key;
            });

            // Si no se encuentra como usuario, buscar en plantas (para cuentas USER-P)
            if (!found) {
                const plants = await this.getPlants();
                const plant = plants.find(p => {
                    const nit = String(p.nit || '').trim().toLowerCase();
                    const email = String(p.email || '').trim().toLowerCase();
                    const id = String(p.id || '').trim().toLowerCase();
                    const name = String(p.nombre || '').trim().toLowerCase();
                    return nit === key || email === key || id === key || name === key;
                });
                if (plant) {
                    found = User.fromRecord({
                        id: plant.id,
                        cedula: plant.nit,
                        nombre: plant.nombre,
                        email: plant.email,
                        rol: 'USER-P',
                        planta: plant.nombre,
                        telefono: plant.telefono,
                        ciudad: plant.municipio,
                        direccion: plant.direccion
                    });
                }
            }

            return found || null;
        } catch (err) {
            console.warn('[DataRepository] getUserByCedula:', err);
            return null;
        }
    }

    // ── PLANTAS ───────────────────────────────────────────────────────────────

    async getPlants(options = {}) {
        try {
            if (this._isCacheEnabled() && this._plantsCache) {
                return this._filterPlants(this._plantsCache, options);
            }

            const result = await this._callArchivo({ accion: 'LISTAR_PLANTAS' });
            const raw = result.data || [];
            const plants = raw.map(Plant.fromRecord);

            if (this._isCacheEnabled()) {
                this._plantsCache = plants;
                setTimeout(() => { this._plantsCache = null; }, 15 * 60 * 1000);
            } else {
                this._plantsCache = null;
            }

            return this._filterPlants(plants, options);
        } catch (err) {
            console.error('[DataRepository] Error al obtener plantas:', err);
            return [];
        }
    }

    _filterPlants(plants, options = {}) {
        if (!options.query) return plants;
        const q = options.query.toLowerCase();
        return plants.filter(p =>
            (p.nombre || '').toLowerCase().includes(q) ||
            (p.nit || '').includes(q) ||
            (p.municipio || '').toLowerCase().includes(q) ||
            (p.contacto || '').toLowerCase().includes(q)
        );
    }

    // ── ACTUALIZAR PERFIL ─────────────────────────────────────────────────────

    /**
     * Actualiza datos del perfil vía Edge Function /perfiles (ACTUALIZAR_PERFIL).
     * Exactamente como hace perfil-editor.js en el proyecto original.
     */
    async updateUser(identifier, updates) {
        const token = await this._getAccessToken();

        // Mapear campos al formato esperado por Edge Function /perfiles
        const perfilPayload = {
            accion: 'ACTUALIZAR_PERFIL'
        };

        if (identifier && !updates.cedula && !updates.auth_user_id) {
            // Puede ser cédula o UUID
            if (String(identifier).includes('-')) {
                perfilPayload.auth_user_id = identifier;
            } else {
                perfilPayload.cedula = identifier;
            }
        }

        if (updates.nombre !== undefined || updates.full_name !== undefined) {
            perfilPayload.full_name = updates.full_name || updates.nombre;
            perfilPayload.USUARIO = updates.full_name || updates.nombre;
        }
        if (updates.cedula !== undefined) {
            perfilPayload.cedula = updates.cedula;
            perfilPayload.CEDULA = updates.cedula;
        }
        if (updates.email !== undefined) {
            perfilPayload.email = updates.email;
            perfilPayload.EMAIL = updates.email;
            perfilPayload.CORREO = updates.email;
        }
        if (updates.telefono !== undefined) {
            perfilPayload.telefono = updates.telefono;
            perfilPayload.TELEFONO = updates.telefono;
        }
        if (updates.cargo !== undefined) {
            perfilPayload.cargo = updates.cargo;
            perfilPayload.CARGO = updates.cargo;
        }
        if (updates.area !== undefined) {
            perfilPayload.area = updates.area;
            perfilPayload.AREA = updates.area;
        }
        if (updates.cumpleanos !== undefined || updates.fecha_nacimiento !== undefined) {
            const f = updates.fecha_nacimiento !== undefined ? updates.fecha_nacimiento : updates.cumpleanos;
            perfilPayload.fecha_nacimiento = f ? f : null;
            perfilPayload.FECHA_NACIMIENTO = f ? f : null;
        }
        if (updates.fechaIngreso !== undefined || updates.fecha_contratacion !== undefined) {
            const fi = updates.fecha_contratacion !== undefined ? updates.fecha_contratacion : updates.fechaIngreso;
            perfilPayload.fecha_contratacion = fi ? fi : null;
            perfilPayload.FECHA_CONTRATACION = fi ? fi : null;
        }
        if (updates.antiguedad !== undefined) {
            perfilPayload.antiguedad = updates.antiguedad;
            perfilPayload.ANTIGUEDAD = updates.antiguedad;
        }
        if (updates.productora !== undefined) {
            perfilPayload.productora = updates.productora;
            perfilPayload.PRODUCTORA = updates.productora;
        }
        if (updates.id_productora !== undefined) {
            perfilPayload.id_productora = (updates.id_productora !== null && updates.id_productora !== '') ? Number(updates.id_productora) : null;
        }
        if (updates.sede !== undefined) {
            perfilPayload.sede = updates.sede;
            perfilPayload.SEDE = updates.sede;
        }
        if (updates.pais !== undefined) {
            perfilPayload.pais = updates.pais;
            perfilPayload.PAIS = updates.pais;
        }
        if (updates.departamento !== undefined) {
            perfilPayload.departamento = updates.departamento;
            perfilPayload.DEPARTAMENTO = updates.departamento;
        }
        if (updates.ciudad !== undefined) {
            perfilPayload.ciudad = updates.ciudad;
            perfilPayload.CIUDAD = updates.ciudad;
        }
        if (updates.direccion !== undefined) {
            perfilPayload.direccion = updates.direccion;
            perfilPayload.DIRECCION = updates.direccion;
        }
        if (updates.barrio !== undefined) {
            perfilPayload.barrio = updates.barrio;
            perfilPayload.BARRIO = updates.barrio;
        }
        if (updates.foto_url !== undefined) {
            perfilPayload.foto_url = updates.foto_url;
        }
        if (updates.portada_url !== undefined) {
            perfilPayload.portada_url = updates.portada_url;
        }
        if (updates.estado_personalizado !== undefined) {
            perfilPayload.estado_personalizado = updates.estado_personalizado;
        }

        const resp = await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(perfilPayload)
        });

        const resJson = await resp.json().catch(() => ({}));
        if (!resp.ok || !resJson.success) {
            const errText = resJson.message || resJson.error || `HTTP ${resp.status}`;
            console.error('[DataRepository] updateUser /perfiles error:', errText);
            throw new Error(`Error en Supabase: ${errText}`);
        }

        // Invalidar caché para que el próximo getUsers() traiga datos frescos
        this._usersCache = null;

        // Retornar el usuario actualizado
        const ced = updates.cedula || identifier;
        return ced ? this.getUserByCedula(ced) : null;
    }

    // ── GESTIÓN DE PERSONAS (Edge Function /personas) ──────────────────────────

    /**
     * Actualiza un colaborador en Auth y tabla usuarios vía Edge Function /personas (UPDATE_USER)
     */
    async updatePersonaUser(payload) {
        this._usersCache = null;
        return this._callPersonas('UPDATE_USER', payload);
    }

    /**
     * Crea un nuevo usuario en Auth y tabla usuarios vía Edge Function /personas (CREAR_USUARIO)
     */
    async createPersonaUser(payload) {
        this._usersCache = null;
        return this._callPersonas('CREAR_USUARIO', payload);
    }

    /**
     * Crea una nueva planta/taller vía Edge Function /archivo (CREAR_PLANTA)
     */
    async createPersonaPlant(payload) {
        this._plantsCache = null;
        return this._callArchivo({ accion: 'CREAR_PLANTA', ...payload });
    }

    /**
     * Actualiza una planta/taller existente vía Edge Function /archivo (ACTUALIZAR_PLANTA)
     */
    async updatePersonaPlant(payload) {
        this._plantsCache = null;
        return this._callArchivo({ accion: 'ACTUALIZAR_PLANTA', ...payload });
    }

    /**
     * Guarda o actualiza los datos de un taller/planta en Supabase (tabla plantas) usando Edge Function /archivo.
     * Soporta renombrado, cambio de cédula/NIT (nuevoId), teléfono, correo y registro de plantas nuevas.
     */
    async guardarOActualizarPlanta({ id_planta, planta, correo, telefono, rol = 'GUEST', originalId, originalPlanta }) {
        this._plantsCache = null;
        const normNombre = String(planta || '').trim().toUpperCase();

        if (!normNombre) {
            throw new Error('Se requiere el nombre de la planta');
        }

        const plants = await this.getPlants();

        // Buscar si ya existe la planta: por originalId, id_planta, originalPlanta o normNombre
        const idSearch = String(originalId || id_planta || '').trim();
        const nomSearch = String(originalPlanta || normNombre || '').trim().toUpperCase();

        const existente = (plants || []).find(p => {
            const pId = String(p.id || p.nit || p.id_planta || '').trim();
            const pPlanta = String(p.planta || p.nombre || '').trim().toUpperCase();
            return (idSearch && pId === idSearch) || (nomSearch && pPlanta === nomSearch);
        });

        // Determinar ID final
        let finalId = String(id_planta || '').trim();
        if (!finalId && existente) {
            finalId = String(existente.id || existente.nit || existente.id_planta || '').trim();
        }
        if (!finalId) {
            const hash = normNombre.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
            finalId = String(900000000 + (hash % 99999999)); // Rango seguro para INT4 (< 2.14B)
        }

        const cleanTel = String(telefono || '').replace(/\D/g, '');
        const cleanCorreo = String(correo || '').trim();

        if (existente) {
            // ACTUALIZAR planta existente vía /archivo (usa adminClient → bypasa RLS)
            const idActual = String(existente.id || existente.nit || existente.id_planta || idSearch).trim();
            const payload = {
                accion: 'ACTUALIZAR_PLANTA',
                id: idActual,
                id_planta: idActual,
                nuevoId: (finalId && finalId !== idActual) ? finalId : null,
                nombre: normNombre,
                planta: normNombre,
                correo: cleanCorreo,
                email: cleanCorreo,
                telefono: cleanTel,
                rol: rol || 'GUEST'
            };
            const result = await this._callArchivo(payload);
            this._plantsCache = null;
            return {
                success: true,
                isNew: false,
                data: result?.data || result
            };
        } else {
            // CREAR nueva planta vía /archivo (usa adminClient → bypasa RLS)
            const payload = {
                accion: 'CREAR_PLANTA',
                id: finalId,
                id_planta: finalId,
                nombre: normNombre,
                planta: normNombre,
                correo: cleanCorreo,
                email: cleanCorreo,
                telefono: cleanTel,
                rol: rol || 'GUEST'
            };
            const result = await this._callArchivo(payload);
            this._plantsCache = null;
            return {
                success: true,
                isNew: true,
                data: result?.data || result
            };
        }
    }

    // ── EDGE FUNCTION /FORMULARIOS ───────────────────────────────────────────

    /**
     * Llama a la Edge Function /formularios
     */
    async _callFormularios(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/formularios`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[formularios] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    /**
     * Llama a la Edge Function /archivo
     */
    async _callArchivo(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/archivo`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[archivo] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    /**
     * Lista las productoras activas exclusivamente vía Edge Function /formularios
     */
    async getProductoras() {
        if (this._productorasCache && this._productorasCache.length > 0) {
            return this._productorasCache;
        }

        try {
            const cached = localStorage.getItem('cache_productoras_catalogo') || localStorage.getItem('busint_productoras_cache');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    this._productorasCache = parsed;
                }
            }
        } catch (_) { }

        try {
            const res = await this._callFormularios({ accion: 'LISTAR_PRODUCTORAS' });
            if (res && res.data && Array.isArray(res.data) && res.data.length > 0) {
                this._productorasCache = res.data;
                try {
                    localStorage.setItem('cache_productoras_catalogo', JSON.stringify(res.data));
                } catch (_) { }
                return res.data;
            }
        } catch (err) {
            console.error('[DataRepository] Error al listar productoras vía Edge Function:', err);
        }
        return this._productorasCache || [];
    }

    /**
     * Obtiene lotes para el selector de formularios exclusivamente vía Edge Function /formularios
     */
    async getLotes({ query = '', planta = '', productora = '', limit = 50, searchConfig = null } = {}) {
        try {
            const payload = {
                accion: 'LISTAR_LOTES',
                query,
                planta,
                productora,
                limit
            };

            // Incluir configuración de búsqueda si está disponible
            if (searchConfig) {
                payload.searchConfig = searchConfig;
            }

            const res = await this._callFormularios(payload);
            if (res && res.data) return res.data;
        } catch (err) {
            console.error('[DataRepository] Error al obtener lotes vía Edge Function:', err);
        }
        return [];
    }

    /**
     * Obtiene la CURVA (extensiones talla x color) de una OP vía Edge Function
     * /formularios. Clave: id_productora + op (lo que el usuario acepta).
     */
    async getCurvaOP({ op = 0, idProductora = '' } = {}) {
        try {
            const res = await this._callFormularios({
                accion: 'LISTAR_CURVA',
                op,
                idProductora
            });
            if (res && res.data) return res.data;
        } catch (err) {
            console.error('[DataRepository] Error al obtener curva de la OP vía Edge Function:', err);
        }
        return [];
    }

    /**
     * Obtiene los reportes de calidad de una OP específica, incluyendo
     * los ítems de novedades_auditoria con tipo "SIN CONFECCIONAR" ya
     * procesados (codigos [{color, talla, cantidad}]).
     * @param {{ op: number|string, idProductora?: string }} param0
     * @returns {Promise<Array<{ id_reporte, fecha, auditor, conclusion, tipo_visita, sin_confeccionar }>>}
     */
    async getReportesPorOP({ op = 0, idProductora = '' } = {}) {
        const opNum = Number(op) || 0;
        if (!opNum) return [];

        // Consulta local y fallback en paralelo (no se bloquean entre sí)
        const [localRes, fallbackRes] = await Promise.allSettled([
            this._callArchivo({
                accion: 'LISTAR_REPORTES_OP',
                op: opNum,
                idProductora: String(idProductora || '')
            }),
            (async () => {
                try {
                    const { listarReportesOPFallback } = await import('../../presentation/modules/archivo/utils/fallbackMisReportesService.js');
                    return await listarReportesOPFallback(opNum, String(idProductora || ''));
                } catch (_) { return []; }
            })()
        ]);

        // Recopilar resultados
        const locales = (localRes.status === 'fulfilled' && localRes.value?.success && Array.isArray(localRes.value.data))
            ? localRes.value.data : [];
        const externos = (fallbackRes.status === 'fulfilled' && Array.isArray(fallbackRes.value))
            ? fallbackRes.value : [];

        // Fusionar sin duplicar por id_reporte (locales prevalecen)
        const mapa = new Map();
        externos.forEach(r => {
            const id = String(r.id_reporte || '');
            if (id) mapa.set(id, r);
        });
        locales.forEach(r => {
            const id = String(r.id_reporte || '');
            if (id) mapa.set(id, { ...(mapa.get(id) || {}), ...r });
        });

        // Ordenar cronológicamente: más reciente primero
        const fusionados = Array.from(mapa.values());
        fusionados.sort((a, b) => {
            const fa = new Date(a.fecha || a.FECHA || a.fecha_hora || 0).getTime();
            const fb = new Date(b.fecha || b.FECHA || b.fecha_hora || 0).getTime();
            return fb - fa;
        });

        return fusionados;
    }

    /**
     * Lista plantillas de calidad filtradas por categoría y subcategoría directamente de la tabla `plantillas` de Supabase.
     * @param {string|{categoria:string, subcategoria:string}} [params]
     * @returns {Promise<Array<{id?:number, idx?:number, categoria:string, subcategoria?:string, valor:string, texto?:string}>>}
     */
    async getPlantillas(params = '') {
        const categoria = typeof params === 'object' ? params.categoria : params;
        const subcategoria = typeof params === 'object' ? params.subcategoria : null;

        // 1. Consulta directa a la tabla `plantillas` de Supabase
        // Tabla tiene solo: categoria, subcategoria, valor (valor es único)
        try {
            const client = this._getClient();
            if (client) {
                let query = client.from('plantillas').select('categoria, subcategoria, valor');
                if (categoria) {
                    query = query.ilike('categoria', categoria);
                }
                // NO filtramos subcategoria en SQL: puede tener \r\n al final en la BD
                const { data, error } = await query;
                if (!error && Array.isArray(data) && data.length > 0) {
                    const catNorm = (categoria || '').trim().toLowerCase();
                    const subNorm = subcategoria ? subcategoria.trim().toLowerCase() : null;
                    const filtered = data.filter(d => {
                        const dCat = (d.categoria || '').trim().toLowerCase();
                        const dSub = d.subcategoria ? d.subcategoria.trim().toLowerCase() : null;
                        if (catNorm && dCat !== catNorm) return false;
                        if (subNorm && dSub !== subNorm) return false;
                        return true;
                    });
                    if (filtered.length > 0) {
                        return filtered.map(d => ({
                            id: (d.valor || '').trim(),   // valor como identificador para el UI
                            categoria: (d.categoria || '').trim(),
                            subcategoria: d.subcategoria ? d.subcategoria.trim() : null,
                            valor: (d.valor || '').trim(),
                            texto: (d.valor || '').trim()
                        }));
                    }
                }
            }
        } catch (err) {
            console.warn('[DataRepository] getPlantillas direct table error:', err);
        }

        // 2. Fallback vía Edge Function /formularios
        try {
            const res = await this._callFormularios({ accion: 'LISTAR_PLANTILLAS', categoria, subcategoria, tipo: categoria });
            if (res?.data && Array.isArray(res.data)) {
                const catNorm = (categoria || '').trim().toLowerCase();
                const subNorm = subcategoria ? subcategoria.trim().toLowerCase() : null;
                return res.data
                    .filter(d => {
                        const dCat = (d.categoria || '').trim().toLowerCase();
                        const dSub = d.subcategoria ? d.subcategoria.trim().toLowerCase() : null;
                        if (catNorm && dCat !== catNorm) return false;
                        if (subNorm && dSub !== subNorm) return false;
                        return true;
                    })
                    .map(d => ({
                        id: (d.valor || '').trim(),
                        categoria: (d.categoria || categoria || '').trim(),
                        subcategoria: d.subcategoria ? d.subcategoria.trim() : (subcategoria || null),
                        valor: (d.valor || d.texto || '').trim(),
                        texto: (d.valor || d.texto || '').trim()
                    }));
            }
        } catch (err) {
            console.error('[DataRepository] Error al listar plantillas:', err);
        }
        return [];
    }

    /**
     * Crea una plantilla de calidad en la tabla `plantillas` de Supabase.
     * @param {{ categoria: string, subcategoria?: string, valor: string, tipo?: string, texto?: string }} plantilla
     */
    async createPlantilla({ categoria, subcategoria = null, valor, tipo, texto }) {
        const cat = (categoria || tipo || '').trim();
        const val = (valor || texto || '').trim();
        const sub = subcategoria ? subcategoria.trim() : null;

        // 1. Upsert directo en la tabla `plantillas` (valor es único)
        try {
            const client = this._getClient();
            if (client) {
                const insertData = { categoria: cat, subcategoria: sub, valor: val };
                const { data, error } = await client
                    .from('plantillas')
                    .upsert([insertData], { onConflict: 'valor' })
                    .select('categoria, subcategoria, valor');
                if (!error && data && data.length > 0) {
                    return data[0];
                }
            }
        } catch (err) {
            console.warn('[DataRepository] createPlantilla direct table error:', err);
        }

        // 2. Fallback Edge function
        const res = await this._callFormularios({ accion: 'CREAR_PLANTILLA', categoria: cat, subcategoria: sub, valor: val, tipo: cat, texto: val });
        if (!res?.success) throw new Error(res?.message || 'Error al crear plantilla.');
        return res.data;
    }

    /**
     * Elimina una plantilla por su valor único de la tabla `plantillas`.
     * @param {string} valorKey - El valor único de la plantilla a eliminar
     */
    async deletePlantilla(valorKey) {
        const val = String(valorKey || '').trim();
        if (!val) throw new Error('Se requiere el valor de la plantilla.');

        try {
            const client = this._getClient();
            if (client) {
                const { error } = await client.from('plantillas').delete().eq('valor', val);
                if (!error) return true;
            }
        } catch (err) {
            console.warn('[DataRepository] deletePlantilla direct table error:', err);
        }

        const res = await this._callFormularios({ accion: 'ELIMINAR_PLANTILLA', valor: val });
        if (!res?.success) throw new Error(res?.message || 'Error al eliminar plantilla.');
        return true;
    }

    /**
     * Envía reporte de Novedad a Supabase con mapeo exacto de esquema y fallback SDK
     */
    async submitNovedad(novedad) {
        // Desglose dinámico estructurado para JSONB nativo
        let tipoDetalle = null;
        if (Array.isArray(novedad.insumos) && novedad.insumos.length > 0) {
            tipoDetalle = novedad.insumos;
        } else if (Array.isArray(novedad.telas) && novedad.telas.length > 0) {
            tipoDetalle = novedad.telas;
        } else if (Array.isArray(novedad.cortes) && novedad.cortes.length > 0) {
            tipoDetalle = novedad.cortes;
        } else if (Array.isArray(novedad.codigos) && novedad.codigos.length > 0) {
            tipoDetalle = novedad.codigos;
        } else if (novedad.tipo_detalle) {
            try {
                tipoDetalle = typeof novedad.tipo_detalle === 'string' ? JSON.parse(novedad.tipo_detalle) : novedad.tipo_detalle;
            } catch (_) {
                tipoDetalle = novedad.tipo_detalle;
            }
        }

        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const bogotaDate = new Date(now.toLocaleString("en-US", { timeZone: "America/Bogota" }));
        const ymd = `${bogotaDate.getFullYear()}${pad(bogotaDate.getMonth() + 1)}${pad(bogotaDate.getDate())}`;
        const fechaBogota = `${bogotaDate.getFullYear()}-${pad(bogotaDate.getMonth() + 1)}-${pad(bogotaDate.getDate())}T${pad(bogotaDate.getHours())}:${pad(bogotaDate.getMinutes())}:${pad(bogotaDate.getSeconds())}.${String(now.getMilliseconds()).padStart(3, '0')}-05:00`;

        const prodId = Number(novedad.idProductora || novedad.id_productora || novedad.productora) || 1;
        const nombreProductora = novedad.nombreProductora || novedad.productoraNombre || novedad.productora_nombre || '';
        // El consecutivo id_novedad (NOV{YYYYMMDD}-{COUNT}) lo genera la Edge
        // Function /formularios consultando la tabla `novedades`; NO se calcula
        // aquí para no romper el correlativo creciente de la tabla.

        // 1. Imágenes: enviar TODAS las fotos en `imagenes` para que la Edge
        //    Function /formularios las suba y las guarde SEPARADAS POR COMA en
        //    la columna (mismo formato legacy: "url1,url2,url3").
        //    `imagen` sigue siendo la primera, por compatibilidad.
        const fotosNovedad = Array.isArray(novedad.fotos) ? novedad.fotos : [];
        const imagenesNov = fotosNovedad
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'foto.jpg'
            }));
        const imagenPayload = imagenesNov.length
            ? imagenesNov[0]
            : (typeof novedad.imagen === 'string' ? novedad.imagen : '');

        const cleanPayload = {
            hoja: 'NOVEDADES',
            fecha: fechaBogota,
            lote: Number(novedad.lote || novedad.op || novedad.id) || 0,
            referencia: novedad.referencia || '',
            cantidad: Number(novedad.cantidadTotal || novedad.cantidad_total || 0),
            planta: novedad.planta || '',
            salida: novedad.salida || novedad.fecha_salida || null,
            cuento: novedad.cuento || novedad.modulo || novedad.linea || null,
            proceso: (novedad.proceso || 'CONFECCION').toUpperCase(),
            prenda: novedad.prenda || novedad.tipoPrenda || novedad.tipo_prenda || '',
            genero: novedad.genero || '',
            area: novedad.area || '',
            tipo_novedad: novedad.tipoNovedad || novedad.tipo_novedad || '',
            tipo_detalle: tipoDetalle,
            descripcion: novedad.observaciones || novedad.descripcion || '',
            cantidad_solicitada: Number(novedad.cantidadSolicitada || novedad.cantidad_solicitada || novedad.cantidad || 0),
            imagen: imagenPayload,
            imagenes: imagenesNov.length ? imagenesNov : undefined,
            estado: 'PENDIENTE',
            idProductora: prodId,
            nombreProductora: nombreProductora,
            auditor: novedad.auditor || novedad.auditorNombre || '',
            correo: novedad.email || novedad.correo || '',
            tejido: novedad.tejido || null,
            comentarios: novedad.comentarios || ''
        };

        // Envío obligatorio y exclusivo a través de Edge Function /formularios
        const res = await this._callFormularios(cleanPayload);
        if (res && res.success) {
            return {
                success: true,
                message: res.message || `Novedad ${res.id_novedad} registrada exitosamente.`,
                id_novedad: res.id_novedad,
                data: res.data
            };
        }

        throw new Error(res?.message || 'Error al registrar la novedad en el servidor.');
    }

    /**
     * Actualiza una Novedad existente vía Edge Function /formularios o /resolucion con fallback a SDK Supabase.
     */
    async actualizarNovedad(payload = {}) {
        const idNovedad = payload.id_novedad || payload.idNovedad || payload.id;
        if (!idNovedad) throw new Error('Se requiere el ID de la novedad para actualizar.');

        let tipoDetalle = null;
        if (Array.isArray(payload.insumos) && payload.insumos.length > 0) {
            tipoDetalle = payload.insumos;
        } else if (Array.isArray(payload.telas) && payload.telas.length > 0) {
            tipoDetalle = payload.telas;
        } else if (Array.isArray(payload.cortes) && payload.cortes.length > 0) {
            tipoDetalle = payload.cortes;
        } else if (Array.isArray(payload.codigos) && payload.codigos.length > 0) {
            tipoDetalle = payload.codigos;
        } else if (payload.tipo_detalle || payload.tipoDetalle) {
            const td = payload.tipo_detalle || payload.tipoDetalle;
            try {
                tipoDetalle = typeof td === 'string' ? JSON.parse(td) : td;
            } catch (_) {
                tipoDetalle = td;
            }
        }

        const fotosNovedad = Array.isArray(payload.fotos) ? payload.fotos : [];
        const urlsExistentes = fotosNovedad
            .filter(f => f && f.url && !f.base64)
            .map(f => f.url.trim())
            .filter(Boolean);

        const imagenesNov = fotosNovedad
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'foto.jpg'
            }));

        const cleanPayload = { ...payload };
        delete cleanPayload.fotos;

        if (urlsExistentes.length > 0) {
            cleanPayload.soporteExistente = urlsExistentes.join(',');
        }

        if (imagenesNov.length > 0) {
            cleanPayload.imagenes = imagenesNov;
            if (typeof cleanPayload.imagen !== 'object' || !cleanPayload.imagen?.base64) {
                cleanPayload.imagen = imagenesNov[0];
            }
        } else if (urlsExistentes.length > 0 && !cleanPayload.imagen) {
            cleanPayload.imagen = urlsExistentes[0];
        }

        cleanPayload.tipo_detalle = tipoDetalle;
        cleanPayload.id_novedad = idNovedad;

        // 1. Intentar Edge Function /formularios
        let res = null;
        try {
            res = await this._callFormularios({
                accion: 'ACTUALIZAR_NOVEDAD',
                hoja: 'NOVEDADES',
                ...cleanPayload
            });
        } catch (e) {
            console.warn('[actualizarNovedad] Error en /formularios:', e);
        }

        if (res && res.success) {
            return {
                success: true,
                message: res.message || `Novedad ${idNovedad} actualizada exitosamente.`,
                data: res.data
            };
        }

        // 2. Intentar Edge Function /resolucion
        try {
            const resRes = await this._callResolucion('UPDATE_NOVEDAD', cleanPayload);
            if (resRes && resRes.success) {
                return {
                    success: true,
                    message: resRes.message || `Novedad ${idNovedad} actualizada exitosamente.`,
                    data: resRes.data
                };
            }
        } catch (e) {
            console.warn('[actualizarNovedad] Error en /resolucion:', e);
        }

        // 3. Fallback directo a Supabase SDK
        try {
            const client = this._getClient();
            if (!client) throw new Error('Cliente de Supabase no disponible.');

            const updateRow = {
                lote: Number(payload.lote || payload.op) || 0,
                referencia: payload.referencia || '',
                cantidad: Number(payload.cantidadTotal || payload.cantidad_total || payload.cantidad || 0),
                planta: payload.planta || '',
                salida: payload.salida || payload.fecha_salida || null,
                cuento: payload.cuento || payload.modulo || payload.linea || null,
                proceso: (payload.proceso || 'CONFECCION').toUpperCase(),
                prenda: payload.prenda || payload.tipoPrenda || payload.tipo_prenda || '',
                genero: payload.genero || '',
                area: payload.area || '',
                tipo_novedad: payload.tipoNovedad || payload.tipo_novedad || '',
                tipo_detalle: tipoDetalle,
                descripcion: payload.observaciones || payload.descripcion || '',
                cantidad_solicitada: Number(payload.cantidadSolicitada || payload.cantidad_solicitada || 0),
                tejido: payload.tejido || null,
                comentarios: payload.comentarios || ''
            };

            if (urlsExistentes.length > 0) {
                updateRow.imagen = urlsExistentes.join(',');
            }

            const { data, error } = await client
                .from('novedades')
                .update(updateRow)
                .eq('id_novedad', idNovedad)
                .select();

            if (error) throw error;

            return {
                success: true,
                message: `Novedad ${idNovedad} actualizada exitosamente.`,
                data
            };
        } catch (err) {
            console.error('[SupabaseDataRepository.actualizarNovedad]', err);
            throw new Error(err.message || 'Error al actualizar la novedad.');
        }
    }

    /**
     * Envía auditoría de Calidad a Edge Function /formularios
     */
    async submitCalidad(calidadReport) {
        // Normalizar evidencias: enviar TODAS las fotos en `imagenes` (array de
        // { base64, mimeType, fileName }) para que la Edge Function /formularios
        // las suba y las guarde SEPARADAS POR COMA en `soporte` (mismo formato
        // del legacy uploadArchivoAsync: "url1,url2,url3").
        // `imagen` se mantiene con la primera por compatibilidad.

        const payload = { ...calidadReport };
        const fotosCal = Array.isArray(payload.fotos) ? payload.fotos : [];
        const imagenesCal = fotosCal
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'foto.jpg'
            }));
        if (imagenesCal.length > 0) {
            payload.imagenes = imagenesCal;
            if (typeof payload.imagen !== 'object' || !payload.imagen?.base64) {
                payload.imagen = imagenesCal[0];
            }
        }
        delete payload.fotos;

        return this._callFormularios({
            accion: 'REPORTE_CALIDAD',
            hoja: 'REPORTES',
            ...payload
        });
    }

    /**
     * Actualiza un reporte de Calidad existente vía Edge Function /formularios.
     * Mismo manejo de imágenes que submitCalidad pero con acción ACTUALIZAR_CALIDAD
     * y campo id_reporte obligatorio para identificar la fila a editar.
     */
    async actualizarCalidad(payload = {}) {
        const fotosCal = Array.isArray(payload.fotos) ? payload.fotos : [];

        // URLs existentes (cargadas con loadExisting — sin base64 real)
        const urlsExistentes = fotosCal
            .filter(f => f && f.url && !f.base64)
            .map(f => f.url.trim())
            .filter(Boolean);

        // Imágenes nuevas (tienen base64 real → se suben a R2)
        const imagenesCal = fotosCal
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'foto.jpg'
            }));

        const cleanPayload = { ...payload };
        delete cleanPayload.fotos;

        // Enviar URLs existentes para que la EF las preserve al construir soporte
        if (urlsExistentes.length > 0) {
            cleanPayload.soporteExistente = urlsExistentes.join(',');
        }

        if (imagenesCal.length > 0) {
            cleanPayload.imagenes = imagenesCal;
            if (typeof cleanPayload.imagen !== 'object' || !cleanPayload.imagen?.base64) {
                cleanPayload.imagen = imagenesCal[0];
            }
        }

        const res = await this._callFormularios({
            accion: 'ACTUALIZAR_CALIDAD',
            hoja: 'REPORTES',
            ...cleanPayload
        });

        // Actualizar caché local si existe
        try {
            const cached = JSON.parse(localStorage.getItem('local_calidad_cache') || '[]');
            const idRep = cleanPayload.id_reporte || cleanPayload.ID || cleanPayload.id;
            if (idRep) {
                const idx = cached.findIndex(x => (x.id_reporte || x.ID || x.id) === idRep);
                if (idx >= 0) {
                    cached[idx] = { ...cached[idx], ...cleanPayload };
                } else {
                    cached.unshift(cleanPayload);
                }
                localStorage.setItem('local_calidad_cache', JSON.stringify(cached.slice(0, 50)));
            }
        } catch (_) { }

        return res || { success: true, message: 'Reporte de calidad actualizado exitosamente.' };
    }

    /**
     * Envía visita de Rutero a Edge Function /formularios
     */
    async submitRutero(ruteroItem) {
        return this._callFormularios({
            hoja: 'RUTERO',
            ...ruteroItem
        });
    }

    /**
     * Actualiza datos técnicos de planta a Edge Function /formularios
     */
    async updatePlantaDatos(plantaData) {
        this._plantsCache = null;
        return this._callFormularios({
            accion: 'ACTUALIZAR_PLANTA',
            ...plantaData
        });
    }

    /**
     * Registra una Aprobación de establecimiento (planta / taller anexo) vía
     * Edge Function /formularios (acción INSERT_APROBACION → tabla `aprobaciones`).
     *
     * Las evidencias fotográficas viajan como `imagenes` (array de
     * { base64, mimeType, fileName }) para que la Edge Function las suba y las
     * guarde SEPARADAS POR COMA en la columna `soporte`
     * (mismo formato legacy: "url1,url2,url3").
     */
    async submitAprobacion(aprobacion) {
        const payload = typeof aprobacion?.toPayload === 'function'
            ? aprobacion.toPayload()
            : { ...(aprobacion || {}) };

        const fotos = Array.isArray(payload.fotos) ? payload.fotos : [];
        const imagenes = fotos
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'soporte.jpg'
            }));
        delete payload.fotos;

        const res = await this._callFormularios({
            accion: 'INSERT_APROBACION',
            hoja: 'APROBACIONES',
            aprobacion: payload,
            imagenes: imagenes.length ? imagenes : undefined,
            imagen: imagenes.length ? imagenes[0] : undefined
        });

        if (res && res.success) {
            return {
                success: true,
                message: res.message || 'Aprobación registrada exitosamente.',
                id_aprobacion: res.id_aprobacion
            };
        }

        throw new Error(res?.message || 'Error al registrar la aprobación en el servidor.');
    }

    /**
     * Actualiza una Aprobación existente vía Edge Function /formularios (o /archivo).
     */
    async actualizarAprobacion(payload = {}) {
        const fotos = Array.isArray(payload.fotos) ? payload.fotos : [];
        const imagenes = fotos
            .filter(f => f && f.base64)
            .map(f => ({
                base64: f.base64,
                mimeType: f.mimeType || f.type || 'image/jpeg',
                fileName: f.fileName || f.name || 'soporte.jpg'
            }));
        const cleanPayload = { ...payload };
        delete cleanPayload.fotos;

        let res;
        try {
            res = await this._callFormularios({
                accion: 'ACTUALIZAR_APROBACION',
                hoja: 'APROBACIONES',
                aprobacion: cleanPayload,
                imagenes: imagenes.length ? imagenes : undefined
            });
        } catch (e) {
            console.warn('[actualizarAprobacion] Intento con /formularios falló, probando con /archivo:', e);
            res = await this._callArchivo({
                accion: 'ACTUALIZAR_APROBACION',
                aprobacion: cleanPayload
            });
        }

        // Actualizar en caché local
        try {
            const cached = JSON.parse(localStorage.getItem('local_aprobaciones_cache') || '[]');
            const idAprob = cleanPayload.id_aprobacion || cleanPayload.id;
            const idx = cached.findIndex(x => (x.id_aprobacion || x.id) === idAprob);
            if (idx >= 0) {
                cached[idx] = { ...cached[idx], ...cleanPayload };
            } else {
                cached.unshift(cleanPayload);
            }
            localStorage.setItem('local_aprobaciones_cache', JSON.stringify(cached.slice(0, 50)));
        } catch (_) { }

        return res || { success: true, message: 'Aprobación actualizada exitosamente.' };
    }

    // ── MASTER / LOTES LEGACY COMPAT ──────────────────────────────────────────

    async getMasterLotes(options = {}) {
        return this.getLotes(options);
    }

    // ── Edge Function /nube ───────────────────────────────────
    async _callNube(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/nube`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[nube] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    // ── Edge Function /archivo ────────────────────────────────
    async _callArchivo(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/archivo`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[archivo] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    async listarAprobaciones({ fecha = '', mes, anio, email = '', rol = '', productora = '', desde = '', hasta = '' } = {}) {
        let items = [];

        // 1. Intentar consulta directa SDK Supabase a la tabla `aprobaciones`
        try {
            const client = this._getClient();
            if (client) {
                let query = client.from('aprobaciones').select('*');

                if (productora) {
                    query = query.eq('id_productora', String(productora));
                }

                // Intentar ordenar por fecha_hora
                let { data, error } = await query.order('fecha_hora', { ascending: false }).limit(200);

                if (error) {
                    // Si falla el ordenamiento por nombre de columna, consultar sin order
                    const retry = await client.from('aprobaciones').select('*').limit(200);
                    if (!retry.error && Array.isArray(retry.data)) {
                        data = retry.data;
                        error = null;
                    }
                }

                if (!error && Array.isArray(data) && data.length > 0) {
                    items = data;
                }
            }
        } catch (e) {
            console.warn('[SupabaseDataRepository] SDK select aprobaciones:', e);
        }

        // 2. Si el SDK no trajo datos, intentar REST API directo a PostgREST
        if (!items || items.length === 0) {
            try {
                const token = await this._getAccessToken();
                const headers = {
                    'apikey': ENV.SUPABASE_KEY,
                    'Authorization': `Bearer ${token}`
                };
                let url = `${ENV.SUPABASE_URL}/rest/v1/aprobaciones?select=*&limit=200`;
                if (productora) url += `&id_productora=eq.${encodeURIComponent(productora)}`;

                const resp = await fetch(url, { headers });
                if (resp.ok) {
                    const json = await resp.json();
                    if (Array.isArray(json) && json.length > 0) {
                        items = json;
                    }
                }
            } catch (e) {
                console.warn('[SupabaseDataRepository] REST fetch aprobaciones:', e);
            }
        }

        // 3. Unificar con caché local de aprobaciones recién creadas en el dispositivo
        try {
            const cached = JSON.parse(localStorage.getItem('local_aprobaciones_cache') || '[]');
            if (Array.isArray(cached) && cached.length > 0) {
                const mapIds = new Set(items.map(it => String(it.id_aprobacion || it.id || it.ID || '')));
                const extras = cached.filter(c => !mapIds.has(String(c.id_aprobacion || c.id || c.ID || '')));
                items = [...extras, ...items];
            }
        } catch (_) { }

        // 4. Filtrar por fecha si se especificó (YYYY-MM-DD)
        if (fecha && items.length > 0) {
            return items.filter(item => {
                const fh = String(item.fecha_hora || item.fecha || item.id_aprobacion || item.created_at || '');
                return fh.startsWith(fecha) || fh.includes(fecha);
            });
        }

        return items;
    }

    async listarReportes({ fecha = '', mes, anio, email = '', rol = '', productora = '', desde = '', hasta = '' } = {}) {
        try {
            const [repRes, aprobRes] = await Promise.allSettled([
                this._callArchivo({ accion: 'LISTAR_REPORTES', fecha, mes, anio, email, rol, productora, desde, hasta }),
                this.listarAprobaciones({ fecha, mes, anio, email, rol, productora, desde, hasta })
            ]);

            let reportes = [];
            if (repRes.status === 'fulfilled' && repRes.value) {
                reportes = Array.isArray(repRes.value) ? repRes.value : (repRes.value.data || []);
            }

            let aprobaciones = [];
            if (aprobRes.status === 'fulfilled' && aprobRes.value) {
                const rawAprob = Array.isArray(aprobRes.value) ? aprobRes.value : (aprobRes.value.data || []);
                // Filtrar aprobaciones por email cuando se solicita un auditor específico
                const emailLower = (email || '').toLowerCase().trim();
                const aprobFiltradas = emailLower
                    ? rawAprob.filter(a => {
                        const ca = (a.correo_auditor || '').toLowerCase().trim();
                        const cp = (a.correo_planta || '').toLowerCase().trim();
                        const au = (a.auditor || '').toLowerCase().trim();
                        return ca === emailLower || cp === emailLower || au.includes(emailLower);
                    })
                    : rawAprob;
                aprobaciones = aprobFiltradas.map(a => ({
                    ID: a.id_aprobacion || a.ID || a.id || '',
                    id_aprobacion: a.id_aprobacion || a.ID || a.id || '',
                    LOTE: a.id_aprobacion || a.LOTE || '',
                    REFERENCIA: a.productora || a.REFERENCIA || '',
                    PLANTA: a.nombre_planta || a.PLANTA || a.planta || '',
                    PRODUCTORA: a.productora || a.PRODUCTORA || '',
                    ID_PRODUCTORA: a.id_productora || a.ID_PRODUCTORA || '',
                    PROCESO: 'APROBACIÓN',
                    LINEA: '',
                    PRENDA: Array.isArray(a.fuerte) ? a.fuerte.join(', ') : (typeof a.fuerte === 'string' ? a.fuerte : (a.PRENDA || '')),
                    GENERO: '',
                    FECHA: a.fecha_hora || a.FECHA || a.created_at || '',
                    TIPO_VISITA: 'APROBACION',
                    CONCLUSION: a.estado || a.CONCLUSION || 'APROBADO',
                    ESTADO: a.estado || a.ESTADO || 'APROBADO',
                    OBSERVACIONES: a.comentarios || a.OBSERVACIONES || '',
                    EMAIL: a.correo_auditor || a.correo_planta || a.EMAIL || '',
                    AUDITOR: a.auditor || a.AUDITOR || '',
                    SOPORTE: a.soporte || a.SOPORTE || '',
                    FIRMA_SVG: a.firma_svg || a.FIRMA_SVG || '',
                    ...a
                }));
            }

            // Unificar por ID asegurando que los datos actualizados prevalezcan
            const mapa = new Map();
            reportes.forEach(r => {
                const id = String(r.ID || r.id_reporte || r.id_aprobacion || r.id || '');
                if (id) mapa.set(id, r);
            });
            aprobaciones.forEach(a => {
                const id = String(a.ID || a.id_aprobacion || a.id || '');
                if (id) {
                    const prev = mapa.get(id) || {};
                    mapa.set(id, { ...prev, ...a });
                }
            });

            const combinados = Array.from(mapa.values());
            combinados.sort((a, b) => new Date(b.FECHA || b.fecha_hora || 0).getTime() - new Date(a.FECHA || a.fecha_hora || 0).getTime());

            // Guardia cliente: si se pidió un email específico, filtrar los que no coinciden
            const emailLowerG = (email || '').toLowerCase().trim();
            if (emailLowerG) {
                return combinados.filter(r => {
                    const re = (r.EMAIL || r.correo || r.email || r.AUDITOR || r.auditor || '').toLowerCase().trim();
                    return re === emailLowerG || re.includes(emailLowerG);
                });
            }

            return combinados;
        } catch (err) {
            console.error('[SupabaseDataRepository.listarReportes]', err);
            return [];
        }
    }

    async listarLiquidaciones({ mes, anio, email = '', rol = '' } = {}) {
        return this._callArchivo({ accion: 'LISTAR_LIQUIDACIONES', mes, anio, email, rol });
    }

    /**
     * Guarda (upsert) los metadatos de una liquidación de rodamiento en Supabase.
     */
    async guardarLiquidacion(payload = {}) {
        return this._callArchivo({
            accion: 'GUARDAR_LIQUIDACION',
            ...payload
        });
    }

    /**
     * Actualiza el estado de una liquidación de rodamiento en Supabase.
     */
    async actualizarEstadoLiquidacion({ id, estado } = {}) {
        return this._callArchivo({
            accion: 'ACTUALIZAR_ESTADO_LIQUIDACION',
            id,
            estado
        });
    }

    // ── CUENTAS DE COBRO (Edge Function /cuentas) ─────────────────────────────

    async _callCuentas(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/cuentas`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[cuentas] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    /**
     * Lista las cuentas de cobro del usuario autenticado vía EF /cuentas (LISTAR_CUENTAS).
     */
    async listarCuentas({ email = '', rol = '' } = {}) {
        return this._callCuentas({ accion: 'LISTAR_CUENTAS', email, rol });
    }

    /**
     * Guarda (upsert) una cuenta de cobro vía EF /cuentas (GUARDAR_CUENTA).
     */
    async guardarCuenta(payload = {}) {
        return this._callCuentas({
            accion: 'GUARDAR_CUENTA',
            ...payload
        });
    }

    /**
     * Elimina una cuenta de cobro por id vía EF /cuentas (ELIMINAR_CUENTA).
     */
    async eliminarCuenta(id) {
        return this._callCuentas({
            accion: 'ELIMINAR_CUENTA',
            id
        });
    }

    /**
     * Catálogo de productoras (EF /nube · LISTAR_PRODUCTORAS).
     * Devuelve id_productora, nit, productora y nombre_corto.
     * Caché en memoria + localStorage con revalidación para carga instantánea (0ms).
     */
    async listarProductoras() {
        if (this._productorasCache && this._productorasCache.length > 0) {
            return this._productorasCache;
        }

        try {
            const cached = localStorage.getItem('cache_productoras_catalogo');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    this._productorasCache = parsed;
                }
            }
        } catch (_) { }

        if (this._productorasPromise) {
            return this._productorasPromise;
        }

        this._productorasPromise = (async () => {
            try {
                const res = await this._callNube({ accion: 'LISTAR_PRODUCTORAS' });
                const list = res?.productoras || [];
                if (Array.isArray(list) && list.length > 0) {
                    this._productorasCache = list;
                    try {
                        localStorage.setItem('cache_productoras_catalogo', JSON.stringify(list));
                    } catch (_) { }
                }
                return this._productorasCache || list;
            } catch (err) {
                console.error('[DataRepository] Error al listar productoras:', err);
                return this._productorasCache || [];
            } finally {
                this._productorasPromise = null;
            }
        })();

        if (this._productorasCache && this._productorasCache.length > 0) {
            return this._productorasCache;
        }

        return this._productorasPromise;
    }

    async obtenerReporte(idReporte) {
        if (String(idReporte).startsWith('APR') || String(idReporte).includes('APROB')) {
            try {
                const client = this._getClient();
                if (client) {
                    // 1. Obtener fila completa de aprobaciones
                    const { data, error } = await client
                        .from('aprobaciones')
                        .select('*')
                        .eq('id_aprobacion', idReporte)
                        .maybeSingle();

                    if (!error && data) {
                        // 2. Buscar perfil del AUDITOR en perfiles (igual que la EF archivo hace para calidad)
                        //    Esto rellena auditor_firma, auditor_cedula, auditor_nombre para la plantilla
                        let perfilAuditor = null;
                        const correoAuditor = (data.correo_auditor || '').toLowerCase().trim();

                        if (correoAuditor) {
                            const { data: p1 } = await client
                                .from('perfiles')
                                .select('cedula, full_name, firma_svg')
                                .ilike('email', correoAuditor)
                                .maybeSingle();
                            if (p1) perfilAuditor = p1;
                        }

                        if (!perfilAuditor && data.auditor) {
                            const { data: p2 } = await client
                                .from('perfiles')
                                .select('cedula, full_name, firma_svg')
                                .ilike('full_name', `%${data.auditor.trim()}%`)
                                .maybeSingle();
                            if (p2) perfilAuditor = p2;
                        }

                        // 3. Retornar datos enriquecidos con campos del perfil del auditor
                        return {
                            ...data,
                            // Firma y datos del AUDITOR (desde perfiles.firma_svg — igual que calidad-basica.html línea 1049)
                            auditor_firma: perfilAuditor?.firma_svg || '',
                            auditor_cedula: perfilAuditor?.cedula || '',
                            auditor_nombre: perfilAuditor?.full_name || data.auditor || '',
                            // Mantener auditor original por compatibilidad
                            auditor: perfilAuditor?.full_name || data.auditor || '',
                        };
                    }
                }
            } catch (e) {
                console.warn('[SupabaseDataRepository.obtenerReporte] Fallback aprobación:', e);
            }
        }

        try {
            const res = await this._callArchivo({ accion: 'OBTENER_REPORTE', id_reporte: idReporte });
            if (res?.data || (res && !res.error && res.id_reporte)) return res;
        } catch (errLocal) {
            const msg = errLocal?.message || String(errLocal || '');
            if (!/no encontrado|se requiere id_reporte/i.test(msg)) {
                console.warn('[SupabaseDataRepository.obtenerReporte] Falló consulta local:', msg);
            }
        }

        // Fallback para traer el reporte completo de la base externa si no existe localmente
        try {
            const { obtenerReporteFallback } = await import('../../presentation/modules/archivo/utils/fallbackMisReportesService.js');
            const fb = await obtenerReporteFallback(idReporte);
            if (fb) return { success: true, data: fb };
        } catch (_) { }

        return null;
    }

    /**
     * Obtiene un reporte de calidad para visualización desde el historial
     * del modal de Datos en CalidadSubForm. A diferencia de obtenerReporte,
     * NO filtra por propietario: cualquier auditor autenticado puede ver
     * reportes de otros auditores para la misma OP.
     */
    async obtenerReporteHistorial(idReporte) {
        if (String(idReporte).startsWith('APR') || String(idReporte).includes('APROB')) {
            try {
                const client = this._getClient();
                if (client) {
                    const { data, error } = await client
                        .from('aprobaciones')
                        .select('*')
                        .eq('id_aprobacion', idReporte)
                        .maybeSingle();

                    if (!error && data) {
                        let perfilAuditor = null;
                        const correoAuditor = (data.correo_auditor || '').toLowerCase().trim();
                        if (correoAuditor) {
                            const { data: p1 } = await client
                                .from('perfiles')
                                .select('cedula, full_name, firma_svg')
                                .ilike('email', correoAuditor)
                                .maybeSingle();
                            if (p1) perfilAuditor = p1;
                        }
                        if (!perfilAuditor && data.auditor) {
                            const { data: p2 } = await client
                                .from('perfiles')
                                .select('cedula, full_name, firma_svg')
                                .ilike('full_name', `%${data.auditor.trim()}%`)
                                .maybeSingle();
                            if (p2) perfilAuditor = p2;
                        }
                        return {
                            ...data,
                            auditor_firma: perfilAuditor?.firma_svg || '',
                            auditor_cedula: perfilAuditor?.cedula || '',
                            auditor_nombre: perfilAuditor?.full_name || data.auditor || '',
                            auditor: perfilAuditor?.full_name || data.auditor || '',
                        };
                    }
                }
            } catch (e) {
                console.warn('[SupabaseDataRepository.obtenerReporteHistorial] Fallback aprobación:', e);
            }
        }

        try {
            const res = await this._callArchivo({ accion: 'OBTENER_REPORTE_HISTORIAL', id_reporte: idReporte });
            if (res?.data || (res && !res.error && res.id_reporte)) return res;
        } catch (errLocal) {
            // "Reporte no encontrado" es un caso esperado para históricos que solo
            // viven en la base externa: el flujo continúa con el fallback.
            const msg = errLocal?.message || String(errLocal || '');
            if (!/no encontrado|se requiere id_reporte/i.test(msg)) {
                console.warn('[SupabaseDataRepository.obtenerReporteHistorial] Falló consulta:', msg);
            }
        }

        // Fallback a base externa si no existe localmente
        try {
            const { obtenerReporteFallback } = await import('../../presentation/modules/archivo/utils/fallbackMisReportesService.js');
            const fb = await obtenerReporteFallback(idReporte);
            if (fb) return { success: true, data: fb };
        } catch (_) { }

        return null;
    }

    // ── Edge Function /emails ─────────────────────────────────
    async _callEmails(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(ENV.EMAIL_FUNCTION_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({ message: `HTTP ${resp.status}` }));
            throw new Error(err.message || err.error || `Error enviando correo: HTTP ${resp.status}`);
        }
        return resp.json();
    }

    /**
     * Envía explícitamente un reporte de calidad por correo con su plantilla .html
     * @param {Object} payload
     * @param {string} payload.email - Destinatario
     * @param {Array<string>} [payload.cc] - Con copia
     * @param {string} [payload.subject] - Asunto personalizado
     * @param {string} [payload.attachmentHtml] - HTML completo de la plantilla de impresión
     * @param {string} [payload.attachmentName] - Nombre del archivo adjunto .html
     * @param {Object} [payload.reporte] - Datos completos del reporte
     * @param {string} [payload.nombre] - Nombre de la planta o destinatario
     */
    async enviarEmailReporte(payload = {}) {
        return this._callEmails({
            accion: 'REPORTE_CALIDAD',
            ...payload
        });
    }

    // ── Edge Function /accesos ────────────────────────────────

    async _callAccesos(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/accesos`, {
            method: 'POST',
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
            throw new Error(`[accesos] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    /**
     * Obtiene la configuración completa de accesos desde Supabase.
     * @returns {Promise<Record<string, Record<string, boolean>>>}
     */
    async getAccesos() {
        try {
            const res = await this._callAccesos({ accion: 'LISTAR_ACCESOS' });
            if (res?.success && res.data) return res.data;
        } catch (edgeErr) {
            // Si la Edge Function falló, intentar consulta directa a la tabla como fallback
            try {
                const client = this._getClient();
                if (client) {
                    let { data, error } = await client
                        .from('accesos')
                        .select('rol, modulo_id, habilitado');

                    if (error || !data || data.length === 0) {
                        const fallbackRes = await client
                            .from('accesos_modulos')
                            .select('rol, modulo_id, habilitado');
                        if (!fallbackRes.error && fallbackRes.data) {
                            data = fallbackRes.data;
                            error = null;
                        }
                    }

                    if (!error && data && data.length > 0) {
                        const config = {};
                        for (const row of data) {
                            const r = (row.rol || '').toUpperCase();
                            if (!config[r]) config[r] = {};
                            config[r][row.modulo_id] = row.habilitado === true || row.habilitado === 'true' || row.habilitado === 1;
                        }
                        return config;
                    }
                }
            } catch (_) { }

            throw edgeErr;
        }
    }

    /**
     * Actualiza un permiso puntual en Supabase.
     * @param {string} rol
     * @param {string} moduloId
     * @param {boolean} habilitado
     */
    async setAcceso(rol, moduloId, habilitado) {
        const res = await this._callAccesos({
            accion: 'SET_ACCESO',
            rol,
            modulo_id: moduloId,
            habilitado: Boolean(habilitado)
        });
        if (!res?.success) throw new Error(res?.message || 'Error al actualizar acceso.');
        return res;
    }

    /**
     * Reemplaza todos los permisos de un rol en Supabase.
     * @param {string} rol
     * @param {Record<string, boolean>} permisos  { modulo_id: boolean }
     */
    async setRolAccesos(rol, permisos) {
        const res = await this._callAccesos({
            accion: 'SET_ROL_ACCESOS',
            rol,
            permisos
        });
        if (!res?.success) throw new Error(res?.message || 'Error al actualizar rol.');
        return res;
    }

    /**
     * Restaura todos los roles a los valores del seed de fábrica.
     */
    async resetAccesos() {
        const res = await this._callAccesos({ accion: 'RESET_DEFAULTS' });
        if (!res?.success) throw new Error(res?.message || 'Error al restaurar accesos.');
        return res;
    }

    /**
     * Obtiene la configuración de activación de los fallbacks externos.
     */
    async getConfigFallbacks() {
        const res = await this._callAccesos({ accion: 'GET_CONFIG_FALLBACKS' });
        if (!res?.success) throw new Error(res?.message || 'Error al obtener fallbacks.');
        return res.data;
    }

    /**
     * Guarda la configuración de activación de los fallbacks externos.
     */
    async setConfigFallbacks(config) {
        const res = await this._callAccesos({ accion: 'SET_CONFIG_FALLBACKS', config });
        if (!res?.success) throw new Error(res?.message || 'Error al guardar fallbacks.');
        return res;
    }

    /**
     * Lista usuarios del sistema con estado, biometría y sesiones para auditoría.
     */
    async listarUsuariosSeguridad() {
        const res = await this._callAccesos({ accion: 'LISTAR_USUARIOS_SEGURIDAD' });
        if (!res?.success) throw new Error(res?.message || 'Error al listar usuarios.');
        return res.users || [];
    }

    /**
     * Cierra la sesión activa de un usuario de forma remota.
     */
    async cerrarSesionUsuario(target_user_id) {
        const res = await this._callAccesos({ accion: 'CERRAR_SESION_USUARIO', target_user_id });
        if (!res?.success) throw new Error(res?.message || 'Error al cerrar sesión.');

        // Broadcast realtime para desconexión instantánea (<100ms) de cualquier ventana activa
        try {
            const client = this._getClient();
            if (client) {
                const ch = client.channel('security-revocations');
                await ch.send({
                    type: 'broadcast',
                    event: 'SIGNOUT',
                    payload: { userId: target_user_id }
                });
            }
        } catch (_) {}

        return res;
    }

    /**
     * Cierra todas las sesiones activas en el sistema.
     */
    async cerrarTodasSesiones() {
        const res = await this._callAccesos({ accion: 'CERRAR_TODAS_SESIONES' });
        if (!res?.success) throw new Error(res?.message || 'Error al cerrar todas las sesiones.');

        // Broadcast realtime para desconexión instantánea de todas las sesiones
        try {
            const client = this._getClient();
            if (client) {
                const ch = client.channel('security-revocations');
                await ch.send({
                    type: 'broadcast',
                    event: 'SIGNOUT',
                    payload: { userId: 'ALL' }
                });
            }
        } catch (_) {}

        return res;
    }

    /**
     * Valida si la sesión actual sigue activa con respecto al timestamp de revocaciones.
     */
    async validarSesion(loginTimestamp) {
        try {
            const res = await this._callAccesos({ accion: 'VALIDAR_SESION', login_timestamp: loginTimestamp });
            return res;
        } catch (_) {
            return { success: true, valid: true };
        }
    }

    /**
     * Suspende o reactiva el acceso de un usuario.
     */
    async banearUsuario(target_user_id, banear) {
        const res = await this._callAccesos({ accion: 'BANEAR_USUARIO', target_user_id, banear: Boolean(banear) });
        if (!res?.success) throw new Error(res?.message || 'Error al actualizar baneo.');
        return res;
    }

    /**
     * Elimina definitivamente a un usuario (auth + biometría + perfil).
     */
    async eliminarUsuarioTotal(target_user_id, target_email) {
        const res = await this._callAccesos({ accion: 'ELIMINAR_USUARIO_TOTAL', target_user_id, target_email });
        if (!res?.success) throw new Error(res?.message || 'Error al eliminar usuario.');
        return res;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // RESOLUCIÓN DE NOVEDADES & CHAT
    // ──────────────────────────────────────────────────────────────────────────

    /**
     * Helper para llamar a la Edge Function /resolucion
     */
    async _callResolucion(accion, extra = {}) {
        try {
            const token = await this._getAccessToken();
            const resp = await fetch(`${ENV.FUNCTIONS_URL}/resolucion`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({ accion, ...extra })
            });
            if (resp.ok) {
                return await resp.json();
            }
        } catch (_) { }
        return null;
    }

    /**
     * Obtiene novedades para el módulo de Resolución con filtrado por rol, productora y estado.
     */
    async getNovedadesResolucion({ soloFinalizados = false, fecha = '', productora = '', rol = '' } = {}) {
        let lista = [];
        // 1. Intentar Edge Function /resolucion
        const efRes = await this._callResolucion('LISTAR_NOVEDADES', { soloFinalizados, fecha, productora, rol });
        if (efRes?.success && Array.isArray(efRes.data)) {
            lista = efRes.data;
        } else {
            // 2. Fallback directo a SDK Supabase
            try {
                const client = this._getClient();
                if (!client) return [];

                let query = client
                    .from('novedades')
                    .select('*')
                    .order('fecha', { ascending: false });

                if (soloFinalizados === true || soloFinalizados === 'true') {
                    query = query.eq('estado', 'FINALIZADO');
                } else if (String(soloFinalizados).toUpperCase() === 'TODOS' || String(soloFinalizados).toUpperCase() === 'ALL') {
                    // sin filtro de estado, incluye todas las novedades
                } else {
                    query = query.in('estado', ['PENDIENTE', 'ELABORACION']);
                }

                const normRol = String(rol).toUpperCase().trim();
                const isAdminOrMod = ['ADMIN', 'MODERATOR', 'MODERADOR'].includes(normRol);

                if (productora && !isAdminOrMod) {
                    query = query.or(`id_productora.eq.${productora},productora.eq.${productora}`);
                }

                if (fecha) {
                    const ymd = String(fecha).trim().split('T')[0];
                    query = query.ilike('fecha', `%${ymd}%`);
                }

                const { data, error } = await query;
                if (error) throw error;
                lista = data || [];
            } catch (err) {
                console.error('[SupabaseDataRepository.getNovedadesResolucion] SDK error:', err);
                return [];
            }
        }

        // Sanitizar y auto-corregir columna chat si fue guardada como string a JSONB nativo
        if (Array.isArray(lista) && lista.length > 0) {
            const client = this._getClient();
            lista.forEach(n => {
                if (typeof n.chat === 'string' && n.chat.trim().startsWith('{')) {
                    try {
                        let parsed = JSON.parse(n.chat);
                        if (typeof parsed === 'string') parsed = JSON.parse(parsed);
                        if (parsed && typeof parsed === 'object') {
                            n.chat = parsed;
                            // Corregir en segundo plano en Supabase para que quede como objeto JSONB nativo
                            if (client) {
                                const idNov = n.id_novedad || n.idNovedad;
                                client.from('novedades')
                                    .update({ chat: parsed })
                                    .eq('id_novedad', idNov)
                                    .then(() => { })
                                    .catch(() => { });
                            }
                        }
                    } catch (_) { }
                }
            });
        }

        return lista;
    }

    /**
     * Actualiza el estado y metadatos de resolución de una novedad.
     */
    async updateNovedadEstado({ idNovedad, estado, auditor = '', metadata = {} }) {
        const estadoNorm = String(estado).toUpperCase().trim();

        // 1. Intentar Edge Function
        const efRes = await this._callResolucion('UPDATE_ESTADO', {
            idNovedad,
            estado: estadoNorm,
            auditor,
            comentarios: metadata.comentarios || '',
            cobro: metadata.cobro || ''
        });
        if (efRes?.success) return efRes;

        // 2. Fallback SDK
        try {
            const client = this._getClient();
            if (!client) throw new Error('Cliente de Supabase no disponible.');

            const updatePayload = {
                estado: estadoNorm
            };

            if (metadata.comentarios) updatePayload.comentarios = metadata.comentarios;
            if (metadata.cobro) updatePayload.cobro = metadata.cobro;

            // Construir historial de estados
            try {
                const { data: curNov } = await client
                    .from('novedades')
                    .select('estado, historial_estados')
                    .eq('id_novedad', idNovedad)
                    .maybeSingle();

                const estadoAnt = curNov?.estado || 'PENDIENTE';
                const hist = curNov?.historial_estados || '';
                const ts = new Date().toISOString();
                const entrada = `${estadoAnt}->${estadoNorm}@${ts}`;
                updatePayload.historial_estados = hist ? `${hist}|${entrada}` : entrada;
            } catch (_) { }

            const { data, error } = await client
                .from('novedades')
                .update(updatePayload)
                .eq('id_novedad', idNovedad)
                .select();

            if (error) throw error;
            return { success: true, message: `Novedad ${idNovedad} actualizada a ${estadoNorm}.`, data };
        } catch (err) {
            console.error('[SupabaseDataRepository.updateNovedadEstado]', err);
            throw new Error(err.message || 'Error al actualizar el estado de la novedad.');
        }
    }

    /**
     * Sincroniza datos técnicos faltantes con el lote Master.
     */
    async syncNovedadMaster({ idNovedad, dataMaster = {} }) {
        const efRes = await this._callResolucion('SYNC_MASTER', { idNovedad, dataMaster });
        if (efRes?.success) return efRes;

        try {
            const client = this._getClient();
            if (!client) throw new Error('Cliente de Supabase no disponible.');

            const updatePayload = { ...dataMaster };
            const { data, error } = await client
                .from('novedades')
                .update(updatePayload)
                .eq('id_novedad', idNovedad)
                .select();

            if (error) throw error;
            return { success: true, message: 'Datos sincronizados exitosamente con Master.', data };
        } catch (err) {
            console.error('[SupabaseDataRepository.syncNovedadMaster]', err);
            throw new Error(err.message || 'Error al sincronizar datos con Master.');
        }
    }

    /**
     * Obtiene el historial de mensajes de chat por novedad.
     */
    async getChatMessages(idNovedad, productora = '') {
        const trimmedId = String(idNovedad).trim();

        // 1. Intentar EF /resolucion (bypasea RLS via Service Role Key)
        const efRes = await this._callResolucion('GET_CHAT', { idNovedad: trimmedId, productora });
        if (efRes?.success && Array.isArray(efRes.data)) {
            return efRes.data;
        }

        // 2. Intentar EF /chat-realtime
        try {
            const token = await this._getAccessToken();
            const url = `${ENV.FUNCTIONS_URL}/chat-realtime?action=get_messages&id_novedad=${encodeURIComponent(trimmedId)}&productora=${encodeURIComponent(productora)}`;
            const res = await fetch(url, {
                headers: { 'Authorization': `Bearer ${token}`, 'apikey': ENV.SUPABASE_KEY }
            });
            if (res.ok) {
                const json = await res.json();
                if (json.success && Array.isArray(json.messages || json.data)) {
                    return json.messages || json.data;
                }
            }
        } catch (_) { }

        // 3. Fallback a consulta directa tabla `chat`
        try {
            const client = this._getClient();
            if (!client) return [];

            const { data, error } = await client
                .from('chat')
                .select('*')
                .eq('id_novedad', trimmedId);

            if (error) throw error;

            const sorted = (data || []).sort((a, b) => {
                const tsA = new Date(a.created_at || a.ts || a.timestamp || 0).getTime();
                const tsB = new Date(b.created_at || b.ts || b.timestamp || 0).getTime();
                return tsA - tsB;
            });

            return sorted;
        } catch (err) {
            console.error('[SupabaseDataRepository.getChatMessages]', err);
            return [];
        }
    }

    /**
     * Obtiene los mensajes recientes de chat para listar conversaciones activas.
     * Si se proporciona `userId`, filtra de manera segura los chats directos para traer
     * únicamente los del usuario actual, más los chats de novedades operativas.
     * @param {string} [userId]
     */
    async getActiveChats(userId = null) {
        const client = this._getClient();
        if (!client) return [];
        try {
            if (userId) {
                const uId = String(userId).trim();
                try {
                    // Consulta segura: novedades (tipo no es DIRECTO o nulo) + DMs donde el usuario participa
                    const { data, error } = await client
                        .from('chat')
                        .select('*')
                        .or(`tipo.is.null,tipo.neq.DIRECTO,and(tipo.eq.DIRECTO,or(emisor_id.eq.${uId},destinatario_id.eq.${uId}))`)
                        .order('created_at', { ascending: false })
                        .limit(300);

                    if (!error && Array.isArray(data)) {
                        return data;
                    }
                } catch (_) {
                    // Fallback a select general si las columnas nuevas no están creadas en Supabase
                }
            }

            // Fallback estándar (300 más recientes)
            const { data, error } = await client
                .from('chat')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(300);

            if (error) {
                console.warn('[SupabaseDataRepository.getActiveChats] error:', error);
                return [];
            }
            return data || [];
        } catch (err) {
            console.warn('[SupabaseDataRepository.getActiveChats] err:', err);
            return [];
        }
    }

    /**
     * Sube una imagen de chat a R2.
     * Estrategia 1: URL firmada via EF /perfiles (tipo='chat') — mismo patrón que SUBIR_FOTO.
     * Estrategia 2 (fallback): base64 via EF /formularios (accion='UPLOAD_CHAT_IMAGE').
     * @param {File} file
     * @returns {Promise<string>} URL pública en R2
     */
    async _uploadChatImage(file) {
        const token = await this._getAccessToken();

        // ── Estrategia 1: URL firmada de R2 via /perfiles ──────────────────────
        try {
            const r1 = await fetch(`${ENV.FUNCTIONS_URL}/perfiles`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify({ accion: 'SUBIR_FOTO', tipo: 'chat' })
            });
            const j1 = await r1.json();
            if (j1.success && j1.data?.uploadUrl) {
                const { uploadUrl, publicUrl } = j1.data;
                const r2 = await fetch(uploadUrl, {
                    method: 'PUT',
                    body: file,
                    headers: { 'Content-Type': file.type || 'image/jpeg', 'x-upsert': 'true' }
                });
                if (r2.ok) return publicUrl;
            }
        } catch (_) { /* cae al fallback */ }

        // ── Estrategia 2 (fallback): base64 via /formularios ───────────────────
        const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = ev => resolve((ev.target.result || '').split(',')[1] || '');
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });

        const res = await this._callFormularios({
            accion: 'UPLOAD_CHAT_IMAGE',
            base64,
            mimeType: file.type || 'image/jpeg',
            fileName: file.name || `chat_${Date.now()}.jpg`
        });

        const publicUrl = res?.data?.url || res?.url || (typeof res?.data === 'string' ? res.data : '');
        if (res?.success && publicUrl) return publicUrl;
        throw new Error(res?.message || 'No se pudo subir la imagen del chat');
    }

    /**
     * Envía un mensaje al hilo de chat de una novedad.
     * - Si `payload.imagenFile` (File) está presente, lo sube a R2 primero.
     * - `payload.imagen` debe ser una URL pública. Si llega base64, se descarta.
     */
    async sendChatMessage(payload = {}) {
        // Subir imagen a R2 si viene como File object
        let imagenUrl = '';
        if (payload.imagenFile instanceof File) {
            try {
                imagenUrl = await this._uploadChatImage(payload.imagenFile);
            } catch (uploadErr) {
                console.error('[sendChatMessage] Error subiendo imagen a R2:', uploadErr);
                if (!payload.mensaje || !String(payload.mensaje).trim()) {
                    throw new Error('Error al subir la imagen: ' + (uploadErr.message || 'Fallo de conexión'));
                }
            }
        } else {
            // Sanitizar: rechazar base64 — solo se aceptan URLs públicas
            const rawImagen = payload.imagen || payload.imagen_url || '';
            imagenUrl = rawImagen.startsWith('data:') ? '' : rawImagen;
        }

        const isDM = String(payload.idNovedad || payload.id_novedad || '').startsWith('DM_');

        const row = {
            id_msg: `MSG${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(payload.idNovedad || payload.id_novedad || '').split('-')[1] || '0'}-${Date.now().toString(36).toUpperCase()}`,
            id_novedad: String(payload.idNovedad || payload.id_novedad || '').trim(),
            op: payload.lote ? Number(payload.lote) : (payload.op ? Number(payload.op) : 0),
            productora: payload.productora ? Number(payload.productora) : 1,
            autor: payload.emisor || payload.autor || payload.usuario || 'Usuario',
            rol: payload.rol || 'USUARIO',
            mensaje: payload.mensaje || '',
            imagen_url: imagenUrl,
            created_at: new Date().toISOString()
        };

        if (payload.tipo || isDM) {
            row.tipo = payload.tipo || (isDM ? 'DIRECTO' : 'NOVEDAD');
        }
        if (payload.emisor_id || payload.emisorId) {
            row.emisor_id = String(payload.emisor_id || payload.emisorId).trim();
        }
        if (payload.destinatario_id || payload.destinatarioId) {
            row.destinatario_id = String(payload.destinatario_id || payload.destinatarioId).trim();
        }

        // 1. Intentar EF /resolucion (bypasea RLS via Service Role Key)
        const efRes = await this._callResolucion('SEND_CHAT', row);
        if (efRes?.success && efRes.data) {
            return efRes.data;
        }

        // 2. Intentar EF /chat-realtime
        try {
            const token = await this._getAccessToken();
            const resp = await fetch(`${ENV.FUNCTIONS_URL}/chat-realtime?action=send_message`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'apikey': ENV.SUPABASE_KEY
                },
                body: JSON.stringify(row)
            });
            if (resp.ok) {
                const json = await resp.json();
                if (json.success && json.data) return json.data;
            }
        } catch (_) { }

        // 3. Fallback SDK
        try {
            const client = this._getClient();
            if (!client) throw new Error('Cliente de Supabase no disponible.');

            const insertObj = { ...row };
            let { data, error } = await client
                .from('chat')
                .insert([insertObj])
                .select();

            // Si falla por columna desconocida en Supabase, reintentar sin los campos nuevos
            if (error && (error.code === '42703' || String(error.message || '').toLowerCase().includes('column'))) {
                console.warn('[sendChatMessage] Columnas adicionales no detectadas en BD, reintentando con payload básico');
                const safeObj = { ...insertObj };
                delete safeObj.tipo;
                delete safeObj.emisor_id;
                delete safeObj.destinatario_id;
                const retry = await client.from('chat').insert([safeObj]).select();
                if (retry.error) throw retry.error;
                return (retry.data && retry.data[0]) ? retry.data[0] : safeObj;
            }

            if (error) throw error;
            return (data && data[0]) ? data[0] : insertObj;
        } catch (err) {
            console.error('[SupabaseDataRepository.sendChatMessage]', err);
            throw new Error(err.message || 'Error al enviar mensaje de chat.');
        }
    }

    /**
     * Marca como leídos los mensajes del chat.
     * - Para chats directos (DMs): actualiza los mensajes donde el usuario actual es el destinatario.
     * - Para novedades: actualiza los mensajes del rol opuesto.
     */
    async markChatRead({ idNovedad, rol, destinatario_id = null }) {
        const trimmedId = String(idNovedad || '').trim();
        if (!trimmedId) return false;

        const destId = destinatario_id ? String(destinatario_id).trim() : null;
        const ahora = new Date().toISOString();

        console.log('[markChatRead] Iniciando:', { idNovedad: trimmedId, rol, destinatario_id: destId });

        // 1. Intentar primero via Edge Function /resolucion (usa Service Role Key y bypasea RLS)
        try {
            const efRes = await this._callResolucion('MARK_CHAT_READ', {
                idNovedad: trimmedId,
                rol,
                destinatario_id: destId
            });
            console.log('[markChatRead] Respuesta Edge Function:', efRes);
            if (efRes?.success) {
                return true;
            }
        } catch (efErr) {
            console.warn('[markChatRead] Error Edge Function:', efErr);
        }

        // 2. Fallback a cliente SDK directo (actualizar ÚNICAMENTE read_at)
        try {
            const client = this._getClient();
            if (!client) return false;

            // Intentar con eq exacto
            let query = client
                .from('chat')
                .update({ read_at: ahora })
                .eq('id_novedad', trimmedId)
                .is('read_at', null);

            const isDM = trimmedId.toUpperCase().startsWith('DM_');
            if (isDM) {
                if (destId) {
                    query = query.eq('destinatario_id', destId);
                }
            } else if (rol) {
                const targetRol = (rol === 'ADMIN') ? 'GUEST' : 'ADMIN';
                query = query.eq('rol', targetRol);
            }

            const { data, error } = await query.select('id_msg');
            console.log('[markChatRead] SDK eq result:', { data, error: error?.message });

            if (error) {
                console.warn('[markChatRead] Falló eq, reintentando con ilike:', error);
                // Reintentar con ilike (case-insensitive)
                let retryQuery = client
                    .from('chat')
                    .update({ read_at: ahora })
                    .ilike('id_novedad', trimmedId)
                    .is('read_at', null);

                if (isDM && destId) {
                    retryQuery = retryQuery.eq('destinatario_id', destId);
                }

                const retry = await retryQuery;
                console.log('[markChatRead] SDK ilike result:', { error: retry.error?.message });
                return !retry.error;
            }

            // Si eq no actualizó filas, reintentar con ilike
            if (!data || data.length === 0) {
                console.log('[markChatRead] eq no actualizó filas, reintentando con ilike');
                let retryQuery = client
                    .from('chat')
                    .update({ read_at: ahora })
                    .ilike('id_novedad', trimmedId)
                    .is('read_at', null);

                if (isDM && destId) {
                    retryQuery = retryQuery.eq('destinatario_id', destId);
                }

                const retry = await retryQuery;
                return !retry.error;
            }

            return true;
        } catch (err) {
            console.error('[markChatRead] Excepción SDK:', err);
            return false;
        }
    }

    /**
     * Eliminación suave de chat DM por usuario.
     * Si ambos usuarios eliminan → borrado físico en BD.
     * @param {{ idNovedad: string, userId: string }} params
     * @returns {Promise<{ action: string }>}
     */
    async deleteDMChat({ idNovedad, userId }) {
        const trimmedId = String(idNovedad || '').trim().toUpperCase();
        const trimmedUser = String(userId || '').trim();
        if (!trimmedId || !trimmedUser) throw new Error('Faltan parámetros para deleteDMChat.');

        const efRes = await this._callResolucion('DELETE_DM_CHAT', {
            idNovedad: trimmedId,
            userId: trimmedUser
        });

        if (efRes?.success) return efRes;
        throw new Error(efRes?.message || 'Error al eliminar el chat.');
    }

    /**
     * Archiva los mensajes de chat de una novedad finalizada.
     * Guarda el historial comprimido en novedades.chat y libera la tabla chat.
     * @param {Object} params
     * @param {string} params.idNovedad
     * @returns {Promise<{success: boolean, count?: number}>}
     */
    async archiveChat({ idNovedad }) {
        const cleanId = String(idNovedad || '').trim().toUpperCase();
        if (!cleanId) throw new Error('ID de novedad requerido para archivar chat');

        // 1. Intentar Edge Function (usa adminClient / Service Role Key, bypasea RLS)
        try {
            const res = await this._callResolucion('ARCHIVE_CHAT', { idNovedad: cleanId });
            if (res && res.success) {
                console.log('[archiveChat] Archivado via Edge Function:', res);
                return res;
            }
        } catch (efErr) {
            console.warn('[archiveChat] Falló Edge Function, intentando fallback SDK:', efErr);
        }

        // 2. Fallback SDK directo
        const client = this._getClient();
        if (!client) throw new Error('Cliente Supabase no disponible');

        try {
            // 2a. Leer todos los mensajes de la tabla chat
            const { data: chatData, error: readErr } = await client
                .from('chat')
                .select('*')
                .eq('id_novedad', cleanId)
                .order('created_at', { ascending: true });

            if (readErr) {
                console.error('[archiveChat] Error leyendo chat:', readErr);
                throw readErr;
            }

            if (!chatData || chatData.length === 0) {
                console.warn('[archiveChat] No se encontraron mensajes en tabla chat para:', cleanId);
                return { success: true, count: 0, chat: null };
            }

            // 2b. Copiar filas completas (todas las columnas tal cual)
            const archivedMsgs = chatData.map(m => ({ ...m }));

            const chatPayload = {
                archivado_el: new Date().toISOString(),
                total_mensajes: archivedMsgs.length,
                msgs: archivedMsgs
            };

            // 2c. Guardar en novedades.chat como JSONB nativo
            const { error: updErr } = await client
                .from('novedades')
                .update({ chat: chatPayload })
                .eq('id_novedad', cleanId);

            if (updErr) {
                console.error('[archiveChat] Error actualizando novedades.chat:', updErr);
                throw updErr;
            }

            // 2d. Eliminar de la tabla chat
            const { error: delErr } = await client
                .from('chat')
                .delete()
                .eq('id_novedad', cleanId);

            if (delErr) {
                console.warn('[archiveChat] Error eliminando de chat (puede ser RLS):', delErr);
            }

            console.log(`[archiveChat] Archivados ${archivedMsgs.length} mensajes para ${cleanId} via SDK`);
            return { success: true, count: archivedMsgs.length, chat: chatPayload };
        } catch (err) {
            console.error('[archiveChat] Error archivando chat:', err);
            throw err;
        }
    }

    // ── Edge Function /citas ──────────────────────────────────────

    async _callCitas(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/citas`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => String(resp.status));
            let detalle = text;
            try {
                const parsed = JSON.parse(text);
                detalle = parsed?.error || parsed?.message || text;
            } catch (_) { /* body no JSON */ }
            console.error('[citas] Error HTTP', resp.status, '→', text);
            throw new Error(String(detalle || `HTTP ${resp.status}`));
        }
        return resp.json();
    }

    /**
     * Crea una nueva cita de pedido.
     * @param {import('../../core/domain/Cita.js').Cita} cita
     * @returns {Promise<{ success: boolean, id: string, url_pedido: string, message: string }>}
     */
    async submitCita(cita) {
        // Enviar SOLO { base64, mimeType, fileName }. El objeto de los dropzones
        // trae además `url` con el mismo base64 (data URL), lo que duplicaba el
        // peso del request y disparaba errores 500 por tamaño en la EF.
        const soloBase64 = (img) => {
            if (!img || typeof img !== 'object' || !img.base64) return null;
            return {
                base64: img.base64,
                mimeType: img.mimeType || img.type || 'image/jpeg',
                fileName: img.fileName || img.name || 'foto.jpg'
            };
        };

        // Fecha ISO (yyyy-MM-dd) o null: una cadena vacía en una columna DATE
        // hace fallar el INSERT en la EF (HTTP 500).
        const fechaONull = (v) => {
            if (!v) return null;
            const s = String(v).trim();
            if (!s) return null;
            const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (m) return `${m[1]}-${m[2]}-${m[3]}`;
            const d = new Date(s);
            return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
        };

        return this._callCitas({
            action: 'crear',
            lote: cita.lote,
            op: cita.op,
            planta: cita.planta,
            referencia: cita.referencia,
            proceso: cita.proceso,
            genero: cita.genero,
            tejido: cita.tejido,
            descripcion: cita.descripcion,
            cantidad_total: cita.cantidadTotal,
            cuento: cita.cuento,
            productora: cita.productora,
            id_productora: cita.idProductora,
            nombre_productora: cita.nombreProductora,
            fecha_salida: fechaONull(cita.fechaSalida),
            fecha_entrega: fechaONull(cita.fechaEntrega),
            fecha_cita: fechaONull(cita.fechaCita),
            hora_cita: cita.horaCita,
            observaciones: cita.observaciones,
            foto_prenda: soloBase64(cita.fotoPrenda),
            foto_etiqueta: soloBase64(cita.fotoEtiqueta),
            imagen_composite: soloBase64(cita.imagenComposite),
            extensiones: cita.extensiones,
            auditor: cita.auditor,
            email: cita.email
        });
    }

    /**
     * Lista las citas del usuario actual.
     * @param {Object} [filters]
     * @returns {Promise<Array>}
     */
    async getCitas(filters = {}) {
        return this._callCitas({
            action: 'listar',
            estado: filters.estado || null,
            fecha: filters.fecha || null
        });
    }

    /**
     * Obtiene una cita por su ID (usado por pedido.html — sin auth requerida).
     * @param {string} id
     * @returns {Promise<Object>}
     */
    async getCitaById(id) {
        return this._callCitas({ action: 'get_por_id', id });
    }

    async proxyImagen(url) {
        return this._callCitas({ action: 'proxy_imagen', url });
    }

    // ── Inicio / Muro (Edge Function /inicio) ──────────────────
    async _callInicio(payload = {}) {
        const token = await this._getAccessToken();
        const resp = await fetch(`${ENV.FUNCTIONS_URL}/inicio`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'apikey': ENV.SUPABASE_KEY
            },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const text = await resp.text().catch(() => resp.status);
            throw new Error(`[inicio] HTTP ${resp.status}: ${text}`);
        }
        return resp.json();
    }

    async getPublicaciones({ limit = 20, offset = 0, canal = 'muro' } = {}) {
        const res = await this._callInicio({ accion: 'LISTAR_PUBLICACIONES', limit, offset, canal });
        if (!res?.success) throw new Error(res?.error || 'Error al listar publicaciones');
        return res.data || [];
    }

    async getNoticiasNoLeidas({ limit = 20 } = {}) {
        const res = await this._callInicio({ accion: 'LISTAR_NOTICIAS_NO_LEIDAS', limit });
        if (!res?.success) throw new Error(res?.error || 'Error al listar noticias no leídas');
        return res.data || [];
    }

    async marcarNoticiaLeida(ids = []) {
        const res = await this._callInicio({ accion: 'MARCAR_NOTICIAS_LEIDAS', ids });
        if (!res?.success) throw new Error(res?.error || 'Error al marcar noticia como leída');
        return res.data || { ids: [], leidas: 0 };
    }

    async crearPublicacion({ contenido = '', imagen = null, imagenUrl = '', visibilidad = 'publico', roles_destino = [] } = {}) {
        const res = await this._callInicio({
            accion: 'CREAR_PUBLICACION',
            contenido,
            imagen,
            imagen_url: imagenUrl,
            visibilidad,
            roles_destino
        });
        if (!res?.success) throw new Error(res?.error || 'Error al crear publicación');
        return res.data;
    }

    async subirImagenInicio(imagen) {
        const res = await this._callInicio({
            accion: 'SUBIR_IMAGEN',
            imagen
        });
        if (!res?.success) throw new Error(res?.error || 'Error al subir imagen');
        return res.data?.url;
    }

    async reaccionarPublicacion({ publicacion_id, tipo } = {}) {
        const res = await this._callInicio({ accion: 'REACCIONAR', publicacion_id, tipo });
        if (!res?.success) throw new Error(res?.error || 'Error al reaccionar');
        return res.data; // { mi_reaccion, eliminada }
    }

    async comentarPublicacion({ publicacion_id, contenido } = {}) {
        const res = await this._callInicio({ accion: 'COMENTAR', publicacion_id, contenido });
        if (!res?.success) throw new Error(res?.error || 'Error al comentar');
        return res.data;
    }

    async eliminarPublicacion(publicacion_id) {
        const res = await this._callInicio({ accion: 'ELIMINAR_PUBLICACION', publicacion_id });
        if (!res?.success) throw new Error(res?.error || 'Error al eliminar publicación');
        return res.data;
    }

    async eliminarComentario(comentario_id) {
        const res = await this._callInicio({ accion: 'ELIMINAR_COMENTARIO', comentario_id });
        if (!res?.success) throw new Error(res?.error || 'Error al eliminar comentario');
        return res.data;
    }

    async editarPublicacion({ publicacion_id, contenido, visibilidad, roles_destino } = {}) {
        const res = await this._callInicio({
            accion: 'EDITAR_PUBLICACION',
            publicacion_id,
            contenido,
            visibilidad,
            roles_destino
        });
        if (!res?.success) throw new Error(res?.error || 'Error al editar publicación');
        return res.data;
    }

    async getComentarios(publicacion_id, { limit = 100, offset = 0 } = {}) {
        const res = await this._callInicio({ accion: 'LISTAR_COMENTARIOS', publicacion_id, limit, offset });
        if (!res?.success) throw new Error(res?.error || 'Error al listar comentarios');
        return res.data || [];
    }

    async getReaccionesPublicacion(publicacion_id) {
        const res = await this._callInicio({ accion: 'LISTAR_REACCIONES', publicacion_id });
        if (!res?.success) throw new Error(res?.error || 'Error al listar reacciones');
        return res.data || [];
    }
}
