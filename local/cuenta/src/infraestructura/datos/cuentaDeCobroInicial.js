/**
 * CAPA DE INFRAESTRUCTURA · Datos de entrada del documento.
 *
 * Antes esta información estaba escrita directamente en el HTML, mezclada con
 * el diseño y la lógica. Ahora es solo un objeto de datos (un DTO) que el
 * punto de entrada entrega al caso de uso `CrearCuentaDeCobro`.
 *
 * Para emitir una cuenta de cobro distinta basta con cambiar estos valores
 * (o reemplazar este archivo por un formulario, sin tocar el dominio).
 *
 * Nota: la fecha no se define aquí a propósito; la aporta el puerto `Reloj`,
 * de modo que el documento siempre sale con la fecha del día.
 */
export const SOLICITUD_CUENTA_DE_COBRO = Object.freeze({
  empresa: {
    nombre: 'HACEMOS MODA S.A.S',
    nit: '901.913.995-1',
  },
  beneficiario: {
    nombres: 'ANA GABRIELA GUZMAN BETANCOURT',
    cedula: '1.151.944.996',
    direccion: 'Tv. 25C # 25-68 Apto 201',
    telefono: '+57 (310) 899-6687',
    correo: 'gabyguzman26@gmail.com',
  },
  concepto: 'RODAMIENTO POR VISITA A TALLERES',
  valor: 30000,
  requerimientos: [
    { descripcion: 'Es responsable de IVA', cumple: false },
    { descripcion: 'Soy declarante de renta', cumple: false },
    { descripcion: 'En mi declaración de renta utilizó costos o gastos procedentes', cumple: false },
    { descripcion: 'En mi declaración de renta utilizó rentas exentas', cumple: false },
  ],
});
