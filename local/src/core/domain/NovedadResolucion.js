/**
 * NovedadResolucion.js
 * Entidad de dominio para representar y procesar una Novedad en el módulo de Resolución.
 */

export class NovedadResolucion {
    constructor(data = {}) {
        this.id = data.id || data.ID || data.id_novedad || data.ID_NOVEDAD || '';
        this.idNovedad = data.id_novedad || data.ID_NOVEDAD || data.id || '';
        this.lote = data.lote || data.LOTE || data.op || data.OP || '';
        this.op = data.op || data.OP || data.lote || data.LOTE || '';
        this.planta = data.planta || data.PLANTA || data.nombre_planta || '';
        this.area = (data.area || data.AREA || 'GENERAL').toUpperCase();
        this.tipoNovedad = data.tipo_novedad || data.TIPO_NOVEDAD || data.tipoNovedad || '';
        this.estado = (data.estado || data.ESTADO || 'PENDIENTE').toUpperCase();
        this.descripcion = data.descripcion || data.DESCRIPCION || data.observaciones || '';
        this.cantidad = Number(data.cantidad || data.CANTIDAD || 0);
        this.cantidadSolicitada = Number(data.cantidad_solicitada || data.CANTIDAD_SOLICITADA || data.cantidad || 0);
        this.auditor = data.auditor || data.AUDITOR || '';
        this.fecha = data.fecha || data.FECHA || data.created_at || '';
        this.salida = data.salida || data.SALIDA || data.fecha_salida || '';
        this.referencia = data.referencia || data.REFERENCIA || '';
        this.prenda = data.prenda || data.PRENDA || data.tipo_prenda || '';
        this.genero = data.genero || data.GENERO || '';
        this.tejido = data.tejido || data.TEJIDO || '';
        this.modulo = data.modulo || data.MODULO || data.cuento || '';
        this.productora = data.productora || data.PRODUCTORA || data.id_productora || 1;
        this.nombreProductora = data.nombre_productora || data.NOMBRE_PRODUCTORA || data.productoraNombre || '';
        this.imagen = data.imagen || data.IMAGEN || data.fotos || '';
        this.imagenes = Array.isArray(data.imagenes) ? data.imagenes : (typeof data.imagen === 'string' ? data.imagen.split(',').map(s => s.trim()).filter(Boolean) : []);
        
        this.cobro = data.cobro || data.COBRO || null;
        this.comentarios = data.comentarios || data.COMENTARIOS || '';
        this.historialEstados = data.historial_estados || data.HISTORIAL_ESTADOS || '';

        // Detalle dinámico
        this.tipoDetalle = this._parseTipoDetalle(data.tipo_detalle || data.TIPO_DETALLE || data.detalle);
    }

    _parseTipoDetalle(raw) {
        if (!raw) return null;
        if (typeof raw === 'object') return raw;
        try {
            return JSON.parse(raw);
        } catch (_) {
            return null;
        }
    }

    /**
     * Calcula los días hábiles entre la fecha de salida del lote y la fecha del reporte.
     * Sirve como indicador SLA del taller (máximo 2 días hábiles esperado).
     */
    getDiasHabilesSLA() {
        if (!this.salida || !this.fecha) return 0;
        try {
            const dSalida = new Date(this.salida);
            const dFecha = new Date(this.fecha);
            if (isNaN(dSalida.getTime()) || isNaN(dFecha.getTime())) return 0;
            
            let count = 0;
            let cur = new Date(dSalida);
            cur.setDate(cur.getDate() + 1);

            while (cur <= dFecha) {
                const day = cur.getDay();
                if (day !== 0 && day !== 6) { // 0 = Domingo, 6 = Sábado
                    count++;
                }
                cur.setDate(cur.getDate() + 1);
            }
            return count;
        } catch (_) {
            return 0;
        }
    }

    /**
     * Evalúa si faltan datos técnicos que existen en master
     */
    checkMissingMasterData(masterRecord) {
        if (!masterRecord) return null;
        const missing = {};
        if (!this.prenda && (masterRecord.prenda || masterRecord.descripcion)) {
            missing.prenda = masterRecord.prenda || masterRecord.descripcion;
        }
        if (!this.genero && masterRecord.genero) {
            missing.genero = masterRecord.genero;
        }
        if (!this.tejido && masterRecord.tejido) {
            missing.tejido = masterRecord.tejido;
        }
        if (!this.salida && (masterRecord.salida || masterRecord.fecha_salida)) {
            missing.salida = masterRecord.salida || masterRecord.fecha_salida;
        }
        return Object.keys(missing).length > 0 ? missing : null;
    }
}
