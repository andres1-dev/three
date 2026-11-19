import { ErrorDeDominio } from './ErrorDeDominio.js';

/**
 * CAPA DE DOMINIO · Objeto de valor con los datos de la empresa que emite
 * la cuenta de cobro (el encabezado del documento).
 */
export class Empresa {
  #nombre;
  #nit;

  /**
   * @param {{ nombre?: string, nit?: string }} [datos]
   */
  constructor(datos = {}) {
    const { nombre, nit } = datos ?? {};
    this.#nombre = Empresa.#textoObligatorio(nombre, 'nombre de la empresa');
    this.#nit = Empresa.#textoObligatorio(nit, 'NIT de la empresa');
  }

  static #textoObligatorio(valor, campo) {
    const texto = String(valor ?? '').trim();
    if (texto === '') {
      throw new ErrorDeDominio(`El ${campo} es obligatorio.`, { campo });
    }
    return texto;
  }

  get nombre() {
    return this.#nombre;
  }

  get nit() {
    return this.#nit;
  }

  comoObjeto() {
    return { nombre: this.#nombre, nit: this.#nit };
  }

  toString() {
    return `${this.#nombre} (NIT ${this.#nit})`;
  }
}
