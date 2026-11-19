import { Publicacion } from '../../domain/Publicacion.js';

/**
 * Caso de Uso: Editar el contenido y/o la audiencia de una publicación propia.
 */
export class EditarPublicacionUseCase {
    constructor(dataService) {
        this.dataService = dataService;
    }

    async execute({ publicacion_id, contenido, visibilidad, roles_destino } = {}) {
        if (!publicacion_id) throw new Error('Se requiere el id de la publicación.');

        const payload = { publicacion_id };

        if (contenido !== undefined) {
            const texto = String(contenido || '').trim();
            if (!texto) throw new Error('El contenido no puede estar vacío.');
            if (texto.length > 2000) throw new Error('El contenido no puede superar los 2000 caracteres.');
            payload.contenido = texto;
        }

        if (visibilidad !== undefined) {
            const audiencia = Publicacion.validarAudiencia({ visibilidad, roles_destino });
            if (!audiencia.valido) throw new Error(audiencia.errores.join(' '));
            payload.visibilidad = audiencia.visibilidad;
            payload.roles_destino = audiencia.roles_destino;
        }

        if (payload.contenido === undefined && payload.visibilidad === undefined) {
            throw new Error('No hay cambios para guardar.');
        }

        return this.dataService.editarPublicacion(payload);
    }
}
