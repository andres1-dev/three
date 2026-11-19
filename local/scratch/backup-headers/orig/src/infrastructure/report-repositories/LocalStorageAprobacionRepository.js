import { IReportRepository } from '/src/core/report-entities/ports/IReportRepository.js';
import { AprobacionEntity } from '/src/core/report-entities/aprobacion/AprobacionEntity.js';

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
 * Adaptador de Infraestructura: LocalStorageAprobacionRepository
 * Lee los datos de la aprobación desde `localStorage['printAprobacion']`
 * y los normaliza en una instancia de `AprobacionEntity`.
 */
export class LocalStorageAprobacionRepository extends IReportRepository {
  constructor(storageKey = 'printAprobacion') {
    super();
    this.storageKey = storageKey;
  }

  async getReportById(id = null) {
    let raw = null;

    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) raw = JSON.parse(stored);
    } catch (e) {
      console.warn('[LocalStorageAprobacionRepository] Error leyendo localStorage:', e);
    }

    if (!raw) return this._getMockEntity(id);

    let maquinaria = raw.maquinaria;
    if (typeof maquinaria === 'string') {
      const parsed = parseJson(maquinaria);
      maquinaria = Array.isArray(parsed) ? parsed : (parsed?.items || []);
    } else if (maquinaria && Array.isArray(maquinaria.items)) {
      maquinaria = maquinaria.items;
    }

    let horarios = raw.horarios;
    if (typeof horarios === 'string') horarios = parseJson(horarios);

    let fuerte = raw.fuerte;
    if (typeof fuerte === 'string') {
      const p = parseJson(fuerte);
      fuerte = Array.isArray(p) ? p : [fuerte];
    }

    let tejido = raw.tejido;
    if (typeof tejido === 'string') {
      const p = parseJson(tejido);
      tejido = Array.isArray(p) ? p : [tejido];
    }

    return new AprobacionEntity({
      idAprobacion: raw.id_aprobacion || raw.idAprobacion || raw.id || id || 'APR-2026-0001',
      ccNit: raw.cc_nit || raw.ccNit || raw.id_planta_anexo || raw.idPlantaAnexo || '',
      nombrePlanta: raw.nombre_planta || raw.nombrePlanta || raw.planta_anexo || raw.planta || '',
      tipoVisita: raw.tipo_visita || raw.tipoVisita || 'APROBACION',
      correoPlanta: raw.correo_planta || raw.correoPlanta || raw.correo || '',
      correoAuditor: raw.correo_auditor || raw.correoAuditor || raw.email_usuario || '',
      telefono: raw.telefono || '',
      idProductora: raw.id_productora || raw.idProductora || '',
      productora: this._resolverNombreCompletoProductora(raw),
      nitProductora: this._resolverNitProductora(raw),
      auditor: raw.auditor_nombre || raw.auditor || '',
      operarios: raw.operarios || '',
      maquinaria: Array.isArray(maquinaria) ? maquinaria : [],
      fuerte: Array.isArray(fuerte) ? fuerte : [],
      tejido: Array.isArray(tejido) ? tejido : [],
      horarios,
      direccion: raw.direccion || '',
      departamento: raw.departamento || '',
      ciudad: raw.ciudad || '',
      comuna: raw.comuna || '',
      barrio: raw.barrio || '',
      localizacion: raw.localizacion || '',
      estado: (raw.estado || '').toUpperCase(),
      fechaHora: raw.fecha_hora || raw.fechaHora || raw.fecha || raw.created_at || '',
      comentarios: raw.comentarios || raw.observaciones || '',
      firmaSvg: raw.auditor_firma || raw.auditor_firma_svg || '',
      firmaPlanta: raw.firma_svg || raw.firmaSvg || raw.FIRMA_SVG || '',
      auditorCedula: raw.auditor_cedula || '',
      soporte: raw.soporte || (Array.isArray(raw.fotos) ? raw.fotos.map(f => f.url || f.base64 || f).join(',') : ''),
      fecha: raw.fecha || raw.fecha_hora || raw.fechaHora || ''
    });
  }

  _calcularDVNit(nit) {
    nit = String(nit).replace(/[.\-\s]/g, '');
    if (!/^\d+$/.test(nit)) return '';
    const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 61, 67];
    const digitos = nit.split('').reverse().map(Number);
    let suma = 0;
    for (let i = 0; i < digitos.length; i++) suma += digitos[i] * pesos[i];
    const residuo = suma % 11;
    return String(residuo < 2 ? residuo : 11 - residuo);
  }

  _formatearNIT(nit) {
    if (!nit) return '';
    try {
      let base = String(nit).trim();
      if (base.includes('-')) base = base.split('-')[0];
      const nitLimpio = base.replace(/[.\-\s]/g, '');
      if (!nitLimpio || !/^\d+$/.test(nitLimpio)) return String(nit);
      const dv = this._calcularDVNit(nitLimpio);
      const conPuntos = nitLimpio.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return dv ? `${conPuntos}-${dv}` : conPuntos;
    } catch (_) { return String(nit); }
  }

  _resolverNitProductora(raw) {
    let rawNit = raw?.nit_productora || raw?.nitProductora || raw?.productora_nit || raw?.nit;
    if (rawNit && String(rawNit).trim() && String(rawNit).trim() !== '—' && String(rawNit).trim() !== 'null') {
      return this._formatearNIT(String(rawNit).trim());
    }

    let idProd = String(raw?.id_productora || raw?.idProductora || '').trim();
    const rawProd = String(raw?.productora || raw?.PRODUCTORA || '').trim();
    if (!idProd && rawProd) {
      const m = rawProd.match(/^\s*(\d+)\s*[-—–]/);
      if (m) idProd = m[1];
    }

    try {
      const c1 = localStorage.getItem('cache_productoras_catalogo');
      const c2 = localStorage.getItem('busint_productoras_cache');
      const cache = (c1 ? JSON.parse(c1) : null) || (c2 ? JSON.parse(c2) : null) || [];
      if (Array.isArray(cache) && cache.length) {
        const cleanName = rawProd.replace(/^\d+\s*[-—–]\s*/, '').trim().toUpperCase();
        const found = cache.find(p =>
          (idProd && String(p.id_productora ?? p.id) === idProd) ||
          (cleanName && (
            (p.productora && String(p.productora).toUpperCase() === cleanName) ||
            (p.nombre_corto && String(p.nombre_corto).toUpperCase() === cleanName)
          ))
        );
        if (found && (found.nit || found.NIT)) return this._formatearNIT(String(found.nit || found.NIT).trim());
      }
    } catch (_) { }

    const CATALOGO = {
      '1': '900284712', '2': '900415829', '3': '900327654', '4': '830089444',
      'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.': '900284712',
      'TEXTILES Y CREACIONES LOS ANGELES S.A.S.': '900415829',
      'HACEMOS MODA S.A.S.': '900327654',
      'INVERSIONES URBANA S.A.S.': '900512348',
      'EL TEMPLO DE LA MODA S.A.S.': '830089444',
      'GRUPO TDM': '830089444'
    };

    if (idProd && CATALOGO[idProd]) return this._formatearNIT(CATALOGO[idProd]);
    const clean = rawProd.replace(/^\d+\s*[-—–]\s*/, '').trim().toUpperCase();
    if (clean && CATALOGO[clean]) return this._formatearNIT(CATALOGO[clean]);
    return '';
  }

  _resolverNombreCompletoProductora(raw) {
    const rawProd = (raw.productora || raw.PRODUCTORA || '').trim();
    const idProd = String(raw.id_productora || raw.idProductora || '').trim();

    const DEFAULT_CATALOG = [
      { id_productora: 1, productora: 'TEXTILES Y CREACIONES EL UNIVERSO S.A.S.', nombre_corto: 'EL UNIVERSO' },
      { id_productora: 2, productora: 'TEXTILES Y CREACIONES LOS ANGELES S.A.S.', nombre_corto: 'LOS ANGELES' },
      { id_productora: 3, productora: 'HACEMOS MODA S.A.S.', nombre_corto: 'HACEMOS MODA' },
      { id_productora: 4, productora: 'INVERSIONES URBANA S.A.S.', nombre_corto: 'URBANA' }
    ];

    let cache = [];
    try {
      const c1 = localStorage.getItem('cache_productoras_catalogo');
      if (c1) cache = JSON.parse(c1);
      if (!cache?.length) {
        const c2 = localStorage.getItem('busint_productoras_cache');
        if (c2) cache = JSON.parse(c2);
      }
    } catch (_) { }

    const catalog = (Array.isArray(cache) && cache.length > 0) ? cache : DEFAULT_CATALOG;
    const cleanName = rawProd.replace(/^\d+\s*[-—–]\s*/, '').trim().toUpperCase();

    const found = catalog.find(p => {
      const pid = String(p.id_productora ?? p.id ?? '').trim();
      const pNom = String(p.productora || p.nombre || '').trim().toUpperCase();
      const pCorto = String(p.nombre_corto || '').trim().toUpperCase();
      return (
        (idProd && pid === idProd) ||
        (cleanName && (pNom === cleanName || pCorto === cleanName || pNom.includes(cleanName) || cleanName.includes(pNom)))
      );
    });

    if (found && (found.productora || found.nombre)) return (found.productora || found.nombre).toUpperCase();
    return cleanName || rawProd || '';
  }

  _getMockEntity(id) {
    return new AprobacionEntity({
      idAprobacion: id || 'APR-2026-0001',
      ccNit: '900123456',
      nombrePlanta: 'CONFECCIONES EL TRIUNFO S.A.S.',
      tipoVisita: 'APROBACION',
      correoPlanta: 'contacto@triunfo.com',
      correoAuditor: 'auditor@grupotdm.com',
      telefono: '3001234567',
      idProductora: '1',
      productora: 'EL TEMPLO DE LA MODA S.A.S.',
      auditor: 'AUDITOR DEMO',
      operarios: 12,
      maquinaria: [
        { tipo: 'Plana de 1 aguja', cantidad: 6 },
        { tipo: 'Fileteadora con puntada de seguridad', cantidad: 4 },
        { tipo: 'Recubridora', cantidad: 2 },
        { tipo: 'Presilladora', cantidad: 1 }
      ],
      fuerte: ['Pantalón Jean', 'Camisa Casual', 'Chaqueta Denim'],
      tejido: ['Plano', 'Punto'],
      horarios: {
        inicio: '07:00', fin: '17:00', dias: 5,
        dias_numeros: [1, 2, 3, 4, 5],
        desayuno: 15, almuerzo: 45,
        minutos_dia: 540, minutos_semanales: 2700
      },
      direccion: 'Calle 45 # 12-34', departamento: 'Antioquia',
      ciudad: 'Medellín', comuna: '10 - La Candelaria', barrio: 'Boston',
      localizacion: '6.2442,-75.5812',
      estado: 'APROBADO',
      fechaHora: new Date().toISOString(),
      comentarios: 'El taller cumple con todos los requerimientos de maquinaria, capacidad instalada y condiciones laborales requeridas por Grupo TDM.',
      firmaSvg: '', firmaPlanta: '', auditorCedula: '', soporte: ''
    });
  }
}
