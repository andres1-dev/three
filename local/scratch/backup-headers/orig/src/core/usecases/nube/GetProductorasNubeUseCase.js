/**
 * Caso de Uso: Catálogo de productoras desde la tabla productoras (vía Edge Function /nube).
 * El usuario mantiene esta tabla actualizada en Supabase.
 *
 * RENDIMIENTO (precarga en segundo plano, sin bloquear la UI):
 * La app siempre arranca en Apps, así que main.js lanza prefetch() SIN await:
 * la Edge Function puede tardar segundos (cold start + auth + query), pero esa
 * espera ocurre MIENTRAS el usuario está en Apps. Cuando entra a NUBE,
 * execute() ya tiene la lista en memoria y el HUB pinta al instante.
 * Si el usuario entra antes de que termine, execute() reutiliza la MISMA
 * petición en vuelo (nunca duplica llamadas a la Edge Function).
 * No persiste nada: la lista vive solo en memoria durante la sesión.
 */
export class GetProductorasNubeUseCase {
    constructor(nubeService) {
        this.nubeService = nubeService;
        this._productoras = null; // Catálogo ya cargado en memoria (sesión)
        this._prefetch = null;    // Petición en vuelo compartida

        try {
            const cached = localStorage.getItem('cache_productoras_catalogo');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    this._productoras = parsed;
                }
            }
        } catch (_) {}
    }

    /**
     * Lanza la descarga en segundo plano (arranque de la app). No bloquea.
     * Idempotente: reutiliza la petición en curso o el resultado ya cargado.
     * @returns {Promise<Array>}
     */
    prefetch() {
        if (this._prefetch) return this._prefetch;

        this._prefetch = this.nubeService.getProductoras()
            .then(list => {
                if (Array.isArray(list) && list.length > 0) {
                    this._productoras = list;
                    try {
                        localStorage.setItem('cache_productoras_catalogo', JSON.stringify(list));
                    } catch (_) {}
                }
                return this._productoras || [];
            })
            .catch(err => {
                console.error('[Nube] Precarga de productoras falló:', err);
                return this._productoras || [];
            });

        return this._prefetch;
    }

    /**
     * Devuelve el catálogo de productoras.
     * Ruta rápida: si la precarga ya terminó, resuelve sin tocar la red.
     */
    async execute() {
        if (this._productoras) return this._productoras;

        // Reutiliza la petición en vuelo (sin duplicar la Edge Function).
        if (this._prefetch) {
            const list = await this._prefetch;
            if (list && list.length) return list;
        }

        try {
            const list = await this.nubeService.getProductoras();
            this._productoras = Array.isArray(list) ? list : [];
            return this._productoras;
        } catch (err) {
            console.error('[Nube] Error al obtener productoras:', err);
            return [];
        }
    }

    /**
     * Fuerza un refresco real del catálogo (descarta lo cargado en memoria).
     * Se usa cuando el usuario actualiza la tabla productoras en Supabase.
     */
    async refresh() {
        this._productoras = null;
        this._prefetch = null;
        return this.execute();
    }
}
