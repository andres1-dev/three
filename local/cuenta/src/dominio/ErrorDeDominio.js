/**
 * CAPA DE DOMINIO · Error del núcleo del negocio.
 *
 * Se lanza cuando se construye o se modifica un objeto del dominio violando
 * una de sus reglas (invariantes). No conoce el DOM, ni la red, ni la consola:
 * es la forma en que el dominio habla del problema, sin depender de quién lo use.
 */
export class ErrorDeDominio extends Error {
  /**
   * @param {string} mensaje Explicación del problema en lenguaje de negocio.
   * @param {Record<string, unknown>} [detalles] Contexto adicional del error.
   */
  constructor(mensaje, detalles = {}) {
    super(mensaje);
    this.name = 'ErrorDeDominio';
    this.detalles = detalles;
  }
}
