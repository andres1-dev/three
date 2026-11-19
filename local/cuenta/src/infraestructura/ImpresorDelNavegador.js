import { Impresor } from '../puertos/Impresor.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador del puerto `Impresor`.
 *
 * Ejecuta el diálogo de impresión del navegador, que también permite al usuario
 * guardar el documento como PDF. La ventana se recibe por parámetro para poder
 * probar el adaptador sin abrir el diálogo de verdad.
 */
export class ImpresorDelNavegador extends Impresor {
  #ventana;

  /**
   * @param {Window} [ventana]
   */
  constructor(ventana = globalThis) {
    super();
    this.#ventana = ventana;
  }

  /**
   * @returns {void}
   */
  imprimir() {
    if (typeof this.#ventana?.print !== 'function') {
      throw new Error('Este entorno no ofrece impresión del documento.');
    }

    this.#ventana.print();
  }
}
