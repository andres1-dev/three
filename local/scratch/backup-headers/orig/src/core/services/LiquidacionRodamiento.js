/**
 * Liquidación de Rodamiento — reglas de negocio PURAS (sin DOM, sin red).
 *
 * Reglas de negocio:
 *   · El periodo es un rango configurable (por defecto quincena en curso).
 *   · REGLA DE AUDITORÍA: 1 visita por planta POR DÍA.
 *   · REGLA DE DESCUENTO DE DÍAS: Si un día está marcado como descontado, queda bloqueado.
 *   · REGLA DE LÍNEAS POR PRODUCTORA:
 *       - Productora ÁNGELES           → Línea única fija: "ANGELES" (no se pregunta en modal).
 *       - Productora HACEMOS MODA      → Línea única fija: "FULL MODA" (no se pregunta en modal).
 *       - Productora INVERSIONES URBANA → Línea única fija: "NEBRASK" (no se pregunta en modal).
 *       - Productoras UNIVERSO / OTRAS → Líneas disponibles:
 *           ["MODAFRESCA", "BASICO", "ESPECIALES", "INTIMA", "DEPORTIVO", "URBANO", "BOGOTA"]
 *
 * Valores:
 *   · Líneas del UNIVERSO → $350.000 por quincena, prorrateados entre el total de visitas.
 *   · HACEMOS MODA / FULL MODA → $30.000 por quincena (con descuento de días).
 *   · ANGELES → $30.000 por quincena (sin descuento de días).
 */

export const LINEAS_UNIVERSO = [
    'MODAFRESCA',
    'BASICO',
    'ESPECIALES',
    'INTIMA',
    'DEPORTIVO',
    'URBANO',
    'BOGOTA'
];

export const LIQ_CONFIG = {
    VALOR_QUINCENA_UNIVERSO: 350000,
    VALOR_QUINCENA_HACEMOS_MODA: 30000,
    VALOR_QUINCENA_ANGELES: 30000,
    /** Días base de una quincena (divisor del descuento por día). */
    DIAS_BASE_QUINCENA: 15,
    /** Líneas con valor fijo por quincena (no prorratean como el Universo). */
    LINEAS_ESPECIALES: ['HACEMOS MODA', 'FULL MODA', 'ANGELES'],
    /** Máximo de visitas contabilizadas por planta en un mismo día. */
    VISITAS_POR_PLANTA_POR_DIA: 1
};

const MESES_LARGOS = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Date → 'YYYY-MM-DD' (fecha local, sin desfase de zona horaria).
 * @param {Date} fecha
 * @returns {string}
 */
export function toISODate(fecha) {
    if (!(fecha instanceof Date) || isNaN(fecha.getTime())) return '';
    return `${fecha.getFullYear()}-${pad2(fecha.getMonth() + 1)}-${pad2(fecha.getDate())}`;
}

/**
 * Parsea fechas provenientes de la BD / legacy:
 *   'YYYY-MM-DD' · 'YYYY-MM-DDTHH:mm:ss(.sss)Z' · 'DD/MM/YYYY' · Date
 * @param {string|Date} valor
 * @returns {Date|null}
 */
export function parsearFecha(valor) {
    if (!valor) return null;
    if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;

    const str = String(valor).trim();
    if (!str) return null;

    let m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):?(\d{2})?)?/);
    if (m) {
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0));
    }

    m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));

    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
}

/**
 * Rango por defecto = quincena EN CURSO:
 *   día 1–15  → 1 al 15 del mes actual
 *   día 16–…  → 16 al último día del mes actual
 * @param {Date} [hoy]
 * @returns {{ quincena: 1|2, desde: string, hasta: string }}
 */
export function rangoQuincenaActual(hoy = new Date()) {
    const anio = hoy.getFullYear();
    const mes = hoy.getMonth();
    const quincena = hoy.getDate() <= 15 ? 1 : 2;

    const desde = quincena === 1 ? new Date(anio, mes, 1) : new Date(anio, mes, 16);
    const hasta = quincena === 1 ? new Date(anio, mes, 15) : new Date(anio, mes + 1, 0);

    return { quincena, desde: toISODate(desde), hasta: toISODate(hasta) };
}

/**
 * Lista de días (ISO 'YYYY-MM-DD') del rango, ambos extremos incluidos.
 * @param {string} desde
 * @param {string} hasta
 * @returns {string[]}
 */
export function diasDelRango(desde, hasta) {
    const inicio = parsearFecha(desde);
    const fin = parsearFecha(hasta);
    if (!inicio || !fin || fin < inicio) return [];

    const dias = [];
    const cursor = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
    while (cursor <= fin) {
        dias.push(toISODate(cursor));
        cursor.setDate(cursor.getDate() + 1);
    }
    return dias;
}

/**
 * Etiqueta de UN DÍA ISO para la cabecera de columnas: 'YYYY-MM-DD' → '8'.
 * @param {string} iso
 * @returns {string}
 */
export function etiquetaDia(iso) {
    const d = parsearFecha(iso);
    if (!d) return '';
    return String(d.getDate());
}

/**
 * Periodo en formato largo: 'DEL 8 DE AGOSTO DEL 2026 AL 12 DE AGOSTO DEL 2026'.
 * @param {string} desde
 * @param {string} hasta
 * @returns {string}
 */
export function formatearPeriodoLargo(desde, hasta) {
    const f = (iso) => {
        const d = parsearFecha(iso);
        if (!d) return '';
        return `${d.getDate()} DE ${MESES_LARGOS[d.getMonth()]} DEL ${d.getFullYear()}`;
    };
    const a = f(desde);
    const b = f(hasta);
    if (!a && !b) return '';
    return `DEL ${a} AL ${b}`;
}

/**
 * Retorna la lista de líneas permitidas según la productora.
 * @param {Object|string} productora
 * @returns {string[]}
 */
export function obtenerLineasDeProductora(productora) {
    const nombre = String(
        typeof productora === 'string'
            ? productora
            : (productora?.nombre_corto || productora?.productora || productora?.nombre || '')
    ).toUpperCase().trim();

    if (nombre.includes('ANGELES') || nombre.includes('ÁNGELES')) {
        return ['ANGELES'];
    }
    if (nombre.includes('HACEMOS MODA')) {
        return ['FULL MODA'];
    }
    if (nombre.includes('URBANA') || nombre.includes('INVERSIONES URBANA') || nombre.includes('NEBRASK')) {
        return ['NEBRASK'];
    }

    return [...LINEAS_UNIVERSO];
}

/**
 * Normaliza la línea de negocio de un reporte según la productora y el contenido.
 * @param {Object} registro
 * @param {Object|string} [productora]
 * @returns {string}
 */
export function normalizarLinea(registro, productora = null) {
    if (productora) {
        const lineas = obtenerLineasDeProductora(productora);
        if (lineas.length === 1) {
            return lineas[0];
        }
    }

    const directa = String(registro?.LINEA ?? registro?.linea ?? '').toUpperCase().trim();
    if (directa) {
        if (directa === 'MODA FRESCA' || directa === 'MODAFRESCA') return 'MODAFRESCA';
        if (directa === 'BÁSICO' || directa === 'BASICO') return 'BASICO';
        if (directa === 'HACEMOS MODA' || directa === 'FULL MODA') return 'FULL MODA';
        if (directa === 'ESPECIAL' || directa === 'ESPECIALES') return 'ESPECIALES';
        if (directa === 'ÍNTIMA' || directa === 'INTIMA') return 'INTIMA';
        if (directa === 'DEPOR' || directa === 'DEPORTIVO') return 'DEPORTIVO';
        if (directa === 'BOGOTÁ' || directa === 'BOGOTA') return 'BOGOTA';
        return directa;
    }

    const planta = String(registro?.PLANTA ?? registro?.planta ?? '').toUpperCase();
    if (planta.includes('HACEMOS MODA') || planta.includes('FULL MODA')) return 'FULL MODA';
    if (planta.includes('ANGELES') || planta.includes('ÁNGELES')) return 'ANGELES';
    if (planta.includes('NEBRASK') || planta.includes('URBANA')) return 'NEBRASK';
    if (planta.includes('MODA FRESCA') || planta.includes('MODAFRESCA')) return 'MODAFRESCA';
    if (planta.includes('BASICO') || planta.includes('BÁSICO')) return 'BASICO';
    if (planta.includes('ESPECIALES') || planta.includes('ESPECIAL')) return 'ESPECIALES';
    if (planta.includes('INTIMA') || planta.includes('ÍNTIMA')) return 'INTIMA';
    if (planta.includes('DEPORTIVO') || planta.includes('DEPOR')) return 'DEPORTIVO';
    if (planta.includes('BOGOTA') || planta.includes('BOGOTÁ')) return 'BOGOTA';
    if (planta.includes('URBANO')) return 'URBANO';

    return 'BASICO';
}

/**
 * @param {string} linea
 * @returns {boolean} true si la línea tiene valor fijo por quincena.
 */
export function esLineaEspecial(linea) {
    const l = String(linea || '').toUpperCase().trim();
    return LIQ_CONFIG.LINEAS_ESPECIALES.includes(l) || l === 'FULL MODA' || l === 'HACEMOS MODA';
}

/**
 * Nombre completo real del catálogo de productoras (en mayúsculas).
 * @param {Object|string} productora
 * @returns {string}
 */
export function nombreProductoraCompleto(productora) {
    if (!productora) return '';
    if (typeof productora === 'string') return productora.trim().toUpperCase();
    return String(productora.productora || productora.nombre || productora.nombre_completo || productora.nombre_corto || '').trim().toUpperCase();
}

/**
 * Nombre corto del catálogo de productoras.
 * @param {Object|string} productora
 * @returns {string}
 */
export function nombreProductoraCorto(productora) {
    if (!productora) return '';
    if (typeof productora === 'string') return productora.trim();
    return String(productora.nombre_corto || productora.productora || productora.nombre || '').trim();
}

/**
 * Formatea un valor en pesos colombianos.
 * @param {number} valor
 * @returns {string}
 */
export function formatearPesos(valor) {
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

/** Normaliza el nombre de planta. */
export function normalizarNombrePlanta(nombre) {
    return String(nombre ?? '').trim().toUpperCase();
}

/**
 * Deriva la lista de visitas desde los reportes.
 * REGLA: 1 visita por planta POR DÍA.
 * (Si hubo 4 registros el día 1 en Taller X, se genera 1 visita para el día 1.
 *  Si hubo 1 registro el día 2 en Taller X, se genera 1 visita para el día 2).
 * Si el día está marcado como descontado, se descarta.
 *
 * @param {Array<Object>} registros - Reportes
 * @param {Object} opciones - { desde, hasta, idProductora, productoraObj, descuentos }
 * @returns {{ visitas: Array, descartados: number }}
 */
export function derivarVisitasDeReportes(registros, { desde = '', hasta = '', idProductora = '', productoraObj = null, descuentos = [] } = {}) {
    const filas = Array.isArray(registros) ? registros : [];
    const desdeDate = parsearFecha(desde);
    // Para incluir todo el día final, mover hastaDate al final del día (23:59:59)
    let hastaDate = parsearFecha(hasta);
    if (hastaDate) {
        hastaDate = new Date(hastaDate.getFullYear(), hastaDate.getMonth(), hastaDate.getDate(), 23, 59, 59, 999);
    }
    const setDescuentos = new Set((descuentos || []).map(d => toISODate(parsearFecha(d))).filter(Boolean));

    const ordenadas = filas
        .map(r => ({ registro: r, fecha: parsearFecha(r?.FECHA ?? r?.fecha) }))
        .filter(({ fecha }) => Boolean(fecha))
        .filter(({ fecha }) => (!desdeDate || fecha >= desdeDate) && (!hastaDate || fecha <= hastaDate))
        .filter(({ registro }) => {
            if (!idProductora) return true;
            const id = String(registro?.ID_PRODUCTORA ?? registro?.id_productora ?? '').trim();
            if (id && id === String(idProductora).trim()) return true;

            // Comparar por nombre de productora / alias si está disponible
            const regProd = String(registro?.PRODUCTORA ?? registro?.productora ?? '').trim().toUpperCase();
            if (productoraObj && typeof productoraObj === 'object') {
                const pNombre = String(productoraObj.productora ?? productoraObj.nombre ?? '').trim().toUpperCase();
                const pCorto = String(productoraObj.nombre_corto ?? '').trim().toUpperCase();
                const pNit = String(productoraObj.nit ?? '').trim().toUpperCase();
                if (regProd && (regProd === pNombre || regProd === pCorto || regProd === pNit)) return true;
            }
            if (!id && !regProd) return true;
            return false;
        })
        .sort((a, b) => a.fecha - b.fecha);

    const visitasMap = new Map();
    const visitas = [];
    let descartados = 0;

    ordenadas.forEach(({ registro, fecha }) => {
        const planta = normalizarNombrePlanta(registro?.PLANTA ?? registro?.planta) || 'N/A';
        const iso = toISODate(fecha);

        // Si es un día descontado, se descarta cualquier reporte en esa fecha
        if (setDescuentos.has(iso)) {
            descartados += 1;
            return;
        }

        const opVal = String(registro?.LOTE ?? registro?.lote ?? registro?.OP ?? registro?.op ?? registro?.ID ?? registro?.id_reporte ?? '').trim();
        const cantVal = Number(registro?.CANTIDAD ?? registro?.cantidad ?? 0) || 0;
        const claveDia = `${planta}__${iso}`;

        if (visitasMap.has(claveDia)) {
            // Mismo taller en el mismo día: se contabiliza 1 visita pero se acumulan las OPs
            const existing = visitas[visitasMap.get(claveDia)];
            if (opVal && !existing.ops.includes(opVal)) {
                existing.ops.push(opVal);
            }
            existing.total_ops = existing.ops.length;
            existing.cantidad_prendas = (existing.cantidad_prendas || 0) + cantVal;
            descartados += 1;
            return;
        }

        const ops = opVal ? [opVal] : [];
        const idx = visitas.length;
        visitasMap.set(claveDia, idx);
        visitas.push({
            planta,
            linea: normalizarLinea(registro, productoraObj || idProductora),
            fecha: iso,
            origen: 'reporte',
            ops,
            total_ops: ops.length,
            cantidad_prendas: cantVal
        });
    });

    return { visitas, descartados };
}

/**
 * Fusiona y mapea las visitas existentes de una liquidación guardada con los
 * reportes históricos actualizados desde la base de datos.
 *
 * Preserva personalizaciones manuales (líneas modificadas, visitas manuales)
 * y a la vez enriquece con las OPs y prendas de los reportes históricos.
 *
 * @param {Array} visitasGuardadas
 * @param {Array} visitasHistoricas
 * @param {Object} opts
 * @returns {Array}
 */
export function fusionarVisitasConHistoricos(visitasGuardadas = [], visitasHistoricas = [], { desde = '', hasta = '', descuentos = [] } = {}) {
    const setDescuentos = new Set((descuentos || []).map(d => toISODate(parsearFecha(d))).filter(Boolean));
    const desdeDate = parsearFecha(desde);
    // Para incluir todo el día final, mover hastaDate al final del día (23:59:59)
    let hastaDate = parsearFecha(hasta);
    if (hastaDate) {
        hastaDate = new Date(hastaDate.getFullYear(), hastaDate.getMonth(), hastaDate.getDate(), 23, 59, 59, 999);
    }

    const esValido = (fechaIso) => {
        if (!fechaIso) return false;
        if (setDescuentos.has(fechaIso)) return false;
        const d = parsearFecha(fechaIso);
        if (desdeDate && d < desdeDate) return false;
        if (hastaDate && d > hastaDate) return false;
        return true;
    };

    const resultado = [];
    const mapaClave = new Map();

    // 1. Cargar las visitas derivadas de los reportes históricos
    (visitasHistoricas || []).forEach(vh => {
        const iso = toISODate(parsearFecha(vh?.fecha));
        if (!esValido(iso)) return;
        const planta = normalizarNombrePlanta(vh?.planta) || 'N/A';
        const clave = `${planta}__${iso}`;

        const item = {
            planta,
            linea: String(vh.linea || 'OTRO').toUpperCase().trim(),
            fecha: iso,
            origen: vh.origen || 'reporte',
            ops: Array.isArray(vh.ops) ? [...vh.ops] : (vh.ops ? [String(vh.ops)] : []),
            total_ops: Number(vh.total_ops ?? vh.ops?.length ?? 0) || 0,
            cantidad_prendas: Number(vh.cantidad_prendas || 0) || 0
        };

        mapaClave.set(clave, resultado.length);
        resultado.push(item);
    });

    // 2. Mapear y combinar con las visitas guardadas existentes
    (visitasGuardadas || []).forEach(vg => {
        const iso = toISODate(parsearFecha(vg?.fecha));
        if (!esValido(iso)) return;
        const planta = normalizarNombrePlanta(vg?.planta) || 'N/A';
        const clave = `${planta}__${iso}`;

        if (mapaClave.has(clave)) {
            // Ya está en los históricos: conservar personalizaciones del usuario
            const idx = mapaClave.get(clave);
            const existente = resultado[idx];
            if (vg.linea && vg.linea !== 'OTRO') {
                existente.linea = String(vg.linea).toUpperCase().trim();
            }
            if (vg.origen === 'manual') {
                existente.origen = 'manual';
            }
            // Combinar OPs si la guardada tenía registros adicionales
            if (Array.isArray(vg.ops)) {
                vg.ops.forEach(op => {
                    const sOp = String(op || '').trim();
                    if (sOp && !existente.ops.includes(sOp)) {
                        existente.ops.push(sOp);
                    }
                });
                existente.total_ops = existente.ops.length;
            }
            if (vg.cantidad_prendas && !existente.cantidad_prendas) {
                existente.cantidad_prendas = vg.cantidad_prendas;
            }
        } else {
            // Visita guardada que no vino en el lote actual (ej: agregada manualmente)
            const opsArr = Array.isArray(vg.ops) ? [...vg.ops] : (vg.ops ? [String(vg.ops)] : []);
            const item = {
                planta,
                linea: String(vg.linea || 'OTRO').toUpperCase().trim(),
                fecha: iso,
                origen: vg.origen || 'guardado',
                ops: opsArr,
                total_ops: Number(vg.total_ops ?? opsArr.length ?? 0) || 0,
                cantidad_prendas: Number(vg.cantidad_prendas || 0) || 0
            };
            mapaClave.set(clave, resultado.length);
            resultado.push(item);
        }
    });

    return resultado.sort((a, b) => {
        const fa = a.fecha || '';
        const fb = b.fecha || '';
        if (fa !== fb) return fa.localeCompare(fb);
        return (a.planta || '').localeCompare(b.planta || '');
    });
}

/** Busca la visita de una planta en una fecha determinada. */
export function buscarVisita(visitas, planta, fecha = '') {
    const clave = normalizarNombrePlanta(planta);
    const iso = fecha ? toISODate(parsearFecha(fecha)) : '';
    return (visitas || []).find(v =>
        normalizarNombrePlanta(v?.planta) === clave && (!iso || v?.fecha === iso)
    ) || null;
}

/**
 * Agrega una visita para una planta en un día específico.
 * Si el día está descontado, se rechaza.
 * Si ya existe esa planta en ese mismo día, actualiza su línea.
 * @returns {{ visitas: Array, movimiento: 'creada'|'linea'|'sin-cambios'|'invalida'|'descontado' }}
 */
export function agregarVisita(visitas, { planta, linea, fecha, origen = 'manual', ops = [], total_ops = 0, cantidad_prendas = 0 } = {}, { descuentos = [] } = {}) {
    const nombre = normalizarNombrePlanta(planta);
    const lineaNueva = String(linea || '').toUpperCase().trim() || 'OTRO';
    const fechaNueva = toISODate(parsearFecha(fecha));
    const lista = (visitas || []).filter(Boolean);

    if (!nombre || !fechaNueva) return { visitas: lista, movimiento: 'invalida' };

    const setDescuentos = new Set((descuentos || []).map(d => toISODate(parsearFecha(d))).filter(Boolean));
    if (setDescuentos.has(fechaNueva)) {
        return { visitas: lista, movimiento: 'descontado' };
    }

    const existente = lista.find(v =>
        normalizarNombrePlanta(v?.planta) === nombre && v.fecha === fechaNueva
    );

    if (!existente) {
        const opsArr = Array.isArray(ops) ? ops : (ops ? [String(ops)] : []);
        lista.push({
            planta: nombre,
            linea: lineaNueva,
            fecha: fechaNueva,
            origen,
            ops: opsArr,
            total_ops: Number(total_ops) || opsArr.length,
            cantidad_prendas: Number(cantidad_prendas) || 0
        });
        return { visitas: lista, movimiento: 'creada' };
    }

    if (normalizarLinea({ LINEA: existente.linea }) === lineaNueva) {
        return { visitas: lista, movimiento: 'sin-cambios' };
    }

    existente.linea = lineaNueva;
    existente.origen = origen;
    return { visitas: lista, movimiento: 'linea' };
}

/** Cambia la línea de una visita específica. */
export function cambiarLineaVisita(visitas, planta, fecha, lineaNueva) {
    const visita = buscarVisita(visitas, planta, fecha);
    if (!visita) return { visitas: visitas || [], movimiento: 'inexistente' };
    const destino = String(lineaNueva || '').toUpperCase().trim();
    if (!destino || visita.linea === destino) return { visitas: visitas || [], movimiento: 'sin-cambios' };
    visita.linea = destino;
    return { visitas: visitas || [], movimiento: 'linea' };
}

/** Cambia el día de una visita. */
export function cambiarDiaVisita(visitas, planta, fechaActual, fechaNueva, { descuentos = [] } = {}) {
    const visita = buscarVisita(visitas, planta, fechaActual);
    const isoNueva = toISODate(parsearFecha(fechaNueva));
    if (!visita || !isoNueva) return { visitas: visitas || [], movimiento: 'inexistente' };

    const setDescuentos = new Set((descuentos || []).map(d => toISODate(parsearFecha(d))).filter(Boolean));
    if (setDescuentos.has(isoNueva)) {
        return { visitas: visitas || [], movimiento: 'descontado' };
    }

    if (visita.fecha === isoNueva) return { visitas: visitas || [], movimiento: 'sin-cambios' };
    visita.fecha = isoNueva;
    return { visitas: visitas || [], movimiento: 'dia' };
}

/** Quita la visita de una planta en una fecha determinada (o todas si no se pasa fecha). */
export function quitarVisita(visitas, planta, fecha = '') {
    const clave = normalizarNombrePlanta(planta);
    const iso = fecha ? toISODate(parsearFecha(fecha)) : '';
    const lista = (visitas || []).filter(v => {
        if (normalizarNombrePlanta(v?.planta) !== clave) return true;
        if (iso && v?.fecha !== iso) return true;
        return false;
    });
    return { visitas: lista, movimiento: lista.length < (visitas || []).length ? 'quitada' : 'inexistente' };
}

/** Líneas distintas presentes o disponibles según la productora. */
export function lineasDisponibles(visitas, productora = null) {
    if (productora) {
        const lineasProd = obtenerLineasDeProductora(productora);
        if (lineasProd.length === 1) return lineasProd;
    }
    const set = new Set(LINEAS_UNIVERSO);
    (visitas || []).forEach(v => { if (v?.linea) set.add(String(v.linea).toUpperCase().trim()); });
    return [...set];
}

/**
 * Procesa la lista de VISITAS y devuelve la liquidación de UNA productora.
 * Contabiliza cada visita por día, suma las OPs y calcula el prorrateo quincenal.
 *
 * @param {Array<Object>} visitas - [{ planta, linea, fecha: 'YYYY-MM-DD', origen, ops, total_ops }]
 * @param {Object}  opciones
 * @param {string}  opciones.desde    - 'YYYY-MM-DD' (inclusive)
 * @param {string}  opciones.hasta    - 'YYYY-MM-DD' (inclusive)
 * @param {number}  [opciones.diasDescontados=0] - Días a descontar
 * @returns {Object} liquidación con lineas / dias / totales / descuentos / totalesPorDia
 */
export function procesarLiquidacion(visitas, { desde = '', hasta = '', diasDescontados = 0 } = {}) {
    const lista = Array.isArray(visitas) ? visitas.filter(Boolean) : [];
    const desdeDate = parsearFecha(desde);
    // Para incluir todo el día final, mover hastaDate al final del día (23:59:59)
    let hastaDate = parsearFecha(hasta);
    if (hastaDate) {
        hastaDate = new Date(hastaDate.getFullYear(), hastaDate.getMonth(), hastaDate.getDate(), 23, 59, 59, 999);
    }
    const dias = diasDelRango(desde, hasta);

    const liquidacion = {
        lineas: {},
        dias,
        desde,
        hasta,
        totales: { visitas: 0, valor: 0, plantas: 0, manuales: 0, ops: 0 },
        totalesPorDia: {},
        descuentos: { dias: Number(diasDescontados) || 0, valor: 0 }
    };

    const plantasUnicas = new Set();

    // 1. Agrupar por línea → planta (fuera de rango se descarta).
    lista.forEach(visita => {
        const fecha = parsearFecha(visita?.fecha);
        if (!fecha) return;
        if (desdeDate && fecha < desdeDate) return;
        if (hastaDate && fecha > hastaDate) return;

        const linea = String(visita?.linea || 'OTRO').toUpperCase().trim() || 'OTRO';
        const planta = normalizarNombrePlanta(visita?.planta) || 'N/A';
        const iso = toISODate(fecha);
        const diaNum = etiquetaDia(iso);
        const opsCount = Number(visita?.total_ops ?? visita?.ops?.length ?? 0) || 0;
        const opsArr = Array.isArray(visita?.ops) ? visita.ops : [];

        if (!liquidacion.lineas[linea]) {
            liquidacion.lineas[linea] = { plantas: {}, totales: { visitas: 0, valor: 0, ops: 0 } };
        }

        if (liquidacion.lineas[linea].plantas[planta]) {
            const p = liquidacion.lineas[linea].plantas[planta];
            if (!p.visitasPorDia[iso]) {
                p.visitasPorDia[iso] = 1;
                p.visitasPorDia[diaNum] = 1;
                p.opsPorDia[iso] = opsCount;
                p.opsPorDia[diaNum] = opsCount;
                p.opsListaPorDia[iso] = opsArr;
                p.totalVisitas += 1;
                p.totalOps = (p.totalOps || 0) + opsCount;
                liquidacion.lineas[linea].totales.visitas += 1;
                liquidacion.lineas[linea].totales.ops = (liquidacion.lineas[linea].totales.ops || 0) + opsCount;
                liquidacion.totales.visitas += 1;
                liquidacion.totales.ops = (liquidacion.totales.ops || 0) + opsCount;
                if (visita?.origen === 'manual') liquidacion.totales.manuales += 1;
            }
        } else {
            liquidacion.lineas[linea].plantas[planta] = {
                nombre: planta,
                linea,
                visitasPorDia: { [iso]: 1, [diaNum]: 1 },
                opsPorDia: { [iso]: opsCount, [diaNum]: opsCount },
                opsListaPorDia: { [iso]: opsArr },
                totalVisitas: 1,
                totalOps: opsCount,
                origen: visita?.origen || 'reporte',
                valor: 0
            };
            liquidacion.lineas[linea].totales.visitas += 1;
            liquidacion.lineas[linea].totales.ops = (liquidacion.lineas[linea].totales.ops || 0) + opsCount;
            liquidacion.totales.visitas += 1;
            liquidacion.totales.ops = (liquidacion.totales.ops || 0) + opsCount;
            if (visita?.origen === 'manual') liquidacion.totales.manuales += 1;
        }

        plantasUnicas.add(planta);
    });

    // Calcular totales agregados por día
    dias.forEach(dIso => {
        const dNum = etiquetaDia(dIso);
        let sumVisitas = 0;
        let sumOps = 0;
        Object.values(liquidacion.lineas).forEach(lin => {
            Object.values(lin.plantas).forEach(p => {
                sumVisitas += (p.visitasPorDia?.[dIso] || 0);
                sumOps += (p.opsPorDia?.[dIso] || 0);
            });
        });
        liquidacion.totalesPorDia[dIso] = { visitas: sumVisitas, ops: sumOps, dia: dNum };
        liquidacion.totalesPorDia[dNum] = { visitas: sumVisitas, ops: sumOps, iso: dIso };
    });

    liquidacion.totales.plantas = plantasUnicas.size;

    // 2. Valor de la visita en las líneas del Universo (prorrateo).
    let totalVisitasUniverso = 0;
    Object.entries(liquidacion.lineas).forEach(([linea, data]) => {
        if (!esLineaEspecial(linea)) totalVisitasUniverso += data.totales.visitas;
    });

    const descuentoUniverso = Math.round(
        liquidacion.descuentos.dias * (LIQ_CONFIG.VALOR_QUINCENA_UNIVERSO / LIQ_CONFIG.DIAS_BASE_QUINCENA)
    );
    const totalUniverso = Math.max(0, LIQ_CONFIG.VALOR_QUINCENA_UNIVERSO - descuentoUniverso);
    const valorVisitaUniverso = totalVisitasUniverso > 0 ? totalUniverso / totalVisitasUniverso : 0;
    liquidacion.descuentos.valor = descuentoUniverso;

    // 3. Valores por línea y por planta.
    Object.entries(liquidacion.lineas).forEach(([linea, data]) => {
        if (esLineaEspecial(linea)) {
            let valorQuincena = (linea === 'HACEMOS MODA' || linea === 'FULL MODA')
                ? LIQ_CONFIG.VALOR_QUINCENA_HACEMOS_MODA
                : LIQ_CONFIG.VALOR_QUINCENA_ANGELES;

            if (linea === 'HACEMOS MODA' || linea === 'FULL MODA') {
                const desc = Math.round(
                    liquidacion.descuentos.dias * (LIQ_CONFIG.VALOR_QUINCENA_HACEMOS_MODA / LIQ_CONFIG.DIAS_BASE_QUINCENA)
                );
                valorQuincena = Math.max(0, valorQuincena - desc);
            }

            data.totales.valor = data.totales.visitas > 0 ? valorQuincena : 0;
            const porVisita = data.totales.visitas > 0 ? valorQuincena / data.totales.visitas : 0;
            Object.values(data.plantas).forEach(p => { p.valor = p.totalVisitas * porVisita; });
        } else {
            data.totales.valor = data.totales.visitas * valorVisitaUniverso;
            Object.values(data.plantas).forEach(p => { p.valor = p.totalVisitas * valorVisitaUniverso; });
        }
        liquidacion.totales.valor += data.totales.valor;
    });

    liquidacion.totales.valor = Math.round(liquidacion.totales.valor);
    return liquidacion;
}
