import { ErrorDeDominio } from './ErrorDeDominio.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/**
 * CAPA DE DOMINIO · Servicio de dominio que redacta una fecha en español.
 *
 * No se usa `toLocaleDateString` a propósito: la fecha impresa en el documento
 * es una regla del negocio y no debe cambiar según el navegador del usuario.
 */
export class FechaEnEspanol {
  /**
   * @param {Date} fecha
   * @returns {string} Por ejemplo `'lunes, 1 de enero de 2024'`.
   */
  static formatear(fecha) {
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new ErrorDeDominio('La fecha de la cuenta de cobro no es válida.', { fecha: String(fecha) });
    }

    const dia = DIAS[fecha.getDay()];
    const numero = fecha.getDate();
    const mes = MESES[fecha.getMonth()];
    const anio = fecha.getFullYear();

    return `${dia}, ${numero} de ${mes} de ${anio}`;
  }
}
