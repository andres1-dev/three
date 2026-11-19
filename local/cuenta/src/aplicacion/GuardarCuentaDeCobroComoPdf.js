import { ErrorDeDominio } from '../dominio/ErrorDeDominio.js';

/**
 * CAPA DE APLICACIÓN · Caso de uso "Guardar la cuenta de cobro como PDF".
 *
 * Es distinto de `ImprimirCuentaDeCobro` a propósito: imprimir abre el diálogo
 * de impresión del sistema, mientras que este caso de uso pide al puerto
 * `GeneradorDePdf` un archivo PDF y lo descarga. La interfaz de usuario no sabe
 * nada de jsPDF, ni de canvas, ni de cómo se llama el archivo: sólo pide el caso
 * de uso.
 */
export class GuardarCuentaDeCobroComoPdf {
  #generadorDePdf;

  /**
   * @param {{ generadorDePdf: import('../puertos/GeneradorDePdf.js').GeneradorDePdf }} dependencias
   */
  constructor({ generadorDePdf } = {}) {
    if (!generadorDePdf) {
      throw new Error('GuardarCuentaDeCobroComoPdf necesita un generador de PDF.');
    }

    this.#generadorDePdf = generadorDePdf;
  }

  /**
   * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
   * @returns {Promise<void>} Se resuelve cuando el archivo se ha entregado.
   */
  async ejecutar(cuenta) {
    if (!cuenta) {
      throw new ErrorDeDominio('Para guardar el PDF hace falta una cuenta de cobro ya construida.');
    }

    return this.#generadorDePdf.generar(cuenta, {
      nombreArchivo: nombreDeArchivoDeCuentaDeCobro(cuenta),
    });
  }
}

/**
 * Regla de nombrado del archivo: se identifica el documento por su fecha y por
 * el beneficiario, y se quitan acentos y caracteres que los sistemas de archivos
 * no admiten.
 *
 * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
 * @returns {string} Por ejemplo `cuenta-de-cobro-2026-09-19-ana-gabriela-guzman-betancoourt.pdf`.
 */
export function nombreDeArchivoDeCuentaDeCobro(cuenta) {
  const fecha = cuenta?.fecha instanceof Date ? cuenta.fecha : null;
  const partes = [
    'cuenta-de-cobro',
    fecha ? fechaEnGuiones(fecha) : '',
    textoParaNombreDeArchivo(cuenta?.beneficiario?.nombres),
  ].filter((parte) => parte !== '');

  return `${partes.join('-')}.pdf`;
}

/**
 * Fecha local en formato `aaaa-mm-dd`. Se usan los componentes locales (y no
 * `toISOString`) para que el nombre no cambie de día por la zona horaria.
 * @param {Date} fecha
 * @returns {string}
 */
function fechaEnGuiones(fecha) {
  const dosDigitos = (numero) => String(numero).padStart(2, '0');

  return [
    fecha.getFullYear(),
    dosDigitos(fecha.getMonth() + 1),
    dosDigitos(fecha.getDate()),
  ].join('-');
}

/**
 * Reduce un texto a letras y números separados por guiones, sin acentos ni
 * caracteres especiales.
 * @param {unknown} texto
 * @returns {string}
 */
function textoParaNombreDeArchivo(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
