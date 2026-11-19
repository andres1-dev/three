/**
 * Entidad de presentación y lectura documental: Cuenta de Cobro.
 * Sigue la arquitectura hexagonal de src/core/report-entities/
 */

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
const SUFIJO_MONETARIO = 'PESOS M/C';

function apocopar(texto) {
  return texto.endsWith('UNO') ? texto.slice(0, -1) : texto;
}

function convertirDosDigitos(numero) {
  if (numero === 0) return '';
  if (numero < 10) return UNIDADES[numero];
  if (ESPECIALES[numero]) return ESPECIALES[numero];
  if (numero === 20) return 'VEINTE';

  const decena = Math.floor(numero / 10);
  const unidad = numero % 10;
  return unidad === 0 ? DECENAS[decena] : `${DECENAS[decena]} Y ${UNIDADES[unidad]}`;
}

function convertirTresDigitos(numero) {
  if (numero === 100) return 'CIEN';

  const centena = Math.floor(numero / 100);
  const resto = numero % 100;
  const partes = [];

  if (centena > 0) partes.push(CENTENAS[centena]);
  if (resto > 0) partes.push(convertirDosDigitos(resto));

  return partes.join(' ');
}

export function convertirNumeroALetras(monto) {
  const absoluto = Math.abs(Number(monto) || 0);
  const entero = Math.trunc(absoluto);
  const centavos = Math.round((absoluto - entero) * 100);

  if (entero === 0) return `CERO ${SUFIJO_MONETARIO}`;

  const millones = Math.floor(entero / 1_000_000);
  const miles = Math.floor((entero % 1_000_000) / 1000);
  const unidades = entero % 1000;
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

  const letras = apocopar(partes.join(' '));
  if (centavos === 0) {
    return `${letras} ${SUFIJO_MONETARIO}`;
  }
  return `${letras} PESOS CON ${centavos}/100 M/C`;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function formatearFechaEnEspanol(fechaInput) {
  const fecha = fechaInput instanceof Date ? fechaInput : new Date(fechaInput || Date.now());
  if (Number.isNaN(fecha.getTime())) return '';
  const dia = DIAS[fecha.getDay()];
  const numero = fecha.getDate();
  const mes = MESES[fecha.getMonth()];
  const anio = fecha.getFullYear();
  return `${dia}, ${numero} de ${mes} de ${anio}`;
}

export const REQUERIMIENTOS_DEFAULT = [
  { id: 'iva', descripcion: 'Es responsable de IVA', cumple: false },
  { id: 'declarante', descripcion: 'Soy declarante de renta', cumple: false },
  { id: 'costos', descripcion: 'En mi declaración de renta utilizó costos o gastos procedentes', cumple: false },
  { id: 'exentas', descripcion: 'En mi declaración de renta utilizó rentas exentas', cumple: false },
];

export class CuentaDeCobroEntity {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id || `CC-${Date.now()}`;
    this.fecha = data.fecha ? new Date(data.fecha) : new Date();

    this.empresa = {
      nombre: String(data.empresa?.nombre || data.nombreEmpresa || data.productora || 'HACEMOS MODA S.A.S.').trim(),
      nit: String(data.empresa?.nit || data.nitEmpresa || data.nit || '').trim(),
      idProductora: data.empresa?.idProductora || data.id_productora || null,
    };

    this.beneficiario = {
      nombres: String(data.beneficiario?.nombres || data.nombres || data.nombre_completo || data.nombre || '').trim(),
      cedula: String(data.beneficiario?.cedula || data.cedula || '').trim(),
      direccion: String(data.beneficiario?.direccion || data.direccion || '').trim(),
      telefono: String(data.beneficiario?.telefono || data.telefono || '').trim(),
      correo: String(data.beneficiario?.correo || data.correo || data.email || '').trim(),
      firma_svg: String(data.beneficiario?.firma_svg || data.firma_svg || data.firmaSvg || '').trim(),
    };

    this.firma_svg = String(data.firma_svg || data.firmaSvg || data.beneficiario?.firma_svg || '').trim();

    this.concepto = String(data.concepto || 'RODAMIENTO POR VISITA A TALLERES').trim();
    this.valor = Number(data.valor) || 0;

    const reqs = Array.isArray(data.requerimientos) && data.requerimientos.length > 0
      ? data.requerimientos
      : REQUERIMIENTOS_DEFAULT;

    this.requerimientos = reqs.map((r, idx) => ({
      id: r.id || `req_${idx}`,
      descripcion: r.descripcion || '',
      cumple: Boolean(r.cumple),
      marcaSi: Boolean(r.cumple) ? 'X' : '',
      marcaNo: !Boolean(r.cumple) ? 'X' : '',
    }));
  }

  get totalFormateado() {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(this.valor);
  }

  get valorEnLetras() {
    return convertirNumeroALetras(this.valor);
  }

  get fechaEnLetras() {
    return formatearFechaEnEspanol(this.fecha);
  }

  toJSON() {
    return {
      id: this.id,
      fecha: this.fecha.toISOString(),
      fechaEnLetras: this.fechaEnLetras,
      empresa: this.empresa,
      beneficiario: this.beneficiario,
      concepto: this.concepto,
      valor: this.valor,
      totalFormateado: this.totalFormateado,
      valorEnLetras: this.valorEnLetras,
      requerimientos: this.requerimientos,
      firma_svg: this.firma_svg,
    };
  }
}
