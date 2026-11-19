/**
 * CAPA DE APLICACIÓN · Caso de uso "Imprimir la cuenta de cobro".
 *
 * La interfaz de usuario no llama a `window.print()`: pide este caso de uso.
 * Así el día que se quiera generar un PDF o enviar a una impresora térmica,
 * se cambia el adaptador del puerto `Impresor` y nada más.
 */
export class ImprimirCuentaDeCobro {
  #impresor;

  /**
   * @param {{ impresor: import('../puertos/Impresor.js').Impresor }} dependencias
   */
  constructor({ impresor } = {}) {
    if (!impresor) {
      throw new Error('ImprimirCuentaDeCobro necesita un impresor.');
    }

    this.#impresor = impresor;
  }

  /**
   * Envía el documento actual a impresión.
   * @returns {void}
   */
  ejecutar() {
    this.#impresor.imprimir();
  }
}
