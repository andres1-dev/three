/**
 * Entidad de Dominio: LiquidacionRodamientoEntity
 * Documento imprimible de la Liquidación de Rodamiento de UNA productora.
 *
 * INDEPENDIENTE de la interfaz: recibe los datos ya calculados
 * (dias / lineas / totales / descuentos) y la cabecera (meta), y expone
 * accesores y formatos listos para el renderer de la plantilla.
 */
export class LiquidacionRodamientoEntity {
  constructor(data = {}) {
    const liq = data.liquidacion || {};
    const meta = data.meta || {};

    this.productora = meta.productora || liq.productora || '';
    this.auditora = meta.auditora || '';
    this.cc = meta.cc || '';
    this.periodo = meta.periodo || '';
    this.diasDescontados = Array.isArray(meta.diasDescontados)
      ? meta.diasDescontados
      : (Array.isArray(liq.descuentos) ? liq.descuentos : []);

    this.desde = liq.desde || meta.desde || '';
    this.hasta = liq.hasta || meta.hasta || '';
    this.dias = Array.isArray(liq.dias) ? liq.dias : [];
    this.lineas = liq.lineas || {};
    this.totales = liq.totales || { plantas: 0, visitas: 0, manuales: 0, valor: 0 };
    this.descuentos = liq.descuentos || { dias: 0, valor: 0 };

    this.fechaGeneracion = new Date().toLocaleString('es-CO', {
      day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  formatCedula(cc) {
    if (!cc) return '—';
    const num = String(cc).replace(/\D/g, '');
    if (!num) return String(cc);
    return Number(num).toLocaleString('es-CO');
  }

  getPeriodoTexto() {
    const formatFechaEsp = (iso) => {
      if (!iso) return '';
      const parts = String(iso).split('T')[0].split('-');
      if (parts.length < 3) return String(iso);
      const [y, m, d] = parts;
      const meses = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
      ];
      const mesNombre = meses[parseInt(m, 10) - 1] || m;
      return `${parseInt(d, 10)} de ${mesNombre} del ${y}`;
    };

    if (this.desde && this.hasta) {
      return `Desde el ${formatFechaEsp(this.desde)} al ${formatFechaEsp(this.hasta)}`;
    }
    return this.periodo || '—';
  }

  getDescuentosTexto() {
    if (!this.diasDescontados || !this.diasDescontados.length) {
      return 'Ninguno';
    }
    const formatFechaDesc = (iso) => {
      if (!iso) return '';
      const parts = String(iso).split('T')[0].split('-');
      if (parts.length < 3) return String(iso);
      const [y, m, d] = parts;
      const meses = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
      ];
      const mesNombre = meses[parseInt(m, 10) - 1] || m;
      const diaPad = String(parseInt(d, 10)).padStart(2, '0');
      return `${diaPad} de ${mesNombre} del ${y}`;
    };

    return this.diasDescontados.map(d => {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) {
        return formatFechaDesc(d);
      }
      return d;
    }).join(', ');
  }

  /** Etiquetas de las columnas de días: SOLO el número del día (1..31). */
  getDiasEtiqueta() {
    return this.dias.map(iso => {
      const d = new Date(String(iso).replace('T', ' ') + 'T00:00:00');
      return isNaN(d.getTime()) ? '' : String(d.getDate());
    });
  }

  /** Líneas del documento (en el orden en que quedaron agrupadas). */
  getLineas() {
    return Object.keys(this.lineas);
  }

  /** true si la línea cobra valor fijo por quincena (no prorratea). */
  isLineaEspecial(linea) {
    return ['HACEMOS MODA', 'FULL MODA', 'ANGELES'].includes(String(linea || '').toUpperCase().trim());
  }

  /** Plantas de una línea, en orden alfabético. */
  getPlantas(linea) {
    return Object.values(this.lineas?.[linea]?.plantas || {})
      .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  }

  getTotalLinea(linea) {
    return this.lineas?.[linea]?.totales || { visitas: 0, valor: 0 };
  }

  formatValor(valor) {
    const n = Number(valor) || 0;
    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency', currency: 'COP',
        minimumFractionDigits: 0, maximumFractionDigits: 0
      }).format(n);
    } catch (_) {
      return `$${Math.round(n)}`;
    }
  }
}
