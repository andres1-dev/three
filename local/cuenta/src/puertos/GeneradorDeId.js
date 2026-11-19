/**
 * CAPA DE PUERTOS · Puerto secundario (driven port) "GeneradorDeId".
 *
 * La aplicación necesita identificar cada cuenta de cobro, pero no debería
 * saber si el identificador se genera con `crypto.randomUUID()`, con una
 * secuencia numérica o con una base de datos.
 */
export class GeneradorDeId {
  /**
   * @returns {string} Un identificador único.
   */
  generar() {
    throw new Error('El puerto GeneradorDeId.generar() debe ser implementado por un adaptador de infraestructura.');
  }
}
