import { RepositorioCuentas } from '../puertos/RepositorioCuentas.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador del puerto `RepositorioCuentas`.
 *
 * Guarda las cuentas en un `Map` (memoria del navegador). Es suficiente para
 * este documento de una sola página y, al respetar el contrato del puerto,
 * puede reemplazarse por un adaptador de `localStorage` o de servidor sin
 * tocar ni el dominio ni los casos de uso.
 */
export class RepositorioCuentasEnMemoria extends RepositorioCuentas {
  #cuentas = new Map();

  /**
   * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro}
   */
  guardar(cuenta) {
    this.#cuentas.set(cuenta.id, cuenta);
    return cuenta;
  }

  /**
   * @param {string} id
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro|null}
   */
  obtenerPorId(id) {
    return this.#cuentas.get(id) ?? null;
  }

  /**
   * @returns {import('../dominio/CuentaDeCobro.js').CuentaDeCobro[]}
   */
  listar() {
    return [...this.#cuentas.values()];
  }
}
