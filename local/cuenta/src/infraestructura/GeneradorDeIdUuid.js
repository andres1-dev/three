import { GeneradorDeId } from '../puertos/GeneradorDeId.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador del puerto `GeneradorDeId`.
 *
 * Usa la API `crypto` del navegador. `crypto.randomUUID()` solo existe en
 * contextos seguros (https o localhost), así que se deja una alternativa para
 * que el documento siga funcionando aunque se abra de otra forma.
 */
export class GeneradorDeIdUuid extends GeneradorDeId {
  #crypto;

  /**
   * @param {Crypto} [crypto] Inyectable para poder probar el adaptador.
   */
  constructor(crypto = globalThis.crypto) {
    super();
    this.#crypto = crypto;
  }

  /**
   * @returns {string} Identificador único en formato UUID v4.
   */
  generar() {
    if (typeof this.#crypto?.randomUUID === 'function') {
      return this.#crypto.randomUUID();
    }

    return GeneradorDeIdUuid.#uuidDeRespaldo();
  }

  static #uuidDeRespaldo() {
    const plantilla = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';

    return plantilla.replace(/[xy]/g, (caracter) => {
      const aleatorio = (Math.random() * 16) | 0;
      const valor = caracter === 'x' ? aleatorio : (aleatorio & 0x3) | 0x8;
      return valor.toString(16);
    });
  }
}
