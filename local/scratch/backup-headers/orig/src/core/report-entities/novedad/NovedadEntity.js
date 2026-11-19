/**
 * Entidad de Dominio: NovedadEntity
 * Modela una Novedad / Solicitud de Área con su detalle específico, cobros y estado.
 * Mapeada desde los campos del sistema legacy (LOTE, REFERENCIA, AREA, COBRO, etc.)
 * Modelo de lectura / presentación (display model) — no es el DTO Novedad.js de formularios.
 */
export class NovedadEntity {
  constructor(data = {}) {
    // Identificación
    this.idNovedad          = data.idNovedad          || data.ID_NOVEDAD  || 'NOV-SIN-ID';
    this.estado             = (data.estado            || data.ESTADO      || 'PENDIENTE').toUpperCase();
    this.fecha              = data.fecha              || data.FECHA       || data.TIMESTAMP || new Date().toISOString();
    this.salida             = data.salida             || data.SALIDA      || null;

    // Producción
    this.op                 = data.op                 || data.LOTE        || data.ID   || 'N/A';
    this.referencia         = data.referencia         || data.REFERENCIA  || 'N/A';
    this.prenda             = data.prenda             || data.PRENDA      || 'N/A';
    this.genero             = data.genero             || data.GENERO      || 'N/A';
    this.tejido             = data.tejido             || data.TEJIDO      || null;
    this.linea              = data.linea              || data.CUENTO      || data.LINEA || null;
    this.proceso            = data.proceso            || data.PROCESO     || 'N/A';
    this.cantidad           = Number(data.cantidad    || data.CANTIDAD    || 0);

    // Novedad
    this.area               = data.area               || data.AREA        || 'N/A';
    this.tipoNovedad        = data.tipoNovedad        || data.TIPO_NOVEDAD || null;
    this.descripcion        = data.descripcion        || data.DESCRIPCION || '';
    this.comentarios        = data.comentarios        || data.COMENTARIOS || '';
    this.cantidadSolicitada = Number(data.cantidadSolicitada || data.CANTIDAD_SOLICITADA || 0);
    this.cobro              = data.cobro              || data.COBRO       || null;

    // Detalle específico (puede ser JSON string o objeto)
    const rawDetalle        = data.tipoDetalle        || data.TIPO_DETALLE || null;
    this.tipoDetalle        = rawDetalle
      ? (typeof rawDetalle === 'string' ? this._parseDetalle(rawDetalle) : rawDetalle)
      : null;

    // Planta / Taller
    let infoPlanta = data.planta;
    if (typeof infoPlanta === 'string') {
      infoPlanta = {
        nombre: infoPlanta,
        idPlanta: data.id_planta || data.idPlanta || data.ID_PLANTA || data.nit || data.NIT || '',
        telefono: data.telefono_planta || data.planta_telefono || data.telefono || data.TELEFONO || '',
        correo: data.correo_planta || data.planta_correo || data.correo || data.EMAIL || data.CORREO || ''
      };
    } else if (!infoPlanta || typeof infoPlanta !== 'object') {
      infoPlanta = {
        nombre: data.nombre_planta || data.PLANTA || (typeof data.planta === 'string' ? data.planta : '') || 'N/A',
        idPlanta: data.id_planta || data.idPlanta || data.ID_PLANTA || data.nit || data.NIT || '',
        telefono: data.telefono_planta || data.planta_telefono || data.telefono || data.TELEFONO || '',
        correo: data.correo_planta || data.planta_correo || data.correo || data.EMAIL || data.CORREO || ''
      };
    }

    // Consulta de respaldo en localStorage (printPlanta y cache_productoras_catalogo)
    let fallbackPlanta = null;
    let catPlanta = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = localStorage.getItem('printPlanta');
        if (stored) fallbackPlanta = JSON.parse(stored);
      } catch (_) {}

      try {
        const c1 = localStorage.getItem('cache_productoras_catalogo') || localStorage.getItem('busint_productoras_cache');
        if (c1) {
          const list = JSON.parse(c1);
          if (Array.isArray(list) && list.length > 0) {
            const searchName = String(infoPlanta.nombre || data.nombre_planta || data.planta || data.PLANTA || data.nombreProductora || '').trim().toUpperCase();
            const searchId = String(data.productora || data.id_productora || data.idPlanta || data.id_planta || '').trim();
            catPlanta = list.find(p => {
              const pId = String(p.id ?? p.id_productora ?? p.productora_id ?? p.codigo ?? p.nit ?? '').trim();
              if (searchId && pId && (pId === searchId || pId === String(data.productora))) return true;
              const pName = String(p.productora || p.nombre || p.nombre_completo || p.nombre_corto || '').trim().toUpperCase();
              return pName && searchName && (pName === searchName || pName.includes(searchName) || searchName.includes(pName));
            });
          }
        }
      } catch (_) {}
    }

    const resolvedNombre = (infoPlanta.nombre && infoPlanta.nombre !== 'N/A')
      ? infoPlanta.nombre
      : (infoPlanta.PLANTA 
         || data.nombre_planta 
         || data.PLANTA 
         || (typeof data.planta === 'string' ? data.planta : '') 
         || fallbackPlanta?.nombre 
         || fallbackPlanta?.PLANTA 
         || catPlanta?.productora 
         || catPlanta?.nombre 
         || 'N/A');

    const resolvedId = infoPlanta.idPlanta 
      || infoPlanta.id_planta 
      || infoPlanta.ID_PLANTA 
      || data.id_planta 
      || data.idPlanta 
      || data.nit 
      || data.NIT 
      || fallbackPlanta?.idPlanta 
      || fallbackPlanta?.ID_PLANTA 
      || fallbackPlanta?.nit 
      || catPlanta?.nit 
      || catPlanta?.NIT 
      || catPlanta?.cedula 
      || catPlanta?.identificacion 
      || '';

    const resolvedTelefono = infoPlanta.telefono 
      || infoPlanta.telefono_planta 
      || infoPlanta.TELEFONO 
      || data.telefono_planta 
      || data.planta_telefono 
      || data.telefono 
      || data.TELEFONO 
      || fallbackPlanta?.telefono 
      || fallbackPlanta?.TELEFONO 
      || catPlanta?.telefono 
      || catPlanta?.TELEFONO 
      || catPlanta?.tel 
      || catPlanta?.celular 
      || '';

    const resolvedCorreo = infoPlanta.correo 
      || infoPlanta.correo_planta 
      || infoPlanta.EMAIL 
      || infoPlanta.CORREO 
      || data.correo_planta 
      || data.planta_correo 
      || data.correo 
      || data.CORREO 
      || data.email 
      || fallbackPlanta?.correo 
      || fallbackPlanta?.EMAIL 
      || fallbackPlanta?.CORREO 
      || catPlanta?.correo 
      || catPlanta?.email 
      || catPlanta?.EMAIL 
      || catPlanta?.CORREO 
      || '';

    this.planta = {
      nombre:   resolvedNombre,
      idPlanta: resolvedId,
      telefono: resolvedTelefono,
      correo:   resolvedCorreo,
    };

    // Imagen / referencia para QR
    this.imagen = data.imagen || data.IMAGEN || this.idNovedad;
    this.qrDataUrl = data.qrDataUrl || null;

    // Evidencias fotográficas
    const rawImgs = data.imagenes || data.fotos || data.IMAGENES || data.FOTOS || (data.imagen ? [data.imagen] : []);
    this.imagenes = Array.isArray(rawImgs) 
      ? rawImgs.map(x => typeof x === 'string' ? x : (x?.url || x?.base64 || '')).filter(Boolean)
      : (typeof rawImgs === 'string' && rawImgs.startsWith('http') ? rawImgs.split(',').map(s => s.trim()) : []);
  }

  tieneImagenes() {
    return Array.isArray(this.imagenes) && this.imagenes.length > 0;
  }

  /** @private */
  _parseDetalle(str) {
    try { return JSON.parse(str); } catch { return null; }
  }

  /** Color semántico según estado */
  getEstadoColor() {
    if (this.estado === 'FINALIZADO')  return '#166534';
    if (this.estado === 'ELABORACION') return '#92400E';
    return '#991B1B'; // PENDIENTE
  }

  /** Fondo semántico según estado */
  getEstadoBg() {
    if (this.estado === 'FINALIZADO')  return '#F0FDF4';
    if (this.estado === 'ELABORACION') return '#FFFBEB';
    return '#FEF2F2';
  }

  /** Borde semántico según estado */
  getEstadoBorder() {
    if (this.estado === 'FINALIZADO')  return '#BBF7D0';
    if (this.estado === 'ELABORACION') return '#FDE68A';
    return '#FECACA';
  }

  /** Días hábiles transcurridos desde el registro hasta hoy */
  getDiasHabiles() {
    return _calcularDiasHabiles(this.fecha, new Date());
  }

  /** Días hábiles entre salida y fecha de ingreso */
  getDiasHabilesSalida() {
    if (!this.salida) return 0;
    return _calcularDiasHabiles(this.salida, this.fecha);
  }

  /** ¿Tiene items en el detalle específico? */
  tieneItemsDetalle() {
    return this.tipoDetalle?.items && Array.isArray(this.tipoDetalle.items) && this.tipoDetalle.items.length > 0;
  }

  /** ¿Es solicitud de lote completo? */
  esLoteCompleto() {
    return this.tipoDetalle?.tipo_solicitud === 'LOTE_COMPLETO';
  }

  /** ¿Es solicitud de unidades específicas? */
  esUnidadesEspecificas() {
    return this.tipoDetalle?.tipo_solicitud === 'UNIDADES' && this.tieneItemsDetalle();
  }

  /** ¿Tiene información de contacto de planta? */
  tienePlantaInfo() {
    return !!(this.planta.nombre !== 'N/A' || this.planta.telefono || this.planta.correo);
  }

  /** Formatea teléfono colombiano */
  getPlantaTelefonoFormateado() {
    const raw = this.planta.telefono;
    if (!raw) return '';
    const limpio = String(raw).replace(/\D/g, '');
    if (limpio.length === 10) return `+57 (${limpio.substring(0,3)}) ${limpio.substring(3,6)}-${limpio.substring(6)}`;
    if (limpio.length === 12 && limpio.startsWith('57')) {
      const n = limpio.substring(2);
      return `+57 (${n.substring(0,3)}) ${n.substring(3,6)}-${n.substring(6)}`;
    }
    return raw;
  }

  /** Formatea cédula/NIT con puntos */
  getPlantaIdFormateado() {
    const raw = this.planta.idPlanta;
    if (!raw) return '';
    return String(raw).replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
}

/**
 * Calcula días hábiles (lun–vie) entre dos fechas.
 * @param {string|Date} inicio
 * @param {string|Date} fin
 * @returns {number}
 */
function _calcularDiasHabiles(inicio, fin) {
  const parse = (d) => {
    if (!d) return null;
    if (d instanceof Date) return d;
    const s = String(d).replace('T', ' ').trim();
    const sep = s.includes('/') ? '/' : (s.includes('-') ? '-' : null);
    if (sep) {
      const [datePart] = s.split(/\s+/);
      const parts = datePart.split(sep);
      if (parts.length === 3) {
        let dia, mes, anio;
        if (parts[0].length === 4) { anio = +parts[0]; mes = +parts[1] - 1; dia = +parts[2]; }
        else if (parts[2].length === 4) { dia = +parts[0]; mes = +parts[1] - 1; anio = +parts[2]; }
        else { dia = +parts[0]; mes = +parts[1] - 1; anio = +(parts[2].length === 2 ? '20' + parts[2] : parts[2]); }
        const date = new Date(anio, mes, dia);
        if (!isNaN(date.getTime())) return date;
      }
    }
    const fallback = new Date(d);
    return isNaN(fallback.getTime()) ? null : fallback;
  };

  const d1 = parse(inicio);
  const d2 = parse(fin);
  if (!d1 || !d2) return 0;

  const start = new Date(d1);
  const end   = new Date(d2);
  if (start > end) return 0;

  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  let count = 0;
  const current = new Date(start);
  current.setDate(current.getDate() + 1);
  while (current <= end) {
    const day = current.getDay();
    if (day !== 0 && day !== 6) count++;
    current.setDate(current.getDate() + 1);
  }
  return count;
}
