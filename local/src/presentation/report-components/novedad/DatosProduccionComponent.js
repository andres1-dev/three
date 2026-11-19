/**
 * Componente: DatosProduccionComponent
 * Muestra la grilla de campos de producción (OP, Referencia, Prenda, etc.)
 * Solo muestra campos con valor efectivo, igual que el legacy.
 */
export function DatosProduccionComponent(novedad) {
  const fields = [
    { label: 'OP',         value: novedad.op },
    { label: 'Referencia', value: novedad.referencia },
    { label: 'Prenda',     value: novedad.prenda },
    { label: 'Género',     value: novedad.genero },
    { label: 'Tejido',     value: novedad.tejido },
    { label: 'Cuento',     value: novedad.linea },
    { label: 'Proceso',    value: novedad.proceso },
    { label: 'Cantidad',   value: novedad.cantidad > 0 ? `${novedad.cantidad}` : null },
  ].filter(f => f.value && f.value !== 'N/A' && f.value !== '--' && f.value !== '0' && f.value !== 'S/L');

  let rowsHtml = '';
  for (let i = 0; i < fields.length; i += 2) {
    rowsHtml += '<tr>';
    rowsHtml += `<td><strong>${fields[i].label}:</strong> ${fields[i].value}</td>`;
    if (fields[i + 1]) {
      rowsHtml += `<td><strong>${fields[i + 1].label}:</strong> ${fields[i + 1].value}</td>`;
    } else {
      rowsHtml += '<td></td>';
    }
    rowsHtml += '</tr>';
  }

  const salidaHtml = novedad.salida
    ? `<div style="margin-top: 5px; font-size: 11px; padding: 4px; border-top: 1px solid #eee;">
        <strong>Salida:</strong> ${_fmtFecha(novedad.salida)} 
        <span style="color: #d32f2f; font-size: 0.85em; font-weight: 600;">
          (${novedad.getDiasHabilesSalida()} días hábiles)
        </span>
      </div>`
    : '';

  return `
    <style>
      .nov-section-dashed {
        border: 1.5px dashed #3F51B5;
        padding: 8px 10px;
        border-radius: 6px;
        background: #fff;
        page-break-inside: avoid;
      }
      .nov-section-dashed h3 {
        margin: 0 0 6px 0;
        font-size: 11px;
        text-transform: uppercase;
        color: #3F51B5;
        border-bottom: 1px solid #eee;
        padding-bottom: 3px;
        font-weight: 800;
        letter-spacing: 0.2px;
      }
      .nov-table-data {
        width: 100%;
        font-size: 11px;
        border-collapse: collapse;
      }
      .nov-table-data td {
        padding: 2px 4px;
        vertical-align: top;
        color: #333;
      }
      .nov-table-data td strong {
        color: #1e293b;
      }
    </style>

    <div class="nov-section-dashed" style="flex: 1; margin: 0;">
      <h3>Datos de Producción</h3>
      <div id="tech-table-container">
        ${fields.length > 0
          ? `<table class="nov-table-data"><tbody>${rowsHtml}</tbody></table>${salidaHtml}`
          : `<p style="color: #64748b; font-size: 11px; margin: 0;">Sin datos de producción registrados.</p>`
        }
      </div>
    </div>
  `;
}

function _fmtFecha(dateString) {
  if (!dateString) return '';
  const s = String(dateString).replace('T', ' ').trim();
  const sep = s.includes('/') ? '/' : (s.includes('-') ? '-' : null);
  if (sep) {
    const parts = s.split(/\s+/);
    const dateParts = parts[0].split(sep);
    if (dateParts.length === 3) {
      let dia, mes, anio;
      if (dateParts[0].length === 4) {
        anio = parseInt(dateParts[0]); mes = parseInt(dateParts[1]) - 1; dia = parseInt(dateParts[2]);
      } else {
        dia = parseInt(dateParts[0]); mes = parseInt(dateParts[1]) - 1; anio = parseInt(dateParts[2].length === 2 ? '20' + dateParts[2] : dateParts[2]);
      }
      const d = new Date(anio, mes, dia);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('es-CO', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
      }
    }
  }
  const d = new Date(dateString);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString('es-CO', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  }
  return String(dateString);
}
