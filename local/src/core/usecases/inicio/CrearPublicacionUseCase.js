import { Publicacion } from '../../domain/Publicacion.js';

/**
 * Caso de Uso: Crear una publicación en el muro.
 * - Valida permisos del rol (solo ADMIN/MODERATOR pueden publicar).
 * - Codifica y comprime imagen (si aplica) para enviarla en base64 a la Edge Function.
 * - La Edge Function sube la imagen a Cloudflare R2 y obtiene la URL pública de forma atómica.
 */
export class CrearPublicacionUseCase {
    constructor(dataService, storageService = null) {
        this.dataService = dataService;
        this.storageService = storageService;
    }

    /**
     * @param {Object} param
     * @param {string} param.rol         Rol del usuario actual.
     * @param {string} [param.contenido] Texto de la publicación.
     * @param {File|Object|string} [param.imagen] Archivo de imagen o payload base64.
     * @param {string} [param.visibilidad] 'publico' | 'dirigido' | 'privado'.
     * @param {string[]} [param.roles_destino] Roles destinatarios si es dirigido.
     * @returns {Promise<Object>} publicación creada.
     */
    async execute({ rol, contenido = '', imagen = null, visibilidad = 'publico', roles_destino = [] } = {}) {
        if (!Publicacion.puedePublicar(rol)) {
            throw new Error('Solo los administradores y moderadores pueden publicar.');
        }

        const audiencia = Publicacion.validarAudiencia({ visibilidad, roles_destino });
        if (!audiencia.valido) throw new Error(audiencia.errores.join(' '));

        let imagenPayload = null;
        let imagenUrl = '';

        if (imagen && imagen instanceof File) {
            imagenPayload = await this._fileToBase64(imagen);
        } else if (imagen && typeof imagen === 'object' && imagen.base64) {
            imagenPayload = imagen;
        } else if (typeof imagen === 'string') {
            if (imagen.startsWith('http://') || imagen.startsWith('https://')) {
                imagenUrl = imagen;
            } else {
                imagenPayload = {
                    base64: imagen,
                    mimeType: 'image/jpeg',
                    fileName: `inicio_${Date.now()}.jpg`
                };
            }
        }

        const { valido, errores } = Publicacion.validar({
            contenido,
            imagen: imagenPayload,
            imagenUrl
        });
        if (!valido) throw new Error(errores.join(' '));

        return this.dataService.crearPublicacion({
            contenido,
            imagen: imagenPayload,
            imagenUrl,
            visibilidad: audiencia.visibilidad,
            roles_destino: audiencia.roles_destino
        });
    }

    /**
     * Comprime y convierte un archivo de imagen a base64 (máx 1200px de ancho).
     * @param {File} file
     * @returns {Promise<{ base64: string, mimeType: string, fileName: string }>}
     */
    _fileToBase64(file) {
        return new Promise((resolve, reject) => {
            if (!file.type?.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = () => resolve({
                    base64: (reader.result || '').split(',')[1] || '',
                    mimeType: file.type || 'image/jpeg',
                    fileName: file.name || 'foto.jpg'
                });
                reader.onerror = reject;
                reader.readAsDataURL(file);
                return;
            }

            const img = new Image();
            const previewUrl = URL.createObjectURL(file);
            img.onload = () => {
                try {
                    URL.revokeObjectURL(previewUrl);
                    const MAX_W = 1200;
                    let w = img.width;
                    let h = img.height;
                    if (w > MAX_W) {
                        h = Math.round((h * MAX_W) / w);
                        w = MAX_W;
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);

                    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                    const base64 = dataUrl.split(',')[1] || '';

                    resolve({
                        base64,
                        mimeType: 'image/jpeg',
                        fileName: (file.name || 'foto.jpg').replace(/\.[^.]+$/, '.jpg')
                    });
                } catch (e) {
                    reject(e);
                }
            };
            img.onerror = () => {
                URL.revokeObjectURL(previewUrl);
                const reader = new FileReader();
                reader.onload = () => resolve({
                    base64: (reader.result || '').split(',')[1] || '',
                    mimeType: file.type || 'image/jpeg',
                    fileName: file.name || 'foto.jpg'
                });
                reader.onerror = reject;
                reader.readAsDataURL(file);
            };
            img.src = previewUrl;
        });
    }
}
