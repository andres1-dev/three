/**
 * Modelo de Dominio: CalidadReport
 */
export class CalidadReport {
    constructor(data = {}) {
        this.lote = data.lote || '';
        this.op = data.op || this.lote;
        this.planta = data.planta || '';
        this.modulo = data.modulo || '';
        this.linea = data.linea || '';
        this.referencia = data.referencia || '';
        this.tipoPrenda = data.tipoPrenda || '';
        this.cantidadTotal = parseInt(data.cantidadTotal || 0, 10);
        this.tipoVisita = data.tipoVisita || '';
        this.conclusion = data.conclusion || 'APROBADO'; // APROBADO, RECHAZADO, CONDICIONAL
        this.nivelInspeccion = data.nivelInspeccion || 'II';
        this.aqlNivel = data.aqlNivel || '4.0';
        this.tamanoMuestra = parseInt(data.tamanoMuestra || 0, 10);
        this.acLimite = parseInt(data.acLimite || 0, 10);
        this.reLimite = parseInt(data.reLimite || 1, 10);
        this.defectosCriticos = parseInt(data.defectosCriticos || 0, 10);
        this.defectosMayores = parseInt(data.defectosMayores || 0, 10);
        this.defectosMenores = parseInt(data.defectosMenores || 0, 10);
        this.destino = data.destino || data.destinoTipo || '';
        this.destinoTipo = data.destinoTipo || data.destino || '';
        this.destinoProceso = data.destinoProceso || data.DESTINO_PROCESO || '';
        this.destinoOtro = data.destinoOtro || data.DESTINO_OTRO || '';
        this.destinoPlanta = data.destinoPlanta || data.DESTINO_PLANTA || '';
        this.avanceCorte = data.avanceCorte || 0;
        this.avanceConfeccion = data.avanceConfeccion || 0;
        this.avanceTerminacion = data.avanceTerminacion || 0;
        this.avanceProduccion = parseInt(data.avanceProduccion || data.avance || 0, 10);
        this.observaciones = data.observaciones || '';
        this.mapaPuntos = data.mapaPuntos || []; // [{ x, y, defecto, lado }]
        this.fotos = data.fotos || [];
        this.auditor = data.auditor || '';
        this.email = data.email || data.correo || '';
        this.correo = this.email;
        this.fecha = data.fecha || new Date().toISOString();
        this.firma = data.firma || data.firma_svg || '';
        this.gps = data.gps || null;
        // `localizacion` en Supabase ahora es JSONB: mantenerlo como objeto
        // { lat, lng } (o null si no hay GPS). NO usar JSON.stringify.
        this.localizacion = normalizeLocalizacion(data.localizacion ?? data.gps);
        this.aql = data.aql || null;
        this.novedadesAsociadas = parseNovedadesArray(data.novedadesAsociadas || data.novedades_auditoria);
        // Datos del Lote (maestro) que deben persistir en el reporte
        this.cuento = data.cuento || data.modulo || data.linea || '';
        this.linea = data.linea || data.cuento || data.modulo || '';
        this.proceso = data.proceso || data.PROCESO || '';
        this.prenda = data.prenda || data.tipoPrenda || data.descripcion || '';
        this.tipoPrenda = this.prenda;
        this.genero = data.genero || data.GENERO || '';
        this.tejido = data.tejido || data.TEJIDO || '';
        this.fechaSalida = data.fechaSalida || data.fecha_salida || data.salida || '';
        this.salida = this.fechaSalida;
        this.fechaEntrega = data.fechaEntrega || data.fecha_entrega || data.entrada || '';
        this.entrada = this.fechaEntrega;
        // id numérico de la productora (FK)
        this.idProductora = Number(data.idProductora || data.id_productora) || null;
        // nombre legible de la productora
        this.nombreProductora = data.nombreProductora || data.productoraNombre || data.productora_nombre || data.productora || '';
        // Proceso anterior rechazado: { estado: 'RECHAZADO', proceso, observaciones } | null
        this.procesoAnterior = data.procesoAnterior || data.proceso_anterior || null;
        // RONDA
        this.compromisoRonda = data.compromisoRonda || data.compromiso || null;
        // CONTRAMUESTRA — fuente canónica: `instrucciones` (jsonb, una sola llamada, SIN cita).
        // `cita` es exclusivo de AUDITORÍA + destino CDI → columna plana, nunca dentro del jsonb.
        // Se aceptan también los alias legacy (planos o contramuestraDetalle).
        this.instrucciones = normalizeInstrucciones(
            data.instrucciones ?? data.contramuestraDetalle ?? data.contramuestra_detalle ?? null
        );
        const ins = this.instrucciones || {};
        this.paqueteo          = data.paqueteo ?? ins.paqueteo ?? null;
        this.etiqueta          = data.ubicacionEtiqueta ?? data.etiqueta ?? ins.etiqueta ?? null;
        this.marquilla         = data.marquilla ?? ins.marquilla ?? null;
        this.placa             = data.placa ?? ins.placa ?? null;
        this.sesgos            = data.sesgos ?? ins.sesgos ?? null;
        this.costuras          = data.costuras ?? ins.costuras ?? null;
        this.costurasInternas  = data.costurasInternas ?? data.costuras_internas ?? ins.costurasInternas ?? null;
        this.costurasExternas  = data.costurasExternas ?? data.costuras_externas ?? ins.costurasExternas ?? null;
        this.medidas           = data.medidas ?? ins.medidas ?? null;
        this.medidasTiras      = data.medidasTiras ?? data.medidas_tiras ?? ins.medidasTiras ?? null;
        this.medidasElasticos  = data.medidasElasticos ?? data.medidas_elasticos ?? ins.medidasElasticos ?? null;
        this.atraques          = data.atraques ?? ins.atraques ?? null;
        this.hilos             = data.hilos ?? ins.hilos ?? null;
        // Cita: solo AUDITORÍA + CDI. Si el payload trae cita dentro de
        // instrucciones legacy se ignora (no se reinyecta al jsonb).
        this.cita              = data.cita ?? null;
        // Alias legacy del objeto anidado (misma referencia que instrucciones)
        this.contramuestraDetalle = this.instrucciones;
    }
}

/**
 * Normaliza `instrucciones` de contramuestra a objeto plano de 13 claves (SIN cita)
 * o null si viene vacío. Es el ÚNICO jsonb que se envía a Supabase en una sola llamada.
 * `cita` es exclusivo de AUDITORÍA + destino CDI → columna plana, nunca aquí.
 * Acepta objeto JS o string JSON (simple o doble-encodeado).
 */
function normalizeInstrucciones(raw) {
    if (raw == null) return null;
    let value = raw;
    // Desenrollar strings JSON (hasta 3 capas, igual que novedades_auditoria)
    for (let i = 0; i < 3 && typeof value === 'string'; i++) {
        const t = value.trim();
        if (!t) return null;
        try {
            value = JSON.parse(t);
        } catch (_) {
            return null;
        }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const clean = (v) => {
        if (v == null) return null;
        const s = String(v).trim();
        return s === '' ? null : s;
    };
    const out = {
        paqueteo:         clean(value.paqueteo),
        etiqueta:         clean(value.etiqueta ?? value.ubicacionEtiqueta),
        marquilla:        clean(value.marquilla),
        placa:            clean(value.placa),
        sesgos:           clean(value.sesgos),
        costuras:         clean(value.costuras),
        costurasInternas: clean(value.costurasInternas ?? value.costuras_internas),
        costurasExternas: clean(value.costurasExternas ?? value.costuras_externas),
        medidas:          clean(value.medidas),
        medidasTiras:     clean(value.medidasTiras ?? value.medidas_tiras),
        medidasElasticos: clean(value.medidasElasticos ?? value.medidas_elasticos),
        atraques:         clean(value.atraques),
        hilos:            clean(value.hilos)
        // NOTA: `cita` NO va aquí (exclusivo AUDITORÍA + CDI, columna plana).
    };
    // Todo vacío → null (SQL NULL, no {} vacío)
    if (Object.values(out).every((v) => v == null)) return null;
    return out;
}

function tryParseJson(str, fallback) {
    try {
        const parsed = JSON.parse(str);
        return Array.isArray(parsed) ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

/**
 * Normaliza la localización a objeto { lat, lng } o null.
 * La columna `localizacion` en Supabase es JSONB: se guarda como valor JS
 * (objeto), NUNCA con JSON.stringify. Sin GPS → null (SQL NULL).
 */
function normalizeLocalizacion(raw) {
    let value = raw;
    if (typeof value === 'string' && value.trim() !== '') {
        try {
            value = JSON.parse(value); // string JSON legacy → objeto
        } catch (_) {
            return null;
        }
    }
    if (!value || typeof value !== 'object') return null;
    const lat = Number(value.lat);
    const lng = Number(value.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat === 0 || lng === 0) return null;
    return { lat, lng };
}

/**
 * Normaliza el valor de novedades de auditoría a un ARRAY plano de objetos.
 * Soporta:
 *   - Array JS directo
 *   - String JSON simple  `[{...}]`
 *   - String JSON doble-encodeado `"[{\"...}]"` (comillas externas escapadas)
 */
function parseNovedadesArray(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string' || raw.trim() === '') return [];
    let current = raw.trim();
    for (let i = 0; i < 3; i++) {
        try {
            const parsed = JSON.parse(current);
            if (Array.isArray(parsed)) return parsed;
            if (typeof parsed === 'string') {
                current = parsed; // una capa más de encoding → seguir desenrollando
                continue;
            }
            return [parsed];
        } catch (_) {
            return [];
        }
    }
    return [];
}
