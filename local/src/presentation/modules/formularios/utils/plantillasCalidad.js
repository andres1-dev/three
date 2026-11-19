/**
 * Utilidad de Generación de Plantillas de Redacción para Calidad (Estilo ESTÁNDAR)
 * Basado fielmente en el código original legacy, sin uso de tejido y enfocado
 * exclusivamente en el estándar oficial de la empresa.
 */

/**
 * Normaliza nombres de prendas de la base de datos a su formato singular y elegante.
 * @param {string} prenda 
 * @returns {string} prenda normalizada
 */
export function normalizarPrenda(prenda) {
    if (!prenda) return "la prenda";
    let p = prenda.trim().toLowerCase();

    const normas = {
        'bodys': 'body', 'body': 'body',
        'pantalones': 'pantalón', 'pantalon': 'pantalón', 'pantalón': 'pantalón',
        'croptops': 'croptop', 'croptop': 'croptop',
        'camisetas': 'camiseta', 'camiseta': 'camiseta',
        'blusas': 'blusa', 'blusa': 'blusa',
        'faldas': 'falda', 'falda': 'falda',
        'chaquetas': 'chaqueta', 'chaqueta': 'chaqueta',
        'shorts': 'short', 'short': 'short',
        'pantalonetas': 'pantaloneta', 'pantaloneta': 'pantaloneta',
        'jeans': 'jean', 'jean': 'jean',
        'enterizos': 'enterizo', 'enterizo': 'enterizo',
        'buzos': 'buzo', 'buzo': 'buzo',
        'vestidos': 'vestido', 'vestido': 'vestido',
        'sacos': 'saco', 'saco': 'saco',
        'leggings': 'legging', 'legging': 'legging',
        'tops': 'top', 'top': 'top',
        'camisas': 'camisa', 'camisa': 'camisa',
        'overoles': 'overol', 'overol': 'overol',
        'pajamas': 'pijama', 'pijama': 'pijama', 'pijamas': 'pijama'
    };

    if (normas[p]) return normas[p];

    if (p.endsWith('s') && p.length > 3) {
        if (p.endsWith('es') && !p.endsWith('les')) return p.slice(0, -2);
        return p.slice(0, -1);
    }

    return p;
}

/**
 * Normaliza y limpia el género ('caballero' -> 'hombre', 'damas' -> 'dama').
 * @param {string} genero 
 * @returns {string} género normalizado
 */
export function normalizarGenero(genero) {
    if (!genero) return "";
    let g = genero.trim().toLowerCase();

    if (['caballero', 'caballeros', 'caballero.', 'hombre', 'hombres'].includes(g)) {
        return 'hombre';
    }
    if (['dama', 'damas', 'dama.', 'mujer', 'mujeres'].includes(g)) {
        return 'dama';
    }
    if (['niño', 'niños', 'infantil'].includes(g)) {
        return 'niño';
    }
    if (['niña', 'niñas'].includes(g)) {
        return 'niña';
    }
    if (['unisex', 'bebe', 'bebés', 'bebes'].includes(g)) {
        return g;
    }
    return "";
}

/**
 * Convierte un nombre propio a formato Title Case manteniendo CDI.
 * @param {string} str 
 * @returns {string}
 */
export function toTitleCase(str) {
    if (!str) return "";
    const text = str.trim();
    if (text.toUpperCase() === 'CDI') return 'CDI';

    return text.toLowerCase().split(' ').map(word => {
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
}

/**
 * Normaliza nombres de procesos de destino con tildes correctas.
 * @param {string} str 
 * @returns {string}
 */
export function normalizarProcesoDestino(str) {
    if (!str) return "";
    const lower = str.trim().toLowerCase();
    const map = {
        'confeccion': 'confección',
        'ojal y boton': 'ojal y botón',
        'botonado': 'botonado',
        'transfer': 'transfer',
        'ojalete': 'ojalete',
        'aplique': 'aplique',
        'resortado': 'resortado',
        'fusionado': 'fusionado',
        'estampado': 'estampado',
        'bordado': 'bordado',
        'lavado': 'lavado',
        'terminacion': 'terminación',
        'empaque': 'empaque'
    };
    return map[lower] || lower;
}

/**
 * Plantillas originales oficiales (Estilo ESTÁNDAR) sin tejido
 */
const PLANTILLAS_ESTANDAR = {
    AUDITORIA: {
        APROBADO: "Se realiza auditoría de {proceso} aprobada para {prenda_genero}, constatando plena conformidad con los estándares de calidad establecidos. Se aprueba la liberación del lote{destino}.",
        RECHAZADO: "Se realiza auditoría de {proceso} rechazada para {prenda_genero}, identificándose desviaciones críticas frente a la ficha técnica que comprometen la calidad final del lote. Se exige suspender el proceso e intervenir de inmediato.",
        DEFAULT: "Se realiza auditoría de {proceso} para {prenda_genero}, revisando el cumplimiento de las especificaciones técnicas."
    },
    RONDA: {
        APROBADO: "Se realiza ronda de calidad para {prenda_genero}{avance}, confirmando un desempeño conforme al estándar técnico establecido en la planta y garantizando la estabilidad operativa del lote.",
        RECHAZADO: "Se realiza ronda de calidad para {prenda_genero}{avance}, detectándose no conformidades repetitivas en la operación. Se requiere intervenir con carácter prioritario.",
        DEFAULT: "Se realiza ronda de calidad para {prenda_genero}{avance}, evaluando el flujo general de producción."
    },
    CONTRAMUESTRA: {
        APROBADO: "Se realiza aprobación de contramuestra para {prenda_genero}{avance}, verificando la correcta simetría de la prenda y el cumplimiento de las especificaciones establecidas en la ficha técnica, así como que los hilos e hilazas se encuentren tono a tono de acuerdo con los requerimientos de la prenda.",
        RECHAZADO: "Se realiza revisión de contramuestra para {prenda_genero}{avance}, identificándose no conformidades técnicas que impiden la aprobación del lote piloto. Se solicita presentar un nuevo desarrollo.",
        DEFAULT: "Se realiza revisión de contramuestra para {prenda_genero}{avance}, evaluando parámetros dimensionales y de confección."
    },
    SEGUIMIENTO: {
        DEFAULT: "Se realiza visita de seguimiento para {prenda_genero}, evaluando el estado de la línea y el cumplimiento de compromisos previos para asegurar el correcto flujo productivo."
    }
};

/**
 * Genera el texto estructurado de observaciones según el estándar original.
 * @param {Object} params
 * @param {string} params.tipoVisita - AUDITORIA | RONDA | CONTRAMUESTRA | SEGUIMIENTO
 * @param {string} params.conclusion - APROBADO | RECHAZADO | PAUSADO | ''
 * @param {Object} params.lote - Objeto del lote activo (op, prenda, proceso, genero, etc.)
 * @param {number} params.avance - Porcentaje de avance físico (0-100)
 * @param {string} params.destinoTipo - 'CDI' | 'PROCESO' | ''
 * @param {string} params.destinoProceso - Proceso de destino si aplica
 * @param {string} params.destinoOtro - Nombre de otro proceso si aplica
 * @param {string} params.destinoPlanta - Planta de destino si aplica
 * @returns {string} Texto generado
 */
export function generarTextoPlantillaCalidad({
    tipoVisita = 'AUDITORIA',
    conclusion = 'APROBADO',
    lote = null,
    avance = 0,
    destinoTipo = '',
    destinoProceso = '',
    destinoOtro = '',
    destinoPlanta = ''
}) {
    const tipo = (tipoVisita || 'AUDITORIA').toUpperCase().trim();
    const concl = (conclusion || '').toUpperCase().trim();

    // 1. Proceso (en minúscula)
    const procesoRaw = (lote?.proceso || lote?.PROCESO || 'confección').trim().toLowerCase();

    // 2. Prenda + Género (normalizados)
    const prendaRaw = (lote?.tipoPrenda || lote?.prenda || lote?.descripcion || '').trim().toLowerCase();
    const generoRaw = (lote?.genero || '').trim().toLowerCase();
    const prendaNorm = normalizarPrenda(prendaRaw);
    const generoNorm = normalizarGenero(generoRaw);

    let prendaGeneroText = prendaNorm;
    if (generoNorm) {
        prendaGeneroText += ` ${generoNorm}`;
    }

    // 3. Avance (solo en RONDA y CONTRAMUESTRA si es mayor a 0)
    const avanceVal = parseInt(avance, 10) || 0;
    let avanceText = "";
    if ((tipo === 'RONDA' || tipo === 'CONTRAMUESTRA') && avanceVal > 0) {
        avanceText = `, evidenciando un avance del ${avanceVal}% en la producción`;
    }

    // 4. Destino (solo aplica en AUDITORIA y APROBADO)
    let destinoText = "";
    if (tipo === 'AUDITORIA' && concl === 'APROBADO' && destinoTipo) {
        if (destinoTipo === 'CDI') {
            destinoText = ` con destino a CDI`;
        } else if (destinoTipo === 'PROCESO') {
            const destProc = destinoProceso === 'OTROS' ? destinoOtro : destinoProceso;
            if (destProc) {
                let destStr = ` con destino al proceso de ${normalizarProcesoDestino(destProc)}`;
                if (destinoPlanta) {
                    destStr += ` en ${toTitleCase(destinoPlanta)}`;
                }
                destinoText = destStr;
            }
        }
    }

    // 5. Selección de plantilla
    const tipoGroup = PLANTILLAS_ESTANDAR[tipo] || PLANTILLAS_ESTANDAR.AUDITORIA;
    let plantillaBase = tipoGroup[concl] || tipoGroup.DEFAULT;

    if (!plantillaBase) {
        plantillaBase = "Se realiza reporte de calidad.";
    }

    // 6. Sustitución de variables
    let resultado = plantillaBase
        .replace('{proceso}', procesoRaw)
        .replace('{prenda_genero}', prendaGeneroText)
        .replace('{avance}', avanceText)
        .replace('{destino}', destinoText);

    // Formatear mayúscula inicial
    if (resultado) {
        resultado = resultado.trim();
        resultado = resultado.charAt(0).toUpperCase() + resultado.slice(1);
    }

    return resultado;
}
