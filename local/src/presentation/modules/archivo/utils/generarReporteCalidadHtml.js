/**
 * Genera el HTML del reporte de calidad reutilizando la plantilla oficial de
 * impresión (misma que abre el botón «Ver» de Mis Reportes), listo para envío
 * por correo o conversión a PDF.
 *
 * @param {Object} reporte - Datos crudos del reporte desde Supabase
 * @param {Object} [opciones]
 * @param {string} [opciones.plantilla='calidad.html'] - Plantilla oficial a reutilizar
 * @param {string} [opciones.titulo] - Título del documento
 * @returns {Promise<string>} HTML completo autocontenido
 */
import { generarReporteCalidadHtmlStatico } from './generarReporteCalidadHtmlStatico.js';

export async function generarReporteCalidadHtml(reporte, opciones = {}) {
    return generarReporteCalidadHtmlStatico(reporte, {
        plantilla: opciones.plantilla || 'calidad.html',
        titulo: opciones.titulo
    });
}
