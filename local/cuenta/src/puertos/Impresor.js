/**
 * CAPA DE PUERTOS · Puerto secundario (driven port) "Impresor".
 *
 * La aplicación decide *cuándo* hay que imprimir; el adaptador decide *cómo*
 * (diálogo de impresión del navegador, generación de PDF, impresora térmica).
 */
export class Impresor {
  /**
   * Envía el documento actual a impresión.
   * @returns {void}
   */
  imprimir() {
    throw new Error('El puerto Impresor.imprimir() debe ser implementado por un adaptador de infraestructura.');
  }
}
