/**
 * Entidad de Presentación: CitaEntity
 * Read/display model para la página pública de pedido y la imagen composite.
 * Normaliza los datos crudos que llegan desde la Edge Function o localStorage.
 */
export class CitaEntity {
    /**
     * @param {Object} data - Datos crudos de la cita
     */
    constructor(data = {}) {
        this.id              = data.id || data.id_cita || '';
        this.op              = data.op || data.lote || '';
        this.lote            = data.lote || data.op || '';
        this.planta          = data.planta || '';
        this.referencia      = data.referencia || '';
        this.proceso         = data.proceso || '';
        this.genero          = (data.genero || '').toUpperCase();
        this.tejido          = data.tejido || '';
        this.descripcion     = data.descripcion || data.tipoPrenda || data.prenda || '';
        this.cantidadTotal   = Number(data.cantidadTotal || data.cantidad || 0);
        this.nombreProductora = data.nombreProductora || data.productora || '';

        // Fecha y hora de la cita
        this.fechaCita       = data.fechaCita || data.fecha_cita || '';
        this.horaCita        = data.horaCita || data.hora_cita || '';

        // Fotos (URLs de Supabase Storage o data URIs si viene del cliente)
        this.fotoPrendaUrl   = data.fotoPrendaUrl || data.foto_prenda_url || data.fotoPrenda?.url || '';
        this.fotoEtiquetaUrl = data.fotoEtiquetaUrl || data.foto_etiqueta_url || data.fotoEtiqueta?.url || '';

        // Imagen composite
        this.imagenCompositeUrl = data.imagenCompositeUrl || data.imagen_composite_url || '';

        // Curva de extensiones
        this.extensiones     = this._parseExtensiones(data.extensiones || data.curva_extensiones);

        // Observaciones
        this.observaciones   = data.observaciones || '';

        // Auditor
        this.auditor         = data.auditor || '';

        // Estado del pedido
        this.estado          = data.estado || 'PENDIENTE';
        this.fechaCreacion   = data.fechaCreacion || data.fecha_creacion || data.created_at || '';

        // URL pública del pedido
        this.urlPedido       = data.urlPedido || data.url_pedido || '';
    }

    /**
     * Normaliza extensiones a array [{ talla, color, cantidad }]
     */
    _parseExtensiones(raw) {
        if (!raw) return [];
        try {
            const items = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!Array.isArray(items)) return [];
            return items.map(i => ({
                talla:    String(i.talla ?? i.TALLA ?? '').trim(),
                color:    String(i.color ?? i.COLOR ?? '').trim(),
                cantidad: Number(i.cantidad ?? i.CANTIDAD ?? 0)
            })).filter(i => i.talla && i.cantidad > 0);
        } catch (_) {
            return [];
        }
    }

    /**
     * Formatea la fecha y hora de la cita en texto legible.
     * @returns {string} Ej: "Lunes, 15 de noviembre de 2026 · 10:00 AM"
     */
    getFechaHoraFormateada() {
        if (!this.fechaCita) return '—';
        try {
            const [y, m, d] = this.fechaCita.split('-').map(Number);
            const fecha = new Date(y, m - 1, d);
            const fechaStr = fecha.toLocaleDateString('es-CO', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
            const horaStr = this._formatHora(this.horaCita);
            return horaStr ? `${fechaStr} · ${horaStr}` : fechaStr;
        } catch (_) {
            return this.fechaCita;
        }
    }

    /**
     * Convierte HH:mm a formato 12h con AM/PM.
     */
    _formatHora(hora) {
        if (!hora) return '';
        try {
            const [h, min] = hora.split(':').map(Number);
            const ampm = h >= 12 ? 'PM' : 'AM';
            const h12  = h % 12 || 12;
            return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
        } catch (_) {
            return hora;
        }
    }

    /**
     * Construye la matriz de la curva: { tallas[], filas[{ color, cantidades{} }] }
     * Compatible con CurvaProduccionEntity y el renderizador de WhatsApp.
     */
    getCurvaMatrix() {
        if (!this.extensiones.length) return { tallas: [], filas: [] };

        const tallasSet = new Set();
        this.extensiones.forEach(i => tallasSet.add(i.talla));
        const tallas = Array.from(tallasSet);

        const colorMap = new Map();
        this.extensiones.forEach(i => {
            const color = i.color || 'ÚNICO';
            if (!colorMap.has(color)) colorMap.set(color, { color, cantidades: {} });
            colorMap.get(color).cantidades[i.talla] =
                (colorMap.get(color).cantidades[i.talla] || 0) + i.cantidad;
        });

        return { tallas, filas: Array.from(colorMap.values()) };
    }

    /**
     * Total de unidades de la curva.
     */
    getTotalUnidades() {
        return this.extensiones.reduce((s, i) => s + i.cantidad, 0);
    }
}
