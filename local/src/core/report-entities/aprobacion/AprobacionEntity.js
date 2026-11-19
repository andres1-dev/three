/**
 * Entidad de Dominio: AprobacionEntity
 * Normaliza los datos crudos de la tabla `aprobaciones` (Supabase) a propiedades
 * limpias para los componentes de presentación de la plantilla de impresión.
 *
 * IMPORTANTE: Esta entidad es EXCLUSIVA de la capa de presentación documental (impresión/PDF).
 * NO es la misma clase Aprobacion de src/core/domain/ (que valida el formulario de captura).
 */
export class AprobacionEntity {
  /**
   * @param {Object} data  Datos normalizados del repositorio
   */
  constructor(data = {}) {
    this.idAprobacion  = data.idAprobacion  || '';
    this.ccNit         = data.ccNit         || '';
    this.nombrePlanta  = data.nombrePlanta  || '';
    this.tipoVisita    = data.tipoVisita    || 'APROBACION';
    this.correoPlanta  = data.correoPlanta  || '';
    this.correoAuditor = data.correoAuditor || '';
    this.telefono      = data.telefono      || '';
    this.idProductora  = data.idProductora  || '';
    this.productora    = data.productora    || '';
    this.nitProductora = data.nitProductora || data.nit_productora || '';
    this.auditor       = data.auditor       || '';
    this.operarios     = data.operarios     || '';

    // Arreglos
    this.maquinaria = Array.isArray(data.maquinaria) ? data.maquinaria : [];
    this.fuerte     = Array.isArray(data.fuerte)     ? data.fuerte     : [];
    this.tejido     = Array.isArray(data.tejido)     ? data.tejido     : [];

    // Horarios
    this.horarios = data.horarios || null;

    // Ubicación
    this.direccion     = data.direccion     || '';
    this.departamento  = data.departamento  || '';
    this.ciudad        = data.ciudad        || '';
    this.comuna        = data.comuna        || '';
    this.barrio        = data.barrio        || '';
    this.localizacion  = data.localizacion  || '';

    // Estado y meta
    this.estado        = data.estado        || '';
    this.fechaHora     = data.fechaHora     || '';
    this.comentarios   = data.comentarios   || '';
    // Firma del AUDITOR (desde su perfil en perfiles.firma_svg via EF archivo)
    this.firmaSvg      = data.firmaSvg      || '';
    // Firma del REPRESENTANTE de la planta/taller (columna aprobaciones.firma_svg)
    this.firmaPlanta   = data.firmaPlanta   || '';
    this.auditorCedula = data.auditorCedula || '';
    this.soporte       = data.soporte       || '';
    this.fecha         = data.fecha         || '';
  }

  /** @returns {boolean} */
  isAprobado() {
    return (this.estado || '').toUpperCase().includes('APROBADO')
        && !(this.estado || '').toUpperCase().includes('RECHAZADO');
  }

  /** Formatea la fecha para mostrar en la plantilla */
  formatFecha() {
    const raw = this.fechaHora || this.fecha;
    if (!raw) return 'N/A';
    try {
      const d = new Date(raw);
      if (isNaN(d)) return String(raw);
      const pad = n => String(n).padStart(2, '0');
      let h = d.getHours();
      const ap = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(h)}:${pad(d.getMinutes())} ${ap}`;
    } catch (_) { return String(raw); }
  }

  /** Formatea el NIT/cédula con separadores de miles */
  formatCedula() {
    const num = String(this.ccNit || '').replace(/\D/g, '');
    if (!num) return '—';
    return num.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /** URLs de soporte (fotos) separadas por coma */
  getSoporteUrls() {
    if (!this.soporte) return [];
    return String(this.soporte).split(',').map(u => u.trim()).filter(Boolean);
  }

  /** Días de operación en texto */
  getDiasNombres() {
    const DIAS = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado', 7: 'Domingo' };
    const nums = this.horarios?.dias_numeros;
    if (!Array.isArray(nums)) return '—';
    return nums.map(d => DIAS[d]).filter(Boolean).join(', ') || '—';
  }

  /** Enlace a Google Maps con las coordenadas */
  getGoogleMapsUrl() {
    if (!this.localizacion) return '';
    const coords = String(this.localizacion).trim();
    if (!coords.includes(',')) return '';
    return `https://www.google.com/maps?q=${encodeURIComponent(coords)}`;
  }
}
