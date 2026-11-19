const ENTIDADES_HTML = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ENTIDADES_HTML[c]);
}

/**
 * Formatea la firma SVG del perfil del usuario para que encaje perfectamente
 * dentro de la línea de firma de la plantilla original.
 * @param {string} svgStr
 * @returns {string}
 */
export function formatearFirmaPerfil(svgStr) {
  if (!svgStr || typeof svgStr !== 'string') return '';
  const trimmed = svgStr.trim();
  if (!trimmed.includes('<svg')) return '';

  try {
    if (typeof DOMParser !== 'undefined') {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'image/svg+xml');
      const svg = doc.querySelector('svg');
      if (svg) {
        svg.setAttribute('class', 'firma-svg');
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.style.maxWidth = '210px';
        svg.style.maxHeight = '52px';
        svg.style.width = '100%';
        svg.style.height = 'auto';
        svg.style.display = 'block';
        return svg.outerHTML;
      }
    } else {
      let mod = trimmed
        .replace(/<svg\b([^>]*)>/i, '<svg class="firma-svg" style="max-width:210px;max-height:52px;width:100%;height:auto;display:block;" $1>')
        .replace(/\bwidth="[^"]*"/gi, '')
        .replace(/\bheight="[^"]*"/gi, '');
      return mod;
    }
  } catch (_) {}

  return trimmed;
}

/**
 * Renderizador de Cuenta de Cobro.
 * Genera EXACTAMENTE el HTML y las clases de la plantilla original (PlantillaCuentaDeCobro.js)
 */
export class HtmlCuentaRenderer {
  /**
   * @param {import('../../core/report-entities/cuenta/CuentaDeCobroEntity.js').CuentaDeCobroEntity | Object} cuenta
   * @param {string} [firmaUsuario] Firma SVG del perfil del usuario
   * @returns {string}
   */
  render(cuenta, firmaUsuario = '') {
    const { empresa, beneficiario } = cuenta;
    const firmaFinal = formatearFirmaPerfil(firmaUsuario || cuenta.firma_svg || beneficiario.firma_svg || '');

    function filaDeDato(etiqueta, valor) {
      return `      <div class="data-row">
        <div class="data-label">${escaparHtml(etiqueta)}</div>
        <div class="data-value">${escaparHtml(valor)}</div>
      </div>`;
    }

    function filaDeRequerimiento(r) {
      return `          <tr>
            <td>${escaparHtml(r.descripcion)}</td>
            <td class="check">${r.cumple ? 'X' : ''}</td>
            <td class="check">${!r.cumple ? 'X' : ''}</td>
          </tr>`;
    }

    return `  <div class="interfaz">
    <div class="lienzo" data-lienzo>
      <div class="hoja" data-hoja>
        <div class="marco" data-marco>
          <div class="documento" data-documento>

            <!-- Fecha -->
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
${(cuenta.requerimientos || []).map(filaDeRequerimiento).join('\n')}
              </tbody>
            </table>

            <!-- Firmas: se anclan al pie de la hoja -->
            <div class="firmas">
              <div class="firma-block">
                <div class="firma-linea">
${firmaFinal ? `                  ${firmaFinal}` : ''}
                </div>
                <div class="firma-label">FIRMA DEL REPRESENTANTE:</div>
              </div>
              <div class="firma-block">
                <div class="firma-linea"></div>
                <div class="firma-label">VALIDADO POR: ( PRODUCCIÓN )</div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  </div>`;
  }
}
