import { ErrorDeDominio } from './ErrorDeDominio.js';

/**
 * CAPA DE DOMINIO · Objeto de valor inmutable que representa una fila de la
 * tabla "REQUERIMIENTOS TRIBUTARIOS PARA APLICAR RETENCIONES".
 *
 * `cumple` es la respuesta del beneficiario: verdadero marca la columna "SI"
 * y falso marca la columna "NO".
 */
export class RequerimientoTributario {
  #descripcion;
  #cumple;

  /**
   * @param {string} descripcion Texto del requerimiento.
   * @param {boolean} [cumple] Respuesta del beneficiario.
   */
  constructor(descripcion, cumple = false) {
    const texto = String(descripcion ?? '').trim();
    if (texto === '') {
      throw new ErrorDeDominio('La descripción del requerimiento tributario es obligatoria.');
    }
    if (typeof cumple !== 'boolean') {
      throw new ErrorDeDominio(`La respuesta del requerimiento "${texto}" debe ser verdadera o falsa.`, { cumple });
    }

    this.#descripcion = texto;
    this.#cumple = cumple;
  }

  get descripcion() {
    return this.#descripcion;
  }

  get cumple() {
    return this.#cumple;
  }

  /** Marca que se imprime en la columna "SI". */
  get marcaSi() {
    return this.#cumple ? 'X' : '';
  }

  /** Marca que se imprime en la columna "NO". */
  get marcaNo() {
    return this.#cumple ? '' : 'X';
  }

  /**
   * Devuelve un nuevo requerimiento con otra respuesta (el objeto es inmutable).
   * @param {boolean} cumple
   * @returns {RequerimientoTributario}
   */
  conRespuesta(cumple) {
    return new RequerimientoTributario(this.#descripcion, cumple);
  }

  toString() {
    return this.#descripcion;
  }
}
