import { Reloj } from '../puertos/Reloj.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador del puerto `Reloj`.
 *
 * Implementa el contrato usando el reloj real del sistema. Es el único lugar
 * del proyecto donde se llama a `new Date()`.
 */
export class RelojDelSistema extends Reloj {
  /**
   * @returns {Date} La fecha y hora actuales.
   */
  ahora() {
    return new Date();
  }
}
