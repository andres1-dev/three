import { IReportRepository } from '/src/core/report-entities/ports/IReportRepository.js';
import { NovedadEntity }      from '/src/core/report-entities/novedad/NovedadEntity.js';

function parseJson(raw) {
  if (!raw) return null;
  if (typeof raw !== 'string') return raw;
  try {
    const v = JSON.parse(raw);
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch (_) {
    return null;
  }
}

/**
 * Adaptador de Infraestructura: LocalStorageNovedadRepository
 * Lee los datos de la novedad desde `localStorage['printNovedad']` o query param `id`
 * y los normaliza en una instancia de `NovedadEntity` para la plantilla de impresión.
 */
export class LocalStorageNovedadRepository extends IReportRepository {
  constructor(storageKey = 'printNovedad') {
    super();
    this.storageKey = storageKey;
  }

  async getReportById(id = null) {
    let raw = null;

    try {
      const stored = (typeof __REPORTE_INLINE__ !== 'undefined' && __REPORTE_INLINE__ ? (typeof __REPORTE_INLINE__ === 'string' ? __REPORTE_INLINE__ : JSON.stringify(__REPORTE_INLINE__)) : null)
        || localStorage.getItem(this.storageKey)
        || localStorage.getItem('printReporteNovedad')
        || sessionStorage.getItem(this.storageKey);
      if (stored) raw = typeof stored === 'string' ? JSON.parse(stored) : stored;
    } catch (e) {
      console.warn('[LocalStorageNovedadRepository] Error leyendo localStorage/sessionStorage:', e);
    }

    if (!raw) {
      return this._getMockEntity(id);
    }

    // Normalizar detalle según tipo
    let tipoDetalle = raw.tipoDetalle || raw.tipo_detalle || raw.TIPO_DETALLE || null;
    if (typeof tipoDetalle === 'string') {
      tipoDetalle = parseJson(tipoDetalle);
    }

    // Si viene en formato insumos / telas / cortes / codigos
    if (!tipoDetalle || typeof tipoDetalle !== 'object') {
      const items = raw.insumos || raw.telas || raw.cortes || raw.codigos || raw.items || null;
      if (Array.isArray(items)) {
        tipoDetalle = {
          tipo_solicitud: 'UNIDADES',
          items: items.map(it => ({
            talla: it.talla || it.TALLA || it.codigo || '',
            color: it.color || it.COLOR || it.descripcion || '',
            cantidad: Number(it.cantidad || it.CANTIDAD || 1),
            tipo: it.tipo || it.TIPO || ''
          }))
        };
      }
    }

    // Normalizar datos de planta (apoyado con printPlanta si existe)
    let plantaData = null;
    try {
      const pStored = localStorage.getItem('printPlanta');
      if (pStored) plantaData = JSON.parse(pStored);
    } catch (_) {}

    let plantaObj = raw.planta;
    if (typeof plantaObj === 'string') {
      plantaObj = {
        nombre: plantaObj,
        idPlanta: raw.id_planta || raw.idPlanta || plantaData?.ID_PLANTA || plantaData?.nit || '',
        telefono: raw.telefono_planta || raw.planta_telefono || raw.telefono || plantaData?.TELEFONO || plantaData?.telefono || '',
        correo: raw.correo_planta || raw.planta_correo || raw.correo || plantaData?.EMAIL || plantaData?.CORREO || plantaData?.correo || ''
      };
    } else if (!plantaObj || typeof plantaObj !== 'object') {
      plantaObj = {
        nombre: raw.nombre_planta || raw.PLANTA || raw.planta || plantaData?.PLANTA || plantaData?.nombre || 'Taller Principal',
        idPlanta: raw.id_planta || raw.idPlanta || plantaData?.ID_PLANTA || plantaData?.nit || '',
        telefono: raw.telefono_planta || raw.planta_telefono || raw.telefono || plantaData?.TELEFONO || plantaData?.telefono || '',
        correo: raw.correo_planta || raw.planta_correo || raw.correo || plantaData?.EMAIL || plantaData?.CORREO || plantaData?.correo || ''
      };
    } else {
      plantaObj = {
        nombre: plantaObj.nombre || raw.nombre_planta || raw.PLANTA || raw.planta || plantaData?.PLANTA || 'Taller Principal',
        idPlanta: plantaObj.idPlanta || plantaObj.id_planta || raw.id_planta || raw.idPlanta || plantaData?.ID_PLANTA || '',
        telefono: plantaObj.telefono || plantaObj.telefono_planta || raw.telefono || plantaData?.TELEFONO || '',
        correo: plantaObj.correo || plantaObj.correo_planta || raw.correo || plantaData?.EMAIL || plantaData?.CORREO || ''
      };
    }

    // Normalizar imágenes y evidencias
    let listaImagenes = [];
    if (Array.isArray(raw.imagenes) && raw.imagenes.length) {
      listaImagenes = raw.imagenes;
    } else if (Array.isArray(raw.fotos) && raw.fotos.length) {
      listaImagenes = raw.fotos;
    } else if (typeof raw.imagen === 'string' && raw.imagen.startsWith('http')) {
      listaImagenes = raw.imagen.split(',').map(s => s.trim());
    } else if (typeof raw.fotos === 'string' && raw.fotos.startsWith('http')) {
      listaImagenes = raw.fotos.split(',').map(s => s.trim());
    }

    let imagenPrincipal = raw.imagen || raw.imagen_url || raw.IMAGEN || '';
    if (!imagenPrincipal && listaImagenes.length > 0) {
      imagenPrincipal = typeof listaImagenes[0] === 'string' ? listaImagenes[0] : (listaImagenes[0]?.url || '');
    }

    return new NovedadEntity({
      idNovedad:          raw.idNovedad || raw.id_novedad || raw.ID_NOVEDAD || id || 'NOV-SIN-ID',
      estado:             raw.estado || raw.ESTADO || 'PENDIENTE',
      fecha:              raw.fecha || raw.FECHA || raw.created_at || raw.timestamp || new Date().toISOString(),
      salida:             raw.salida || raw.SALIDA || raw.fecha_salida || null,

      op:                 raw.op || raw.OP || raw.lote || raw.LOTE || raw.id || 'N/A',
      referencia:         raw.referencia || raw.REFERENCIA || raw.ref || 'N/A',
      prenda:             raw.prenda || raw.PRENDA || raw.tipoPrenda || raw.tipo_prenda || raw.descripcion || 'N/A',
      genero:             raw.genero || raw.GENERO || 'N/A',
      tejido:             raw.tejido || raw.TEJIDO || null,
      linea:              raw.linea || raw.LINEA || raw.cuento || raw.CUENTO || raw.modulo || null,
      proceso:            raw.proceso || raw.PROCESO || 'CONFECCIÓN',
      cantidad:           Number(raw.cantidad || raw.CANTIDAD || raw.cantidadTotal || 0),

      area:               raw.area || raw.AREA || 'GENERAL',
      tipoNovedad:        raw.tipoNovedad || raw.tipo_novedad || raw.TIPO_NOVEDAD || raw.motivo || '',
      descripcion:        raw.descripcion || raw.DESCRIPCION || '',
      comentarios:        raw.comentarios || raw.COMENTARIOS || raw.respuesta || '',
      cantidadSolicitada: Number(raw.cantidadSolicitada || raw.cantidad_solicitada || raw.cantidad_afectada || raw.cantidad || 0),
      cobro:              raw.cobro || raw.COBRO || null,

      tipoDetalle,
      planta:             plantaObj,
      imagen:             imagenPrincipal || (raw.idNovedad || raw.id_novedad || id),
      imagenes:           listaImagenes
    });
  }

  _getMockEntity(id) {
    return new NovedadEntity({
      idNovedad:          id || 'NOV-2026-0394',
      estado:             'PENDIENTE',
      fecha:              new Date().toISOString(),
      salida:             null,
      op:                 '222',
      referencia:         'REF-9024-DENIM',
      prenda:             'PANTALÓN JEAN',
      genero:             'CABALLERO',
      tejido:             'DENIM 12 OZ',
      linea:              'DENIM MASCULINO',
      proceso:            'CONFECCIÓN',
      cantidad:           350,
      area:               'CÓDIGOS',
      tipoNovedad:        'CAMBIO DE TALLA',
      descripcion:        'Se detecta diferencia de talla en unidades del lote 222. Cliente solicita ajuste de marquillas y re-etiquetado de las unidades afectadas antes del despacho.',
      comentarios:        'Coordinar con el área de terminación para el proceso de re-etiquetado.',
      cantidadSolicitada: 7,
      cobro:              'TALLER',
      tipoDetalle: {
        tipo_solicitud: 'UNIDADES',
        items: [
          { talla: '32', color: 'AZUL OSCURO (INDIGO)', cantidad: 2 },
          { talla: '34', color: 'AZUL MEDIO (STONE)',   cantidad: 2 },
          { talla: '30', color: 'AZUL OSCURO (INDIGO)', cantidad: 1 },
          { talla: '32', color: 'NEGRO CARBÓN',          cantidad: 2 },
        ]
      },
      planta: {
        nombre:   'EL TEMPLO DE LA MODA S.A.S.',
        idPlanta: '900456789',
        telefono: '3168007979',
        correo:   'soporte@grupotdm.com',
      },
      imagen: id || 'NOV-2026-0394',
    });
  }
}
