import { Roles } from './constants/Roles.js';

/**
 * Entidad de Dominio: Publicación del muro (write model)
 * Validación de captura y reglas de publicación.
 */
export class Publicacion {
    static MAX_CONTENIDO = 2000;

    /** Visibilidades posibles (audiencia por rol, sin planta/productora). */
    static VISIBILIDADES = Object.freeze(['publico', 'dirigido', 'privado']);

    /** Roles válidos como destinatarios de una noticia dirigida. */
    static ROLES_DESTINO = Object.freeze([
        Roles.ADMIN, Roles.MODERATOR, 'MODERADOR',
        Roles.USER_P, Roles.USER_C, Roles.USER_I,
        Roles.GUEST, Roles.PENDIENTE
    ]);

    /** Roles autorizados para PUBLICAR en el muro. */
    static puedePublicar(rol) {
        const r = String(rol || '').toUpperCase();
        return r === Roles.ADMIN || r === Roles.MODERATOR || r === 'MODERADOR';
    }

    /** Normaliza la visibilidad a un valor válido. */
    static normalizarVisibilidad(valor) {
        const v = String(valor || 'publico').toLowerCase().trim();
        return Publicacion.VISIBILIDADES.includes(v) ? v : 'publico';
    }

    /** Normaliza y deduplica los roles destinatarios. */
    static normalizarRolesDestino(roles) {
        if (!Array.isArray(roles)) return [];
        const validos = roles
            .map(r => String(r || '').toUpperCase().trim())
            .filter(r => Publicacion.ROLES_DESTINO.includes(r));
        return [...new Set(validos)];
    }

    /**
     * Valida la audiencia de una publicación.
     * @returns {{ valido: boolean, errores: string[], visibilidad: string, roles_destino: string[] }}
     */
    static validarAudiencia({ visibilidad = 'publico', roles_destino = [] } = {}) {
        const errores = [];
        const vis = Publicacion.normalizarVisibilidad(visibilidad);
        const roles = vis === 'dirigido' ? Publicacion.normalizarRolesDestino(roles_destino) : [];
        if (vis === 'dirigido' && roles.length === 0) {
            errores.push('Selecciona al menos un rol destinatario para la noticia dirigida.');
        }
        return { valido: errores.length === 0, errores, visibilidad: vis, roles_destino: roles };
    }

    /** Tipos de reacción válidos (estilo red social). */
    static TIPOS_REACCION = Object.freeze(['like', 'love', 'haha', 'wow', 'sad', 'angry']);

    /**
     * Valida el contenido de una publicación antes de enviarla.
     * @returns {{ valido: boolean, errores: string[] }}
     */
    static validar({ contenido = '', imagen = null, imagenUrl = '' } = {}) {
        const errores = [];
        const texto = String(contenido || '').trim();
        const tieneImagen = Boolean(imagenUrl || imagen);
        if (!texto && !tieneImagen) {
            errores.push('La publicación debe tener texto o una imagen.');
        }
        if (texto.length > Publicacion.MAX_CONTENIDO) {
            errores.push(`El contenido no puede superar ${Publicacion.MAX_CONTENIDO} caracteres.`);
        }
        return { valido: errores.length === 0, errores };
    }
}
