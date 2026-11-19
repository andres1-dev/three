import { ErrorDeDominio } from './ErrorDeDominio.js';

const PATRON_NOMBRES = /^[\p{L}\s.'-]{3,}$/u;
const PATRON_CEDULA = /^\d{1,3}(\.\d{3})*$/;
const PATRON_TELEFONO = /^[\d\s()+\-.]{7,}$/;
const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * CAPA DE DOMINIO · Objeto de valor con la persona a la que se le debe pagar
 * (la sección "DEBE A" del documento).
 *
 * Todas las reglas de formato se validan aquí, en el momento de construirlo:
 * si el objeto existe, es porque sus datos son válidos.
 */
export class Beneficiario {
  #nombres;
  #cedula;
  #direccion;
  #telefono;
  #correo;

  /**
   * @param {{ nombres?: string, cedula?: string, direccion?: string, telefono?: string, correo?: string }} [datos]
   */
  constructor(datos = {}) {
    const { nombres, cedula, direccion, telefono, correo } = datos ?? {};

    this.#nombres = Beneficiario.#textoObligatorio(nombres, 'nombres y apellidos');
    this.#cedula = Beneficiario.#textoObligatorio(cedula, 'cédula o NIT');
    this.#direccion = Beneficiario.#textoObligatorio(direccion, 'dirección');
    this.#telefono = Beneficiario.#textoObligatorio(telefono, 'teléfono');
    this.#correo = Beneficiario.#textoObligatorio(correo, 'correo');

    Beneficiario.#validar(this.#nombres, PATRON_NOMBRES,
      'Los nombres y apellidos solo pueden contener letras, espacios, puntos y guiones.',
      { nombres: this.#nombres });
    Beneficiario.#validar(this.#cedula, PATRON_CEDULA,
      'La cédula o NIT debe escribirse solo con números y puntos de miles. Ejemplo: 1.151.944.996',
      { cedula: this.#cedula });
    Beneficiario.#validar(this.#telefono, PATRON_TELEFONO,
      'El teléfono debe tener al menos 7 dígitos y solo puede contener números, espacios, paréntesis, guiones y puntos.',
      { telefono: this.#telefono });
    Beneficiario.#validar(this.#correo, PATRON_CORREO,
      'El correo electrónico no tiene un formato válido.',
      { correo: this.#correo });
  }

  static #textoObligatorio(valor, campo) {
    const texto = String(valor ?? '').trim();
    if (texto === '') {
      throw new ErrorDeDominio(`El campo "${campo}" del beneficiario es obligatorio.`, { campo });
    }
    return texto;
  }

  static #validar(texto, patron, mensaje, detalles) {
    if (!patron.test(texto)) {
      throw new ErrorDeDominio(mensaje, detalles);
    }
  }

  get nombres() {
    return this.#nombres;
  }

  get cedula() {
    return this.#cedula;
  }

  get direccion() {
    return this.#direccion;
  }

  get telefono() {
    return this.#telefono;
  }

  get correo() {
    return this.#correo;
  }

  comoObjeto() {
    return {
      nombres: this.#nombres,
      cedula: this.#cedula,
      direccion: this.#direccion,
      telefono: this.#telefono,
      correo: this.#correo,
    };
  }

  toString() {
    return this.#nombres;
  }
}
