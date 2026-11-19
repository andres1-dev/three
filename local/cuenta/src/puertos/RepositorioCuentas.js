/**
 * CAPA DE PUERTOS · Puerto secundario (driven port) "RepositorioCuentas".
 *
 * Contrato de persistencia de las cuentas de cobro. La aplicación solo conoce
 * estas tres operaciones; el adaptador decide si guarda en memoria, en
 * `localStorage`, en un archivo o en un servidor.
 */
export class RepositorioCuentas {
  /**
   * Guarda la cuenta de cobro (la crea si no existe).
   * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} La cuenta guardada.
   */
  guardar(cuenta) {
    throw new Error('El puerto RepositorioCuentas.guardar() debe ser implementado por un adaptador de infraestructura.');
  }

  /**
   * @param {string} id
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro|null} La cuenta o `null` si no existe.
   */
  obtenerPorId(id) {
    throw new Error('El puerto RepositorioCuentas.obtenerPorId() debe ser implementado por un adaptador de infraestructura.');
  }

  /**
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro[]} Todas las cuentas guardadas.
   */
  listar() {
    throw new Error('El puerto RepositorioCuentas.listar() debe ser implementado por un adaptador de infraestructura.');
  }
}
