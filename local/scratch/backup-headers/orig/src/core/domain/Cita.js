/**
 * Modelo de Dominio: Cita
 * Write model para captura, validación y envío de citas de pedido.
 */
export class Cita {
    constructor(data = {}) {
        this.lote             = data.lote || '';
        this.op               = data.op || this.lote;
        this.planta           = data.planta || '';
        this.referencia       = data.referencia || '';
        this.proceso          = data.proceso || '';
        this.genero           = data.genero || '';
        this.tejido           = data.tejido || '';
        this.descripcion      = data.descripcion || data.tipoPrenda || data.prenda || '';
        this.cantidadTotal    = Number(data.cantidadTotal || data.cantidad || 0);
        this.cuento           = (data.cuento || data.CUENTO || data.modulo || data.MODULO || data.linea || '').toString().trim();
        this.productora       = data.productora || data.idProductora || '';
        this.idProductora     = data.idProductora || data.productora || '';
        this.nombreProductora = data.nombreProductora || '';
        this.fechaSalida      = data.fechaSalida || data.salida || '';
        this.fechaEntrega     = data.fechaEntrega || data.entrada || '';

        // Datos propios de la cita
        this.fechaCita        = data.fechaCita || '';   // ISO date yyyy-MM-dd
        this.horaCita         = data.horaCita || '';    // HH:mm
        this.observaciones    = data.observaciones || '';

        // Fotos (base64 o URL)
        this.fotoPrenda       = data.fotoPrenda || null;    // { base64, mimeType, fileName, url }
        this.fotoEtiqueta     = data.fotoEtiqueta || null;  // { base64, mimeType, fileName, url }

        // Imagen composite generada en canvas (base64 JPEG)
        this.imagenComposite  = data.imagenComposite || null;

        // Datos de la curva de extensiones (tallas×colores)
        this.extensiones      = data.extensiones || [];     // [{ talla, color, cantidad }]

        // Auditor
        this.auditor          = data.auditor || '';
        this.email            = data.email || '';
    }

    /**
     * Valida que los campos obligatorios estén presentes.
     * @throws {Error} Si falta algún campo requerido.
     */
    validate() {
        if (!this.op && !this.lote) {
            throw new Error('Debe seleccionar una OP / Lote válido.');
        }
        if (!this.planta) {
            throw new Error('La planta es requerida.');
        }
        if (!this.fechaCita) {
            throw new Error('Debe ingresar el día de la cita.');
        }
        if (!this.horaCita) {
            throw new Error('Debe ingresar la hora de la cita.');
        }
        if (!this.fotoPrenda) {
            throw new Error('Debe capturar la foto de la prenda.');
        }
        if (!this.fotoEtiqueta) {
            throw new Error('Debe capturar la foto de la etiqueta / precio.');
        }
    }
}
