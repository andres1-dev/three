import { FIRMA_REPRESENTANTE } from './firmaRepresentante.js';

/**
 * CAPA DE INFRAESTRUCTURA · Adaptador de entrada: plantilla de la vista.
 *
 * Es una función pura que recibe el agregado `CuentaDeCobro` y devuelve el HTML
 * completo de la pantalla: la barra de acciones (que NO forma parte del
 * documento) y la hoja tamaño carta con el documento dentro. No toca el DOM, así
 * que se puede verificar con pruebas sin abrir un navegador.
 *
 * Todo dato que viene del dominio se escapa antes de escribirlo: si alguien
 * escribiera un nombre con `<` o `&`, el documento no se rompe ni ejecuta nada.
 *
 * Los iconos son de Font Awesome (`<i class="fa-solid ...">`): el proyecto no
 * usa emojis en ninguna parte.
 */

const ENTIDADES_HTML = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapa los caracteres con significado especial en HTML.
 * @param {unknown} valor
 * @returns {string}
 */
export function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ENTIDADES_HTML[caracter]);
}

/**
 * @param {string} etiqueta
 * @param {string} valor
 * @returns {string}
 */
function filaDeDato(etiqueta, valor) {
  return `      <div class="data-row">
        <div class="data-label">${escaparHtml(etiqueta)}</div>
        <div class="data-value">${escaparHtml(valor)}</div>
      </div>`;
}

/**
 * @param {import('../../dominio/RequerimientoTributario.js').RequerimientoTributario} requerimiento
 * @returns {string}
 */
function filaDeRequerimiento(requerimiento) {
  return `          <tr>
            <td>${escaparHtml(requerimiento.descripcion)}</td>
            <td class="check">${requerimiento.marcaSi}</td>
            <td class="check">${requerimiento.marcaNo}</td>
          </tr>`;
}

/**
 * Documento en sí: lo único que se imprime y lo único que se captura para el
 * PDF. Vive dentro de una hoja tamaño carta.
 * @param {import('../../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
 * @returns {string}
 */
export function plantillaDocumento(cuenta) {
  const { empresa, beneficiario } = cuenta;

  return `    <div class="documento" data-documento>

      <!-- Fecha: la aporta el puerto Reloj a través del caso de uso -->
      <div class="fecha">
        <strong>FECHA:</strong>
        <span>${escaparHtml(cuenta.fechaEnLetras)}</span>
      </div>

      <!-- Encabezado -->
      <div class="header">
        <h1>${escaparHtml(empresa.nombre)}</h1>
        <div class="nit">NIT ${escaparHtml(empresa.nit)}</div>
      </div>

      <!-- Debe a -->
      <div class="debe-a">DEBE A:</div>

      <!-- Filas de datos -->
${filaDeDato('Nombres y apellidos:', beneficiario.nombres)}
${filaDeDato('Cédula o NIT:', beneficiario.cedula)}
${filaDeDato('Dirección:', beneficiario.direccion)}
${filaDeDato('Teléfono:', beneficiario.telefono)}
${filaDeDato('Correo:', beneficiario.correo)}

      <!-- Por concepto de -->
      <div class="concepto-label">POR CONCEPTO DE:</div>
      <div class="concepto-value">${escaparHtml(cuenta.concepto)}</div>

      <!-- Total -->
      <div class="total-line">
        <span class="label">TOTAL:</span>
        <span class="value-box">${escaparHtml(cuenta.totalFormateado)}</span>
      </div>

      <!-- Letras -->
      <div class="total-line">
        <span class="label">LETRAS:</span>
        <span class="value-text">${escaparHtml(cuenta.valorEnLetras)}</span>
      </div>

      <!-- Tabla de retenciones -->
      <table class="tabla">
        <thead>
          <tr>
            <th>REQUERIMIENTOS TRIBUTARIOS PARA APLICAR RETENCIONES</th>
            <th>SI</th>
            <th>NO</th>
          </tr>
        </thead>
        <tbody>
${cuenta.requerimientos.map(filaDeRequerimiento).join('\n')}
        </tbody>
      </table>

      <!-- Firmas: se anclan al pie de la hoja -->
      <div class="firmas">
        <div class="firma-block">
          <div class="firma-linea">
${FIRMA_REPRESENTANTE}
          </div>
          <div class="firma-label">FIRMA DEL REPRESENTANTE:</div>
        </div>
        <div class="firma-block">
          <div class="firma-linea"></div>
          <div class="firma-label">VALIDADO POR: ( PRODUCCIÓN )</div>
        </div>
      </div>

    </div>`;
}

/**
 * Vista completa: barra de acciones arriba (imprimir y guardar PDF son dos
 * acciones distintas), avisos y la hoja carta con el documento.
 *
 * Las acciones llevan `data-accion` para que la vista les enganche su caso de
 * uso, y la hoja lleva `data-hoja` para que el adaptador de PDF sepa qué
 * capturar.
 *
 * @param {import('../../dominio/CuentaDeCobro.js').CuentaDeCobro} cuenta
 * @returns {string}
 */
export function plantillaCuentaDeCobro(cuenta) {
  return `  <div class="interfaz">

    <!-- Acciones: van arriba y no forman parte del documento impreso -->
    <div class="barra-acciones">
      <button type="button" class="boton" data-accion="imprimir">
        <i class="fa-solid fa-print" aria-hidden="true"></i>
        <span>Imprimir</span>
      </button>
      <button type="button" class="boton boton--secundario" data-accion="guardar-pdf">
        <i class="fa-solid fa-file-pdf" aria-hidden="true"></i>
        <span>Guardar PDF</span>
      </button>
    </div>

    <!-- Avisos de la interfaz (errores y confirmaciones) -->
    <div class="avisos" data-avisos hidden></div>

    <!-- Hoja carta: en pantalla se ve igual que impresa y que en el PDF.
         El marco azul es parte del documento: sale igual impreso y en el PDF. -->
    <div class="lienzo" data-lienzo>
      <div class="hoja" data-hoja>
        <div class="marco" data-marco>
${plantillaDocumento(cuenta)}
        </div>
      </div>
    </div>

  </div>
`;
}

