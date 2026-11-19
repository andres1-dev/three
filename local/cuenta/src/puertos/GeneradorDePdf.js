/**
 * CAPA DE PUERTOS · Puerto secundario (driven port) "GeneradorDePdf".
 *
 * Guardar en PDF es una acción distinta de imprimir: imprimir manda el
 * documento a la impresora (o al diálogo del navegador), mientras que este
 * puerto fabrica un archivo PDF y lo entrega. La aplicación decide *cuándo* hay
 * que generar el archivo; el adaptador decide *cómo* (jsPDF en el navegador,
 * una impresora virtual, un servicio web...).
 */
export class GeneradorDePdf {
  /**
   * Fabrica el PDF del documento y lo entrega al usuario.
   * @param {import('../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta Documento a convertir.
   * @param {{ nombreArchivo: string }} opciones Nombre con el que se guarda el archivo.
   * @returns {Promise<void>} Se resuelve cuando el archivo se ha entregado.
   */
  async generar(cuenta, opciones) {
    throw new Error(
      'El puerto GeneradorDePdf.generar() debe ser implementado por un adaptador de infraestructura.',
    );
  }
}
