import { Beneficiario } from './Beneficiario.js';
import { Dinero } from './Dinero.js';
import { Empresa } from './Empresa.js';
import { ErrorDeDominio } from './ErrorDeDominio.js';
import { FechaEnEspanol } from './FechaEnEspanol.js';
import { NumeroALetras } from './NumeroALetras.js';
import { RequerimientoTributario } from './RequerimientoTributario.js';

/**
 * CAPA DE DOMINIO · Agregado raíz del negocio: una cuenta de cobro.
 *
 * Es el único punto de acceso a los datos del documento y el garante de sus
 * invariantes. Expone las representaciones derivadas que el documento necesita
 * (total formateado, valor en letras y fecha en letras) como reglas del
 * negocio, no como decisiones de la pantalla.
 *
 * No importa nada de `puertos`, `aplicacion` ni `infraestructura`.
 */
export class CuentaDeCobro {
  #id;
  #fecha;
  #empresa;
  #beneficiario;
  #concepto;
  #valor;
  #requerimientos;

  /**
   * @param {{
   *   id: string,
   *   fecha: Date,
   *   empresa: Empresa,
   *   beneficiario: Beneficiario,
   *   concepto: string,
   *   valor: Dinero,
   *   requerimientos: RequerimientoTributario[],
   * }} datos
   */
  constructor(datos = {}) {
    const { id, fecha, empresa, beneficiario, concepto, valor, requerimientos } = datos ?? {};

    this.#id = CuentaDeCobro.#idValido(id);
    this.#fecha = CuentaDeCobro.#fechaValida(fecha);
    this.#empresa = CuentaDeCobro.#tipoValido(empresa, Empresa, 'empresa emisora');
    this.#beneficiario = CuentaDeCobro.#tipoValido(beneficiario, Beneficiario, 'beneficiario');
    this.#valor = CuentaDeCobro.#tipoValido(valor, Dinero, 'valor');
    this.#concepto = CuentaDeCobro.#conceptoValido(concepto);
    this.#requerimientos = CuentaDeCobro.#requerimientosValidos(requerimientos);
  }

  static #idValido(id) {
    const texto = String(id ?? '').trim();
    if (texto === '') {
      throw new ErrorDeDominio('Toda cuenta de cobro necesita un identificador único.');
    }
    return texto;
  }

  static #fechaValida(fecha) {
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new ErrorDeDominio('Toda cuenta de cobro necesita una fecha válida.', { fecha: String(fecha) });
    }
    return new Date(fecha.getTime());
  }

  static #tipoValido(objetoDeValor, Clase, nombre) {
    if (!(objetoDeValor instanceof Clase)) {
      throw new ErrorDeDominio(`La cuenta de cobro necesita un objeto ${nombre} válido.`, { nombre });
    }
    return objetoDeValor;
  }

  static #conceptoValido(concepto) {
    const texto = String(concepto ?? '').trim();
    if (texto.length < 5) {
      throw new ErrorDeDominio('El concepto debe describir el trabajo realizado (mínimo 5 caracteres).', { concepto });
    }
    return texto;
  }

  static #requerimientosValidos(requerimientos) {
    if (!Array.isArray(requerimientos) || requerimientos.length === 0) {
      throw new ErrorDeDominio('La cuenta de cobro debe incluir al menos un requerimiento tributario.');
    }

    requerimientos.forEach((requerimiento, indice) => {
      if (!(requerimiento instanceof RequerimientoTributario)) {
        throw new ErrorDeDominio(`El requerimiento tributario del índice ${indice} no es válido.`, { indice });
      }
    });

    return [...requerimientos];
  }

  get id() {
    return this.#id;
  }

  get fecha() {
    return this.#fecha;
  }

  get empresa() {
    return this.#empresa;
  }

  get beneficiario() {
    return this.#beneficiario;
  }

  get concepto() {
    return this.#concepto;
  }

  get valor() {
    return this.#valor;
  }

  /** @returns {RequerimientoTributario[]} */
  get requerimientos() {
    return [...this.#requerimientos];
  }

  /** Línea TOTAL del documento. Por ejemplo `'$30.000'`. */
  get totalFormateado() {
    return this.#valor.formatear();
  }

  /** Línea LETRAS del documento. Por ejemplo `'TREINTA MIL PESOS M/C'`. */
  get valorEnLetras() {
    return NumeroALetras.convertirAPesos(this.#valor.valor);
  }

  /** Fecha redactada en español. Por ejemplo `'lunes, 1 de enero de 2024'`. */
  get fechaEnLetras() {
    return FechaEnEspanol.formatear(this.#fecha);
  }

  /**
   * Responde uno de los requerimientos tributarios.
   * @param {number} indice
   * @param {boolean} cumple
   * @returns {RequerimientoTributario} El requerimiento actualizado.
   */
  responderRequerimiento(indice, cumple) {
    const actual = this.#requerimientos[indice];
    if (!actual) {
      throw new ErrorDeDominio(`No existe un requerimiento tributario en la posición ${indice}.`, { indice });
    }

    const actualizado = actual.conRespuesta(cumple);
    this.#requerimientos[indice] = actualizado;

    return actualizado;
  }

  /**
   * Cambia el concepto por el que se cobra.
   * @param {string} nuevoConcepto
   */
  cambiarConcepto(nuevoConcepto) {
    this.#concepto = CuentaDeCobro.#conceptoValido(nuevoConcepto);
  }

  /**
   * Cambia el valor cobrado.
   * @param {Dinero} nuevoValor
   */
  cambiarValor(nuevoValor) {
    this.#valor = CuentaDeCobro.#tipoValido(nuevoValor, Dinero, 'valor');
  }

  /** Representación plana del agregado (útil para persistir o transportar). */
  comoObjeto() {
    return {
      id: this.#id,
      fecha: this.#fecha.toISOString(),
      empresa: this.#empresa.comoObjeto(),
      beneficiario: this.#beneficiario.comoObjeto(),
      concepto: this.#concepto,
      valor: this.#valor.valor,
      totalFormateado: this.totalFormateado,
      valorEnLetras: this.valorEnLetras,
      fechaEnLetras: this.fechaEnLetras,
      requerimientos: this.#requerimientos.map((requerimiento) => ({
        descripcion: requerimiento.descripcion,
        cumple: requerimiento.cumple,
      })),
    };
  }

  toString() {
    return `CuentaDeCobro(${this.#id}) ${this.#beneficiario} por ${this.totalFormateado}`;
  }
}
