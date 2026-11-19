import { ErrorDeDominio } from './ErrorDeDominio.js';

/** Monto máximo admitido en una cuenta de cobro: 999.999.999 COP. */
const MONTO_MAXIMO = 999_999_999;

/**
 * CAPA DE DOMINIO · Objeto de valor que representa un monto en pesos colombianos.
 *
 * Se guarda en centavos (enteros) para evitar los errores de redondeo de los
 * números decimales en coma flotante, y expone el formato que usa el documento.
 */
export class Dinero {
  #centavos;

  /**
   * @param {number|string} valor Monto en pesos (por ejemplo `30000` o `'30000'`).
   */
  constructor(valor) {
    const numero = Dinero.#aNumero(valor);

    if (!Number.isFinite(numero)) {
      throw new ErrorDeDominio(`El valor "${valor}" no es un número válido.`, { valor });
    }
    if (numero < 0) {
      throw new ErrorDeDominio('El valor de una cuenta de cobro no puede ser negativo.', { valor: numero });
    }
    if (numero > MONTO_MAXIMO) {
      throw new ErrorDeDominio(`El valor no puede superar ${MONTO_MAXIMO} pesos.`, { valor: numero });
    }

    this.#centavos = Math.round(numero * 100);
  }

  static #aNumero(valor) {
    if (typeof valor === 'number') return valor;
    if (typeof valor === 'string' && valor.trim() !== '') return Number(valor.trim());
    return Number.NaN;
  }

  get centavos() {
    return this.#centavos;
  }

  get valor() {
    return this.#centavos / 100;
  }

  get esCero() {
    return this.#centavos === 0;
  }

  /**
   * Representación con el formato que se imprime en el documento: `$30.000`.
   * @returns {string}
   */
  formatear() {
    const centavosAbsolutos = Math.abs(this.#centavos);
    const parteEntera = Math.floor(centavosAbsolutos / 100);
    const parteDecimal = centavosAbsolutos % 100;

    const enteroConSeparadores = String(parteEntera).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const decimales = parteDecimal === 0 ? '' : `,${String(parteDecimal).padStart(2, '0')}`;

    return `${this.#centavos < 0 ? '-' : ''}$${enteroConSeparadores}${decimales}`;
  }

  /**
   * @param {Dinero} otro
   * @returns {boolean}
   */
  esIgualA(otro) {
    return otro instanceof Dinero && otro.centavos === this.#centavos;
  }

  toString() {
    return this.formatear();
  }
}
