import { ErrorDeDominio } from './ErrorDeDominio.js';

const UNIDADES = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
const DECENAS = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = [
  '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS',
  'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS',
];
const ESPECIALES = {
  11: 'ONCE', 12: 'DOCE', 13: 'TRECE', 14: 'CATORCE', 15: 'QUINCE',
  16: 'DIECISÉIS', 17: 'DIECISIETE', 18: 'DIECIOCHO', 19: 'DIECINUEVE',
  21: 'VEINTIÚN', 22: 'VEINTIDÓS', 23: 'VEINTITRÉS', 24: 'VEINTICUATRO',
  25: 'VEINTICINCO', 26: 'VEINTISÉIS', 27: 'VEINTISIETE', 28: 'VEINTIOCHO', 29: 'VEINTINUEVE',
};

/** Sufijo monetario que exige el formato del documento. */
const SUFIJO_MONETARIO = 'PESOS M/C';

/**
 * Apócope: "UNO" pasa a "UN" cuando precede a MIL, MILLONES o PESOS
 * ("TREINTA Y UN MIL", "VEINTIÚN PESOS").
 * @param {string} texto
 * @returns {string}
 */
function apocopar(texto) {
  return texto.endsWith('UNO') ? texto.slice(0, -1) : texto;
}

/**
 * @param {number} numero Entre 0 y 99.
 * @returns {string}
 */
function convertirDosDigitos(numero) {
  if (numero === 0) return '';
  if (numero < 10) return UNIDADES[numero];
  if (ESPECIALES[numero]) return ESPECIALES[numero];
  if (numero === 20) return 'VEINTE';

  const decena = Math.floor(numero / 10);
  const unidad = numero % 10;
  return unidad === 0 ? DECENAS[decena] : `${DECENAS[decena]} Y ${UNIDADES[unidad]}`;
}

/**
 * @param {number} numero Entre 0 y 999.
 * @returns {string}
 */
function convertirTresDigitos(numero) {
  if (numero === 100) return 'CIEN';

  const centena = Math.floor(numero / 100);
  const resto = numero % 100;
  const partes = [];

  if (centena > 0) partes.push(CENTENAS[centena]);
  if (resto > 0) partes.push(convertirDosDigitos(resto));

  return partes.join(' ');
}

/**
 * CAPA DE DOMINIO · Servicio de dominio que traduce un monto a letras.
 *
 * Vive en el dominio porque es una regla del negocio: toda cuenta de cobro debe
 * llevar el valor "en letras" y esa redacción no depende de la pantalla ni de
 * ningún framework.
 */
export class NumeroALetras {
  /**
   * Convierte un entero a su versión en letras, en mayúsculas.
   * @param {number} numero
   * @returns {string} Por ejemplo `30000` → `'TREINTA MIL'`.
   */
  static convertirEntero(numero) {
    if (!Number.isInteger(numero)) {
      throw new ErrorDeDominio('Solo se pueden convertir a letras cantidades enteras.', { numero });
    }
    if (numero < 0) {
      throw new ErrorDeDominio('Solo se pueden convertir a letras cantidades positivas.', { numero });
    }
    if (numero === 0) return 'CERO';

    const millones = Math.floor(numero / 1_000_000);
    const miles = Math.floor((numero % 1_000_000) / 1000);
    const unidades = numero % 1000;
    const partes = [];

    if (millones > 0) {
      partes.push(millones === 1 ? 'UN MILLÓN' : `${apocopar(convertirTresDigitos(millones))} MILLONES`);
    }
    if (miles > 0) {
      partes.push(miles === 1 ? 'MIL' : `${apocopar(convertirTresDigitos(miles))} MIL`);
    }
    if (unidades > 0) {
      partes.push(convertirTresDigitos(unidades));
    }

    return partes.join(' ');
  }

  /**
   * Convierte un monto en pesos al texto que se imprime en la línea LETRAS.
   * @param {number} monto Monto en pesos (admite decimales).
   * @returns {string} Por ejemplo `30000` → `'TREINTA MIL PESOS M/C'`.
   */
  static convertirAPesos(monto) {
    const absoluto = Math.abs(monto);
    const entero = Math.trunc(absoluto);
    const centavos = Math.round((absoluto - entero) * 100);

    const letras = apocopar(NumeroALetras.convertirEntero(entero));

    if (centavos === 0) {
      return `${letras} ${SUFIJO_MONETARIO}`;
    }

    return `${letras} PESOS CON ${centavos}/100 M/C`;
  }
}
