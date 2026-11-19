import { Beneficiario } from '../dominio/Beneficiario.js';
import { CuentaDeCobro } from '../dominio/CuentaDeCobro.js';
import { Dinero } from '../dominio/Dinero.js';
import { Empresa } from '../dominio/Empresa.js';
import { RequerimientoTributario } from '../dominio/RequerimientoTributario.js';

/**
 * CAPA DE APLICACIÓN · Caso de uso "Crear una cuenta de cobro".
 *
 * Orquesta el dominio (traduce la solicitud a objetos de valor y construye el
 * agregado) y usa los puertos para las cosas que no son del negocio: qué hora
 * es, qué identificador asignar y dónde guardar.
 *
 * Depende de abstracciones, nunca de la infraestructura: por eso puede probarse
 * sin navegador y por eso funciona igual si mañana se guarda en un servidor.
 */
export class CrearCuentaDeCobro {
  #reloj;
  #generadorDeId;
  #repositorioCuentas;

  /**
   * @param {{
   *   reloj: import('../puertos/Reloj.js').Reloj,
   *   generadorDeId: import('../puertos/GeneradorDeId.js').GeneradorDeId,
   *   repositorioCuentas: import('../puertos/RepositorioCuentas.js').RepositorioCuentas,
   * }} [dependencias]
   */
  constructor(dependencias = {}) {
    const { reloj, generadorDeId, repositorioCuentas } = dependencias ?? {};

    if (!reloj || !generadorDeId || !repositorioCuentas) {
      throw new Error('CrearCuentaDeCobro necesita un reloj, un generador de identificadores y un repositorio de cuentas.');
    }

    this.#reloj = reloj;
    this.#generadorDeId = generadorDeId;
    this.#repositorioCuentas = repositorioCuentas;
  }

  /**
   * @param {{
   *   id?: string,
   *   fecha?: Date|string|number,
   *   empresa: { nombre: string, nit: string },
   *   beneficiario: { nombres: string, cedula: string, direccion: string, telefono: string, correo: string },
   *   concepto: string,
   *   valor: number|string,
   *   requerimientos?: Array<{ descripcion: string, cumple?: boolean }>,
   * }} solicitud
   * @returns {CuentaDeCobro} La cuenta de cobro creada y guardada.
   */
  ejecutar(solicitud = {}) {
    const cuenta = new CuentaDeCobro({
      id: solicitud.id ?? this.#generadorDeId.generar(),
      fecha: solicitud.fecha === undefined ? this.#reloj.ahora() : new Date(solicitud.fecha),
      empresa: new Empresa(solicitud.empresa),
      beneficiario: new Beneficiario(solicitud.beneficiario),
      concepto: solicitud.concepto,
      valor: new Dinero(solicitud.valor),
      requerimientos: (solicitud.requerimientos ?? []).map(
        (requerimiento) => new RequerimientoTributario(requerimiento?.descripcion, requerimiento?.cumple ?? false),
      ),
    });

    this.#repositorioCuentas.guardar(cuenta);

    return cuenta;
  }
}
